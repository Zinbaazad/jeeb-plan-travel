import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { PilotPlan } from '@/lib/validations/pilot';
import {
  findActivePilotMemberSession,
  loginPilotAccount,
  registerPilotAccount,
  revokePilotMemberSession,
} from '@/services/pilot/account';
import { deleteSavedPilotPlan, listSavedPilotPlans, savePilotPlan } from '@/services/pilot/saved';
import { createGuestSession, findActiveGuestSession } from '@/services/session/guest';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('TEST_DATABASE_URL is required for pilot integration tests.');
const prismaUrl = new URL(databaseUrl);
if (
  !['localhost', '127.0.0.1', '[::1]'].includes(prismaUrl.hostname) ||
  ['host', 'hostaddr', 'port', 'database', 'dbname'].some((key) => prismaUrl.searchParams.has(key))
) {
  throw new Error('Pilot integration tests require a loopback PostgreSQL fixture.');
}

const schema = `pilot_saved_${randomUUID().replaceAll('-', '')}`;
const pool = new Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 5_000 });
prismaUrl.searchParams.set('schema', schema);
const prisma = new PrismaClient({ datasourceUrl: prismaUrl.toString() });
const migrations = new URL('../../prisma/migrations/', import.meta.url);
const snapshot: PilotPlan = {
  place_id: 'fixture-venue',
  title: 'Fixture venue',
  source_url: 'https://example.invalid/fixture',
  starts_at: '2026-12-20T08:30:00.000Z',
  ends_at: '2026-12-20T10:00:00.000Z',
  adult_count: 2,
  total_toman: '123.4',
  verified_at: '2026-12-10T09:00:00.000Z',
};
const token = 'a'.repeat(64);
const upgradedSavedId = randomUUID();
let upgradedGuestId: string;

// Keep the service and database real. Bind the web Prisma seam to this isolated schema.
vi.mock('@/lib/prisma', () => ({ getPrisma: () => prisma }));

beforeAll(async () => {
  const { rows } = await pool.query<{ server_version_num: string }>('SHOW server_version_num');
  expect(Number(rows[0].server_version_num)).toBeGreaterThanOrEqual(170000);
  expect(Number(rows[0].server_version_num)).toBeLessThan(180000);
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    for (const migration of [
      '0001_init',
      '0002_guest_identity',
      '0003_worker_heartbeat',
      '0004_request_limits',
      '0005_admin_identity',
    ]) {
      await client.query(await readFile(new URL(`${migration}/migration.sql`, migrations), 'utf8'));
    }
    const guest = await createGuestSession(prisma);
    upgradedGuestId = guest.id;
    await prisma.sessionSettings.update({
      where: { sessionId: guest.id },
      data: { theme: 'dark' },
    });
    await client.query(
      await readFile(new URL('0006_saved_pilot_plans/migration.sql', migrations), 'utf8'),
    );
    await client.query(
      `INSERT INTO "saved_pilot_plans"
        ("id", "owner_session_id", "plan_token_hash", "place_id", "title", "source_url",
        "starts_at", "ends_at", "adult_count", "total_irr", "verified_at")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1234, $10)`,
      [
        upgradedSavedId,
        upgradedGuestId,
        token,
        snapshot.place_id,
        snapshot.title,
        snapshot.source_url,
        snapshot.starts_at,
        snapshot.ends_at,
        snapshot.adult_count,
        snapshot.verified_at,
      ],
    );
    await client.query(
      await readFile(new URL('0007_pilot_accounts/migration.sql', migrations), 'utf8'),
    );
  } finally {
    client.release();
  }
});

afterAll(async () => {
  try {
    await prisma.$disconnect();
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await pool.end();
  }
});

it('preserves guest settings and the previous release saved snapshot across migrations', async () => {
  expect(
    await prisma.guestSession.findUniqueOrThrow({
      where: { id: upgradedGuestId },
      include: { settings: true },
    }),
  ).toMatchObject({ homeCityId: 'tehran', settings: { theme: 'dark' } });
  const owner = { id: upgradedGuestId };
  expect(await listSavedPilotPlans(owner)).toEqual([{ id: upgradedSavedId, ...snapshot }]);
  const saved = await savePilotPlan(owner, token, snapshot);
  expect(saved).toEqual({ id: upgradedSavedId, ...snapshot });
  expect(await prisma.savedPilotPlan.findUniqueOrThrow({ where: { id: saved.id } })).toMatchObject({
    ownerSessionId: upgradedGuestId,
    ownerAccountId: null,
    planTokenHash: token,
    totalIrr: 1234n,
  });
});

it('serializes duplicate saves and preserves the original snapshot', async () => {
  const guest = await createGuestSession(prisma);
  const results = await Promise.all([
    savePilotPlan(guest, token, snapshot),
    savePilotPlan(guest, token, snapshot),
  ]);
  expect(results[0]).toEqual(results[1]);
  await expect(
    savePilotPlan(guest, token, { ...snapshot, title: 'Changed title', total_toman: '999.9' }),
  ).resolves.toEqual(results[0]);
  expect(await listSavedPilotPlans(guest)).toEqual([results[0]]);
});

it('partitions identical tokens and saved IDs by owner for list and delete', async () => {
  const owner = await createGuestSession(prisma);
  const other = await createGuestSession(prisma);
  const saved = await savePilotPlan(owner, token, snapshot);
  const unrelated = await savePilotPlan(other, token, snapshot);
  expect(unrelated.id).not.toEqual(saved.id);
  expect(await listSavedPilotPlans(other)).toEqual([unrelated]);
  expect(await deleteSavedPilotPlan(other, saved.id)).toBe(false);
  expect(await listSavedPilotPlans(owner)).toEqual([saved]);
  expect(await deleteSavedPilotPlan(owner, saved.id)).toBe(true);
  expect(await deleteSavedPilotPlan(owner, saved.id)).toBe(false);
  expect(await listSavedPilotPlans(owner)).toEqual([]);
});

it('rejects idle and absolute expiry and removes snapshots when their guest is deleted', async () => {
  const idle = await createGuestSession(prisma, new Date(Date.now() - 31 * 86_400_000));
  const expired = await createGuestSession(prisma, new Date(Date.now() - 91 * 86_400_000));
  await prisma.guestSession.update({ where: { id: expired.id }, data: { lastSeenAt: new Date() } });
  for (const guest of [idle, expired]) {
    await expect(savePilotPlan(guest, token, snapshot)).rejects.toMatchObject({
      code: 'SESSION_REQUIRED',
    });
  }

  const owner = await createGuestSession(prisma);
  const saved = await savePilotPlan(owner, token, snapshot);
  await prisma.guestSession.delete({ where: { id: owner.id } });
  expect(await prisma.savedPilotPlan.findUnique({ where: { id: saved.id } })).toBeNull();
});

it('cannot save while a concurrent revocation wins the guest lock', async () => {
  const guest = await createGuestSession(prisma);
  const revocation = await pool.connect();
  try {
    await revocation.query('BEGIN');
    const { rows } = await revocation.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    await revocation.query(
      `UPDATE "${schema}"."guest_sessions" SET "revoked_at" = statement_timestamp() WHERE "id" = $1`,
      [guest.id],
    );
    const saving = savePilotPlan(guest, token, snapshot).then(
      () => undefined,
      (error: unknown) => error,
    );
    await expect
      .poll(async () => {
        const { rows: waiting } = await pool.query<{ blocked: boolean }>(
          'SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked',
          [rows[0].pid],
        );
        return waiting[0].blocked;
      })
      .toBe(true);
    await revocation.query('COMMIT');
    expect(await saving).toMatchObject({ code: 'SESSION_REQUIRED' });
    expect(await listSavedPilotPlans(guest)).toEqual([]);
  } finally {
    await revocation.query('ROLLBACK');
    revocation.release();
  }
});

it('adopts an active guest snapshot and fences the old cookie and owner scope', async () => {
  const guest = await createGuestSession(prisma);
  const saved = await savePilotPlan(guest, token, snapshot);
  const credentials = { username: 'adopted_account', password: 'a long fixture password' };
  const registration = await registerPilotAccount(prisma, credentials, { guest: guest.credential });
  expect(registration).toMatchObject({ username: credentials.username, adoptedGuest: true });
  expect(await findActiveGuestSession(prisma, guest.credential)).toBeNull();
  expect(await listSavedPilotPlans(guest)).toEqual([]);
  const account = await prisma.pilotAccount.findUniqueOrThrow({
    where: { username: credentials.username },
  });
  expect(account.passwordHash).toMatch(/^scrypt\$32768\$8\$3\$/);
  expect(account.passwordHash).not.toContain(credentials.password);
  const principal = await findActivePilotMemberSession(prisma, registration.credential);
  if (!principal) throw new Error('Registered member session was missing.');
  expect(principal.id).toBe(guest.id);
  expect(await listSavedPilotPlans(principal)).toEqual([saved]);
  expect(await savePilotPlan(principal, token, snapshot)).toEqual(saved);
  await expect(deleteSavedPilotPlan(guest, saved.id)).rejects.toMatchObject({
    code: 'SESSION_REQUIRED',
  });
});

it('shares visits across member sessions, isolates accounts, and rotates only the current browser', async () => {
  const credentials = { username: 'multi_browser', password: 'another long fixture password' };
  const firstBrowser = await registerPilotAccount(prisma, credentials, {});
  const secondBrowser = await loginPilotAccount(prisma, credentials);
  const first = await findActivePilotMemberSession(prisma, firstBrowser.credential);
  const second = await findActivePilotMemberSession(prisma, secondBrowser.credential);
  if (!first || !second) throw new Error('Member sessions were missing.');
  expect(first).toMatchObject({ id: second.id });
  expect(first.memberSessionId).not.toEqual(second.memberSessionId);
  expect(await findActiveGuestSession(prisma, firstBrowser.credential)).toBeNull();

  const [saved, duplicate] = await Promise.all([
    savePilotPlan(first, token, snapshot),
    savePilotPlan(second, token, snapshot),
  ]);
  expect(saved).toEqual(duplicate);
  expect(await listSavedPilotPlans(second)).toEqual([saved]);
  const unrelatedAccount = await registerPilotAccount(
    prisma,
    { ...credentials, username: 'unrelated_account' },
    {},
  );
  const unrelated = await findActivePilotMemberSession(prisma, unrelatedAccount.credential);
  if (!unrelated) throw new Error('Unrelated member session was missing.');
  expect(await listSavedPilotPlans(unrelated)).toEqual([]);
  expect(await deleteSavedPilotPlan(unrelated, saved.id)).toBe(false);

  const rotated = await loginPilotAccount(prisma, credentials, firstBrowser.credential);
  expect(rotated.credential).not.toBe(firstBrowser.credential);
  expect(await findActivePilotMemberSession(prisma, firstBrowser.credential)).toBeNull();
  await expect(deleteSavedPilotPlan(first, saved.id)).rejects.toMatchObject({
    code: 'SESSION_REQUIRED',
  });
  await revokePilotMemberSession(prisma, rotated.credential);
  expect(await findActivePilotMemberSession(prisma, rotated.credential)).toBeNull();
  expect(await findActivePilotMemberSession(prisma, secondBrowser.credential)).toEqual(second);
  expect(await deleteSavedPilotPlan(second, saved.id)).toBe(true);
});

it('gives the same sign-in error for an unknown username and a wrong password', async () => {
  const credentials = { username: 'password_checks', password: 'a unique long fixture password' };
  await registerPilotAccount(prisma, credentials, {});
  await expect(registerPilotAccount(prisma, credentials, {})).rejects.toMatchObject({
    code: 'CONFLICT',
  });
  for (const invalid of [
    { ...credentials, username: 'unknown_account' },
    { ...credentials, password: 'different fixture password' },
  ]) {
    await expect(loginPilotAccount(prisma, invalid)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  }
});
