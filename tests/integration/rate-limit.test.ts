import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { consumeRateLimit, type RateLimitPolicy } from '@/services/session/rate-limit';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('TEST_DATABASE_URL is required for quota integration tests.');
const schema = `t007_limits_${randomUUID().replaceAll('-', '')}`;
const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 5_000 });
const prismaUrl = new URL(databaseUrl);
prismaUrl.searchParams.set('schema', schema);
prismaUrl.searchParams.set('connection_limit', '1');
const replicas = Array.from(
  { length: 2 },
  () => new PrismaClient({ datasourceUrl: prismaUrl.toString() }),
);
const [left, right] = replicas;
const secret = 'fixture-rate-limit-key-for-isolated-db';
const planner: RateLimitPolicy = { purpose: 'planner-submit', limit: 1, windowSeconds: 600 };

beforeAll(async () => {
  const client = await pool.connect();
  try {
    expect((await client.query('SHOW server_version_num')).rows[0].server_version_num).toMatch(
      /^17\d{4}$/,
    );
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    await client.query(
      await readFile(
        new URL('../../prisma/migrations/0004_request_limits/migration.sql', import.meta.url),
        'utf8',
      ),
    );
  } finally {
    client.release();
  }
});

afterAll(async () => {
  await Promise.all(replicas.map((db) => db.$disconnect()));
  try {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await pool.end();
  }
});

it('admits exactly the configured limit across independent PostgreSQL replica connections', async () => {
  const [[a], [b]] = await Promise.all(
    replicas.map((db) => db.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`),
  );
  expect(a.pid).not.toBe(b.pid);
  const subject = { kind: 'network', value: '203.0.113.9' } as const;
  const policy: RateLimitPolicy = { purpose: 'guest-create', limit: 4, windowSeconds: 600 };
  const attempts = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      consumeRateLimit(replicas[i % 2], secret, policy, subject),
    ),
  );
  expect(attempts.filter(({ allowed }) => allowed)).toHaveLength(4);
  for (const attempt of attempts) {
    if (!attempt.allowed) {
      expect(attempt.retryAfterSeconds).toBeGreaterThanOrEqual(1);
      expect(attempt.retryAfterSeconds).toBeLessThanOrEqual(600);
    }
  }
  const buckets = await left.requestLimit.findMany();
  expect(buckets).toHaveLength(1);
  expect(buckets[0]).toMatchObject({ bucketKey: expect.stringMatching(/^[0-9a-f]{64}$/), used: 4 });
  expect(JSON.stringify(buckets).includes(subject.value)).toBe(false);
});

it('isolates session keys and purposes and prunes old digests', async () => {
  const first = { kind: 'session', value: randomUUID() } as const;
  const second = { kind: 'session', value: randomUUID() } as const;
  const admin = { ...planner, purpose: 'admin-auth' } as const;
  const expired = 'f'.repeat(64);
  await left.requestLimit.create({ data: { bucketKey: expired, used: 1, expiresAt: new Date(0) } });

  expect(await consumeRateLimit(left, secret, planner, first)).toEqual({ allowed: true });
  expect(await consumeRateLimit(right, secret, planner, first)).toMatchObject({ allowed: false });
  expect(await consumeRateLimit(left, secret, planner, second)).toEqual({ allowed: true });
  expect(await consumeRateLimit(left, secret, admin, first)).toEqual({ allowed: true });
  expect(await left.requestLimit.findUnique({ where: { bucketKey: expired } })).toBeNull();
  const buckets = await left.requestLimit.findMany();
  expect(JSON.stringify(buckets).includes(first.value)).toBe(false);
});
