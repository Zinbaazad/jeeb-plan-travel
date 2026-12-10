import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { AdminAuditKind, Prisma } from '@prisma/client';
import { ServiceError } from '@/lib/errors';
import { t } from '@/lib/t';

const adminSessionLifetimeMs = 8 * 60 * 60 * 1000;
const adminCredentialPattern = /^adm\.[A-Za-z0-9_-]{43}$/;

type IdentityDatabase = Pick<Prisma.TransactionClient, '$queryRaw'>;
export type VerifiedAdminIdentity = { issuer: string; subject: string };
export type AdminPrincipal = Readonly<{ id: string; role: 'DATA_ADMIN' }>;

function hashCredential(credential: string) {
  return createHash('sha256').update(credential).digest('hex');
}

/** Accept the issuer and subject from a verified OIDC callback. */
export async function issueAdminSession(
  db: IdentityDatabase,
  identity: VerifiedAdminIdentity,
  now = new Date(),
) {
  const credential = `adm.${randomBytes(32).toString('base64url')}`;
  const expiresAt = new Date(now.getTime() + adminSessionLifetimeMs);
  const [actor] = await db.$queryRaw<{ id: string }[]>`
    INSERT INTO "admin_sessions"
      ("id", "admin_user_id", "token_hash", "authorization_revision", "created_at", "expires_at")
    SELECT ${randomUUID()}::uuid, "id", ${hashCredential(credential)}, "authorization_revision",
      ${now}::timestamptz, ${expiresAt}::timestamptz
    FROM "admin_users"
    WHERE "issuer" = ${identity.issuer} AND "subject" = ${identity.subject} AND "role" = 'DATA_ADMIN'
    RETURNING "admin_user_id" AS "id"
  `;
  if (!actor) throw new ServiceError(t('http.forbidden'), 'FORBIDDEN');

  const principal: AdminPrincipal = { id: actor.id, role: 'DATA_ADMIN' };
  return { principal, credential, expiresAt };
}

/** Read the current role in the same query that validates the admin credential. */
export async function requireAdminPrincipal(
  db: IdentityDatabase,
  credential: string | undefined,
  now = new Date(),
): Promise<AdminPrincipal> {
  if (!credential || !adminCredentialPattern.test(credential)) {
    throw new ServiceError(t('http.sessionRequired'), 'SESSION_REQUIRED');
  }
  const [actor] = await db.$queryRaw<
    { id: string; role: string | null; currentRevision: boolean }[]
  >`
    SELECT actor."id", actor."role"::text AS "role",
      actor."authorization_revision" = session."authorization_revision" AS "currentRevision"
    FROM "admin_sessions" session
    JOIN "admin_users" actor ON actor."id" = session."admin_user_id"
    WHERE session."token_hash" = ${hashCredential(credential)}
      AND session."revoked_at" IS NULL
      AND session."expires_at" > ${now}::timestamptz
  `;
  if (actor && actor.role !== 'DATA_ADMIN')
    throw new ServiceError(t('http.forbidden'), 'FORBIDDEN');
  if (!actor?.currentRevision)
    throw new ServiceError(t('http.sessionRequired'), 'SESSION_REQUIRED');
  return { id: actor.id, role: 'DATA_ADMIN' };
}

export async function revokeAdminSession(
  db: Pick<Prisma.TransactionClient, 'adminSession'>,
  credential: string | undefined,
  now = new Date(),
) {
  if (!credential || !adminCredentialPattern.test(credential)) return;
  await db.adminSession.updateMany({
    where: { tokenHash: hashCredential(credential), revokedAt: null },
    data: { revokedAt: now },
  });
}

type AdminChange = {
  targetKind: AdminAuditKind;
  targetId: string;
  previousEnabled: boolean;
  enabled: boolean;
  requestId: string;
};

/** Record the change with the same transaction used for authorization and the mutation. */
export async function recordAdminChange(
  tx: Pick<Prisma.TransactionClient, 'adminAuditLog'>,
  principal: AdminPrincipal,
  change: AdminChange,
  now = new Date(),
) {
  await tx.adminAuditLog.create({
    data: {
      adminUserId: principal.id,
      targetKind: change.targetKind,
      targetId: change.targetId,
      previousEnabled: change.previousEnabled,
      enabled: change.enabled,
      requestId: change.requestId,
      createdAt: now,
    },
  });
}
