import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  createGuestSession,
  findActiveGuestSession,
  requireGuestOwnership,
  revokeGuestSession,
} from '@/services/session/guest';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('TEST_DATABASE_URL is required for guest integration tests.');
const schema = `t006_guest_${randomUUID().replaceAll('-', '')}`;
const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 5_000 });
const prismaUrl = new URL(databaseUrl);
prismaUrl.searchParams.set('schema', schema);
const prisma = new PrismaClient({ datasourceUrl: prismaUrl.toString() });

const day = (offset: number) => new Date(Date.UTC(2026, 0, 1 + offset));

beforeAll(async () => {
  const { rows } = await pool.query<{ server_version_num: string }>('SHOW server_version_num');
  expect(Number(rows[0].server_version_num)).toBeGreaterThanOrEqual(170000);
  expect(Number(rows[0].server_version_num)).toBeLessThan(180000);
  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    await client.query(
      await readFile(
        new URL('../../prisma/migrations/0001_init/migration.sql', import.meta.url),
        'utf8',
      ),
    );
    await client.query(
      await readFile(
        new URL('../../prisma/migrations/0002_guest_identity/migration.sql', import.meta.url),
        'utf8',
      ),
    );
  } finally {
    client.release();
  }
});

afterAll(async () => {
  await prisma.$disconnect();
  try {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await pool.end();
  }
});

it('creates an independent Tehran guest and settings with a SHA-256 hash only', async () => {
  const guest = await createGuestSession(prisma, day(0));
  const row = await prisma.guestSession.findUniqueOrThrow({
    where: { id: guest.id },
    include: { homeCity: true, settings: true },
  });

  expect(await prisma.user.count()).toBe(0);
  expect(Buffer.from(guest.credential, 'base64url').byteLength).toBe(32);
  expect(row.tokenHash).toBe(createHash('sha256').update(guest.credential).digest('hex'));
  expect(JSON.stringify(row).includes(guest.credential)).toBe(false);
  expect(row.homeCity).toMatchObject({ id: 'tehran', timezone: 'Asia/Tehran' });
  expect(row.settings).toMatchObject({
    sessionId: guest.id,
    theme: 'system',
    interests: [],
    preferenceVersion: 0,
  });
  await expect(
    prisma.guestSession.update({ where: { id: guest.id }, data: { homeCityId: 'missing-city' } }),
  ).rejects.toMatchObject({ code: 'P2003' });
});

it('resolves the same owner without accepting another owner or a malformed credential', async () => {
  const first = await createGuestSession(prisma, day(0));
  const second = await createGuestSession(prisma, day(0));
  const principal = await findActiveGuestSession(prisma, first.credential, day(1));
  expect(principal).toEqual({ id: first.id, homeCityId: 'tehran' });
  if (!principal) throw new Error('Guest was not restored.');
  expect(() => requireGuestOwnership(principal, first.id)).not.toThrow();
  expect(() => requireGuestOwnership(principal, second.id)).toThrow(
    expect.objectContaining({ code: 'NOT_FOUND' }),
  );
  expect(await findActiveGuestSession(prisma, 'bad-credential', day(1))).toBeNull();
  expect(
    await findActiveGuestSession(prisma, randomUUID().replaceAll('-', '').padEnd(43, 'A'), day(1)),
  ).toBeNull();
});

it('rejects idle expiry at day 30 and absolute expiry at day 90 even after activity', async () => {
  const idle = await createGuestSession(prisma, day(0));
  expect(await findActiveGuestSession(prisma, idle.credential, day(30))).toBeNull();
  expect(
    await findActiveGuestSession(prisma, idle.credential, new Date(day(30).getTime() - 1)),
  ).not.toBeNull();

  const active = await createGuestSession(prisma, day(0));
  for (const offset of [29, 58, 87]) {
    expect(await findActiveGuestSession(prisma, active.credential, day(offset))).not.toBeNull();
  }
  expect(await findActiveGuestSession(prisma, active.credential, day(90))).toBeNull();
});

it('does not move the idle clock backwards and does not restore a revoked guest', async () => {
  const guest = await createGuestSession(prisma, day(0));
  await Promise.all([
    findActiveGuestSession(prisma, guest.credential, day(10)),
    findActiveGuestSession(prisma, guest.credential, day(9)),
  ]);
  expect(await prisma.guestSession.findUnique({ where: { id: guest.id } })).toMatchObject({
    lastSeenAt: day(10),
  });
  await revokeGuestSession(prisma, guest, day(11));
  await revokeGuestSession(prisma, guest, day(12));
  expect(await findActiveGuestSession(prisma, guest.credential, day(12))).toBeNull();
  expect(await prisma.guestSession.findUnique({ where: { id: guest.id } })).toMatchObject({
    revokedAt: day(11),
  });
});
