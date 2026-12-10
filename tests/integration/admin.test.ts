import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  issueAdminSession,
  recordAdminChange,
  requireAdminPrincipal,
  revokeAdminSession,
} from '@/services/admin/identity';
import { createGuestSession, findActiveGuestSession } from '@/services/session/guest';

const fixtureUrl = new URL(process.env.TEST_DATABASE_URL ?? 'postgresql://missing.invalid');
if (
  !['postgres:', 'postgresql:'].includes(fixtureUrl.protocol) ||
  !['localhost', '127.0.0.1', '[::1]'].includes(fixtureUrl.hostname) ||
  [...fixtureUrl.searchParams.keys()].some((key) =>
    ['host', 'hostaddr', 'port', 'database', 'dbname'].includes(key.toLowerCase()),
  )
) {
  throw new Error('TEST_DATABASE_URL must identify a loopback PostgreSQL fixture.');
}

const schema = `t008_admin_${randomUUID().replaceAll('-', '')}`;
const pool = new Pool({
  connectionString: fixtureUrl.toString(),
  max: 1,
  connectionTimeoutMillis: 5_000,
});
fixtureUrl.searchParams.set('schema', schema);
const db = new PrismaClient({ datasourceUrl: fixtureUrl.toString() });
const now = new Date('2026-01-01T10:00:00.000Z');
const later = new Date(now.getTime() + 1000);
const atExpiry = new Date('2026-01-01T18:00:00.000Z');
const issuer = 'https://issuer.example.test';

function tokenHash(credential: string) {
  return createHash('sha256').update(credential).digest('hex');
}

beforeAll(async () => {
  const { rows } = await pool.query<{ server_version_num: string }>('SHOW server_version_num');
  expect(Math.floor(Number(rows[0].server_version_num) / 10_000)).toBe(17);
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    for (const migration of ['0001_init', '0002_guest_identity', '0005_admin_identity']) {
      await client.query(
        await readFile(
          new URL(`../../prisma/migrations/${migration}/migration.sql`, import.meta.url),
          'utf8',
        ),
      );
    }
  } finally {
    client.release();
  }
});

afterAll(async () => {
  await db.$disconnect();
  try {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await pool.end();
  }
});

async function enroll(subject: string, identityIssuer = issuer) {
  return db.adminUser.create({ data: { issuer: identityIssuer, subject, role: 'DATA_ADMIN' } });
}

it('uses the exact issuer and subject allowlist pair and stores only an admin-domain hash', async () => {
  const enrolled = await enroll('Exact-Subject');
  const peer = await enroll(enrolled.subject, 'https://other.example.test');
  await expect(enroll(enrolled.subject)).rejects.toMatchObject({ code: 'P2002' });
  for (const identity of [
    { issuer, subject: 'exact-subject' },
    { issuer: `${issuer}/`, subject: enrolled.subject },
    { issuer: 'https://unlisted.example.test', subject: enrolled.subject },
  ]) {
    await expect(issueAdminSession(db, identity, now)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }

  const issued = await issueAdminSession(db, enrolled, now);
  expect(issued.credential).toMatch(/^adm\.[A-Za-z0-9_-]{43}$/);
  expect(Buffer.from(issued.credential.slice(4), 'base64url')).toHaveLength(32);
  expect(issued.expiresAt).toEqual(atExpiry);
  expect(issued.principal).toEqual({ id: enrolled.id, role: 'DATA_ADMIN' });
  const session = await db.adminSession.findUniqueOrThrow({
    where: { tokenHash: tokenHash(issued.credential) },
  });
  expect(session).toMatchObject({ adminUserId: enrolled.id, expiresAt: atExpiry });
  expect(JSON.stringify(session)).not.toContain(issued.credential);
  expect((await issueAdminSession(db, peer, now)).principal.id).toBe(peer.id);
});

it('rejects credentials from real guest and legacy session rows', async () => {
  const guest = await createGuestSession(db, now);
  const legacyCredential = randomBytes(32).toString('hex');
  const legacy = await db.user.create({
    data: {
      username: 'admin-legacy-fixture',
      fullName: 'Legacy fixture',
      passwordHash: 'fixture-hash',
      role: 'ADMIN',
      sessions: { create: { tokenHash: tokenHash(legacyCredential), expiresAt: atExpiry } },
    },
  });
  expect(legacy.role).toBe('ADMIN');
  expect(await findActiveGuestSession(db, guest.credential, now)).not.toBeNull();
  for (const credential of [
    undefined,
    guest.credential,
    `adm.${guest.credential}`,
    legacyCredential,
  ]) {
    await expect(requireAdminPrincipal(db, credential, now)).rejects.toMatchObject({
      code: 'SESSION_REQUIRED',
    });
  }
  const admin = await issueAdminSession(db, await enroll('separate-credential'), now);
  expect(await findActiveGuestSession(db, admin.credential, now)).toBeNull();
  expect(
    await db.session.findUnique({ where: { tokenHash: tokenHash(admin.credential) } }),
  ).toBeNull();
});

it('enforces expiry at the deadline and does not restore a revoked session', async () => {
  const identity = await enroll('expiry-revocation');
  const first = await issueAdminSession(db, identity, now);
  const lastValid = new Date(atExpiry.getTime() - 1);
  await expect(requireAdminPrincipal(db, first.credential, lastValid)).resolves.toEqual(
    first.principal,
  );
  await expect(requireAdminPrincipal(db, first.credential, atExpiry)).rejects.toMatchObject({
    code: 'SESSION_REQUIRED',
  });

  const second = await issueAdminSession(db, identity, now);
  await revokeAdminSession(db, second.credential, later);
  await revokeAdminSession(db, second.credential, atExpiry);
  await expect(requireAdminPrincipal(db, second.credential, later)).rejects.toMatchObject({
    code: 'SESSION_REQUIRED',
  });
  const row = await db.adminSession.findUniqueOrThrow({
    where: { tokenHash: tokenHash(second.credential) },
  });
  expect(row.revokedAt).toEqual(later);
});

it('denies the current session when its local role is removed', async () => {
  const identity = await enroll('role-removal');
  const issued = await issueAdminSession(db, identity, now);
  await expect(requireAdminPrincipal(db, issued.credential, now)).resolves.toEqual(
    issued.principal,
  );
  await db.adminUser.update({ where: { id: identity.id }, data: { role: null } });
  await expect(requireAdminPrincipal(db, issued.credential, later)).rejects.toMatchObject({
    code: 'FORBIDDEN',
  });
  await expect(issueAdminSession(db, identity, later)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await db.adminUser.update({ where: { id: identity.id }, data: { role: 'DATA_ADMIN' } });
  await expect(requireAdminPrincipal(db, issued.credential, later)).rejects.toMatchObject({
    code: 'SESSION_REQUIRED',
  });
  const renewed = await issueAdminSession(db, identity, later);
  await expect(requireAdminPrincipal(db, renewed.credential, later)).resolves.toEqual(
    issued.principal,
  );
});

it('records allowlisted audit fields and rolls the audit back with its transaction', async () => {
  const issued = await issueAdminSession(db, await enroll('audit-actor'), now);
  const change = {
    targetKind: 'city',
    targetId: 'tehran',
    previousEnabled: true,
    enabled: false,
    requestId: randomUUID(),
  } as const;
  await db.$transaction(async (tx) => {
    const principal = await requireAdminPrincipal(tx, issued.credential, now);
    await recordAdminChange(tx, principal, change, now);
  });
  const audit = await db.adminAuditLog.findFirstOrThrow({ where: { requestId: change.requestId } });
  expect(audit).toEqual({
    id: expect.any(String),
    adminUserId: issued.principal.id,
    ...change,
    createdAt: now,
  });
  const rollbackRequest = randomUUID();
  await expect(
    db.$transaction(async (tx) => {
      const principal = await requireAdminPrincipal(tx, issued.credential, now);
      await recordAdminChange(tx, principal, { ...change, requestId: rollbackRequest }, now);
      throw new Error('fixture rollback');
    }),
  ).rejects.toThrow('fixture rollback');
  expect(await db.adminAuditLog.count({ where: { requestId: rollbackRequest } })).toBe(0);
  await expect(db.adminUser.delete({ where: { id: issued.principal.id } })).rejects.toMatchObject({
    code: 'P2003',
  });
});
