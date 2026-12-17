import { createHash, randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { ServiceError } from '@/lib/errors';
import { t } from '@/lib/t';

const dayMs = 24 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 30 * dayMs;
export const SESSION_LIFETIME_MS = 90 * dayMs;
const credentialPattern = /^[A-Za-z0-9_-]{43}$/;

type GuestDatabase = Pick<PrismaClient, 'guestSession' | '$queryRaw'>;
export type GuestPrincipal = { id: string; homeCityId: string };

function hashCredential(credential: string) {
  return createHash('sha256').update(credential).digest('hex');
}

export async function createGuestSession(db: GuestDatabase, now = new Date()) {
  const credential = randomBytes(32).toString('base64url');
  const session = await db.guestSession.create({
    data: {
      tokenHash: hashCredential(credential),
      homeCityId: 'tehran',
      createdAt: now,
      lastSeenAt: now,
      absoluteExpiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS),
      settings: { create: {} },
    },
    select: { id: true, homeCityId: true, absoluteExpiresAt: true },
  });
  return { ...session, credential };
}

export async function findActiveGuestSession(
  db: GuestDatabase,
  credential: string | undefined,
  now = new Date(),
): Promise<GuestPrincipal | null> {
  if (!credential || !credentialPattern.test(credential)) return null;

  // Read and touch atomically. An older request finishing later cannot shorten the idle window.
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_MS);
  const [principal] = await db.$queryRaw<GuestPrincipal[]>`
    UPDATE "guest_sessions"
    SET "last_seen_at" = GREATEST("last_seen_at", ${now}::timestamptz)
    WHERE "token_hash" = ${hashCredential(credential)}
      AND "revoked_at" IS NULL
      AND "last_seen_at" > ${idleCutoff}::timestamptz
      AND "absolute_expires_at" > ${now}::timestamptz
    RETURNING "id", "home_city_id" AS "homeCityId"
  `;
  return principal ?? null;
}

/** Call inside the mutation transaction so revocation and owner writes have one order. */
export async function lockActiveGuestSession(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  ownerId: string,
) {
  const [session] = await tx.$queryRaw<
    { lastSeenAt: Date; absoluteExpiresAt: Date; revokedAt: Date | null }[]
  >`
    SELECT "last_seen_at" AS "lastSeenAt",
      "absolute_expires_at" AS "absoluteExpiresAt", "revoked_at" AS "revokedAt"
    FROM "guest_sessions"
    WHERE "id" = ${ownerId}::uuid
    FOR UPDATE
  `;
  const now = Date.now();
  if (
    !session ||
    session.revokedAt ||
    session.absoluteExpiresAt.getTime() <= now ||
    session.lastSeenAt.getTime() <= now - SESSION_IDLE_MS
  ) {
    throw new ServiceError(t('http.sessionRequired'), 'SESSION_REQUIRED');
  }
}

export function requireGuestOwnership(principal: GuestPrincipal, ownerSessionId: string) {
  if (principal.id !== ownerSessionId) throw new ServiceError(t('http.notFound'), 'NOT_FOUND');
}

export async function revokeGuestSession(
  db: GuestDatabase,
  principal: GuestPrincipal,
  now = new Date(),
) {
  await db.guestSession.updateMany({
    where: { id: principal.id, revokedAt: null },
    data: { revokedAt: now },
  });
}
