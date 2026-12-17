import { createHash, randomBytes } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { ServiceError } from '@/lib/errors';
import { t } from '@/lib/t';
import type { PilotAccountCredentials } from '@/lib/validations/pilot-account';
import { hashPilotPassword, verifyPilotPassword } from '@/services/pilot/account-password';
import {
  findActiveGuestSession,
  revokeGuestSession,
  SESSION_IDLE_MS,
  SESSION_LIFETIME_MS,
} from '@/services/session/guest';

const tokenPattern = /^member\.[A-Za-z0-9_-]{43}$/;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
type MemberDatabase = Pick<Prisma.TransactionClient, 'pilotMemberSession' | '$queryRaw'>;
type AccountDatabase = Pick<PrismaClient, 'pilotAccount' | '$transaction'>;
type BrowserCredentials = { member?: string; guest?: string };
export type PilotMemberPrincipal = { id: string; memberSessionId: string; username: string };

async function issueMemberSession(
  tx: MemberDatabase,
  account: { id: string; username: string },
  previousToken?: string,
) {
  const now = new Date();
  await revokePilotMemberSession(tx, previousToken, now);
  const credential = `member.${randomBytes(32).toString('base64url')}`;
  const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
  await tx.pilotMemberSession.create({
    data: {
      accountId: account.id,
      tokenHash: digest(credential),
      createdAt: now,
      lastSeenAt: now,
      absoluteExpiresAt: expiresAt,
    },
    select: { id: true },
  });
  return { username: account.username, credential, expiresAt };
}

export async function registerPilotAccount(
  db: AccountDatabase,
  { username, password }: PilotAccountCredentials,
  browser: BrowserCredentials,
) {
  const passwordHash = await hashPilotPassword(password);
  try {
    return await db.$transaction(async (tx) => {
      const guest = await findActiveGuestSession(tx, browser.guest);
      const account = await tx.pilotAccount.create({
        data: { id: guest?.id, username, passwordHash },
        select: { id: true, username: true },
      });
      if (guest) {
        await tx.savedPilotPlan.updateMany({
          where: { ownerSessionId: guest.id },
          data: { ownerSessionId: null, ownerAccountId: account.id },
        });
        await revokeGuestSession(tx, guest);
      }
      const session = await issueMemberSession(tx, account, browser.member);
      return { ...session, adoptedGuest: !!guest };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ServiceError(t('http.conflict'), 'CONFLICT');
    }
    throw error;
  }
}

export async function loginPilotAccount(
  db: AccountDatabase,
  { username, password }: PilotAccountCredentials,
  previousToken?: string,
) {
  const account = await db.pilotAccount.findUnique({
    where: { username },
    select: { id: true, username: true, passwordHash: true },
  });
  const valid = await verifyPilotPassword(password, account?.passwordHash);
  if (!account || !valid) {
    throw new ServiceError(t('http.invalidCredentials'), 'INVALID_CREDENTIALS');
  }
  return db.$transaction((tx) => issueMemberSession(tx, account, previousToken));
}

export async function findActivePilotMemberSession(
  db: MemberDatabase,
  token?: string,
  now = new Date(),
): Promise<PilotMemberPrincipal | null> {
  if (!token || !tokenPattern.test(token)) return null;
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_MS);
  const [principal] = await db.$queryRaw<PilotMemberPrincipal[]>`
    UPDATE "pilot_member_sessions" AS browser
    SET "last_seen_at" = GREATEST(browser."last_seen_at", ${now}::timestamptz)
    FROM "pilot_accounts" AS account
    WHERE browser."token_hash" = ${digest(token)}
      AND account."id" = browser."account_id"
      AND browser."revoked_at" IS NULL
      AND browser."last_seen_at" > ${idleCutoff}::timestamptz
      AND browser."absolute_expires_at" > ${now}::timestamptz
    RETURNING account."id", browser."id" AS "memberSessionId", account."username"
  `;
  return principal ?? null;
}

export async function revokePilotMemberSession(
  db: MemberDatabase,
  token?: string,
  now = new Date(),
) {
  if (!token || !tokenPattern.test(token)) return;
  await db.pilotMemberSession.updateMany({
    where: { tokenHash: digest(token), revokedAt: null },
    data: { revokedAt: now },
  });
}

export async function lockActivePilotMemberSession(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>,
  owner: { id: string; memberSessionId: string },
) {
  // Serialize mutations from different browsers belonging to the same member.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${owner.id}::text, 0))`;
  const [browser] = await tx.$queryRaw<
    { lastSeenAt: Date; absoluteExpiresAt: Date; revokedAt: Date | null }[]
  >`
    SELECT "last_seen_at" AS "lastSeenAt",
      "absolute_expires_at" AS "absoluteExpiresAt", "revoked_at" AS "revokedAt"
    FROM "pilot_member_sessions"
    WHERE "id" = ${owner.memberSessionId}::uuid AND "account_id" = ${owner.id}::uuid
    FOR UPDATE
  `;
  const now = Date.now();
  if (
    !browser ||
    browser.revokedAt ||
    browser.absoluteExpiresAt.getTime() <= now ||
    browser.lastSeenAt.getTime() <= now - SESSION_IDLE_MS
  ) {
    throw new ServiceError(t('http.sessionRequired'), 'SESSION_REQUIRED');
  }
}
