import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sendInTransaction } from '@/services/queue/transaction';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl)
  throw new Error('TEST_DATABASE_URL is required for PostgreSQL integration tests.');

const suffix = randomUUID().replaceAll('-', '');
const applicationSchema = `t002_app_${suffix}`;
const queueSchema = `t002_queue_${suffix}`;
const requestsTable = `"${applicationSchema}"."requests"`;
const queues = { commit: 't002.commit', rollback: 't002.rollback', race: 't002.race' };

const pool = new Pool({
  connectionString: databaseUrl,
  max: 2,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 7_000,
});
const boss = new PgBoss({
  connectionString: databaseUrl,
  schema: queueSchema,
  max: 1,
  schedule: false,
  supervise: false,
  registerInstance: false,
});

beforeAll(async () => {
  const { rows } = await pool.query<{ server_version_num: string }>('SHOW server_version_num');
  expect(Number(rows[0].server_version_num)).toBeGreaterThanOrEqual(170000);
  expect(Number(rows[0].server_version_num)).toBeLessThan(180000);

  await pool.query(`CREATE SCHEMA "${applicationSchema}"`);
  await pool.query(
    `CREATE TABLE ${requestsTable} (id uuid PRIMARY KEY, idempotency_key text UNIQUE NOT NULL)`,
  );
  await boss.start();
  for (const queue of Object.values(queues)) await boss.createQueue(queue);
  const schema = await pool.query<{ version: number }>(
    `SELECT version FROM "${queueSchema}".version`,
  );
  expect(schema.rows[0].version).toBe(48);
});

afterAll(async () => {
  try {
    await boss.stop();
    await pool.query(`DROP SCHEMA IF EXISTS "${queueSchema}", "${applicationSchema}" CASCADE`);
  } finally {
    await pool.end();
  }
});

async function transaction<T>(client: PoolClient, execute: () => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  try {
    const result = await execute();
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function requestIds(key: string) {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM ${requestsTable} WHERE idempotency_key = $1`,
    [key],
  );
  return rows.map(({ id }) => id);
}

async function submit(client: PoolClient, key: string, queue: string) {
  const requestId = randomUUID();
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO ${requestsTable} (id, idempotency_key) VALUES ($1, $2)
     ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [requestId, key],
  );
  if (rows.length === 0) {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM ${requestsTable} WHERE idempotency_key = $1`,
      [key],
    );
    return { requestId: existing.rows[0].id, jobId: null };
  }
  const jobId = await sendInTransaction(boss, client, queue, {
    schema_version: 1,
    work_id: requestId,
  });
  return { requestId, jobId };
}

describe('atomic request and pg-boss enqueue', () => {
  it('commits one request and its job together', async () => {
    const client = await pool.connect();
    try {
      const { requestId, jobId } = await transaction(client, () =>
        submit(client, 'commit', queues.commit),
      );
      expect(await requestIds('commit')).toEqual([requestId]);
      expect(await boss.findJobs(queues.commit)).toMatchObject([
        { id: jobId, data: { schema_version: 1, work_id: requestId } },
      ]);
    } finally {
      client.release();
    }
  });

  it('rolls back both writes after the job is queued', async () => {
    const client = await pool.connect();
    const rollback = new Error('roll back the queue proof');
    try {
      await expect(
        transaction(client, async () => {
          const result = await submit(client, 'rollback', queues.rollback);
          expect(result.jobId).toEqual(expect.any(String));
          expect(await boss.findJobs(queues.rollback)).toEqual([]);
          throw rollback;
        }),
      ).rejects.toBe(rollback);
      expect(await requestIds('rollback')).toEqual([]);
      expect(await boss.findJobs(queues.rollback)).toEqual([]);
    } finally {
      client.release();
    }
  });

  it('commits a single job when two connections race the same key', async () => {
    const left = await pool.connect();
    let right: PoolClient | undefined;
    let results: Awaited<ReturnType<typeof submit>>[];
    try {
      const second = await pool.connect();
      right = second;
      const [leftBackend, rightBackend] = await Promise.all([
        left.query<{ pid: number }>('SELECT pg_backend_pid() AS pid'),
        second.query<{ pid: number }>('SELECT pg_backend_pid() AS pid'),
      ]);
      expect(leftBackend.rows[0].pid).not.toBe(rightBackend.rows[0].pid);

      const attempts = await Promise.allSettled([
        transaction(left, () => submit(left, 'race', queues.race)),
        transaction(second, () => submit(second, 'race', queues.race)),
      ]);
      results = attempts.map((attempt) => {
        if (attempt.status === 'rejected') throw attempt.reason;
        return attempt.value;
      });
    } finally {
      right?.release();
      left.release();
    }
    const [winner, retry] = results[0].jobId ? results : [results[1], results[0]];
    expect(winner.jobId).toEqual(expect.any(String));
    expect(retry).toEqual({ requestId: winner.requestId, jobId: null });
    expect(await requestIds('race')).toEqual([winner.requestId]);
    expect(await boss.findJobs(queues.race)).toMatchObject([
      { id: winner.jobId, data: { schema_version: 1, work_id: winner.requestId } },
    ]);
  });
});
