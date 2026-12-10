import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startHeartbeat } from '@/worker/heartbeat';
import { createWorker, runWorker } from '@/worker/index';
import { migrate } from '@/worker/migrate';

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error('TEST_DATABASE_URL is required for worker integration.');
const fixtureUrl = new URL(connectionString);
const addressOptions = ['host', 'hostaddr', 'port', 'database', 'dbname'];
if (
  !['postgres:', 'postgresql:'].includes(fixtureUrl.protocol) ||
  !['localhost', '127.0.0.1', '[::1]'].includes(fixtureUrl.hostname) ||
  [...fixtureUrl.searchParams.keys()].some((key) => addressOptions.includes(key.toLowerCase()))
) {
  throw new Error('Worker integration requires a loopback PostgreSQL fixture.');
}

const database = `t011_worker_process_${randomUUID().replaceAll('-', '')}`;
const role = `${database}_run`;
const password = randomUUID().replaceAll('-', '');
const provisionerUrl = new URL(fixtureUrl);
provisionerUrl.pathname = `/${database}`;
const workerUrl = new URL(provisionerUrl);
workerUrl.username = role;
workerUrl.password = password;

const poolOptions = { max: 2, connectionTimeoutMillis: 5_000, statement_timeout: 5_000 };
const admin = new Pool({ ...poolOptions, connectionString });
const provisioner = new Pool({ ...poolOptions, connectionString: provisionerUrl.toString() });
const runtime = new Pool({ ...poolOptions, connectionString: workerUrl.toString() });
let databaseCreated = false;
let roleCreated = false;

beforeAll(async () => {
  const { rows } = await admin.query('SHOW server_version_num');
  expect(Math.floor(Number(rows[0].server_version_num) / 10_000)).toBe(17);
  await admin.query(`CREATE DATABASE "${database}"`);
  databaseCreated = true;
  await admin.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  roleCreated = true;

  const versions = await migrate({
    APP_ENV: 'test',
    MIGRATION_DATABASE_URL: provisionerUrl.toString(),
  });
  expect(versions.queueSchemaVersion).toBe(48);
  await provisioner.query(`GRANT USAGE ON SCHEMA pgboss TO "${role}"`);
  await provisioner.query(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA pgboss TO "${role}"`,
  );
  await provisioner.query(`GRANT SELECT, INSERT, UPDATE ON public.worker_heartbeat TO "${role}"`);
  await expect(runtime.query('CREATE TABLE pgboss.forbidden (id integer)')).rejects.toMatchObject({
    code: '42501',
  });
});

afterAll(async () => {
  try {
    await Promise.all([provisioner.end(), runtime.end()]);
    if (databaseCreated) await admin.query(`DROP DATABASE "${database}"`);
    if (roleCreated) await admin.query(`DROP ROLE "${role}"`);
  } finally {
    await admin.end();
  }
});

async function beforeDeadline<T>(promise: Promise<T>, failure: string): Promise<T> {
  const timer = new AbortController();
  try {
    return await Promise.race([
      promise,
      delay(6_000, undefined, { signal: timer.signal }).then(() => {
        throw new Error(failure);
      }),
    ]);
  } finally {
    timer.abort();
  }
}

it('preserves one heartbeat row and advances its timestamp on worker restart', async () => {
  const replica = 'fixture-restarted-worker';
  const stop = await startHeartbeat(runtime, workerUrl.toString(), replica, () => {
    throw new Error('Heartbeat failed.');
  });
  let first: Date;
  try {
    const { rows } = await runtime.query<{ last_seen_at: Date }>(
      'SELECT last_seen_at FROM public.worker_heartbeat WHERE replica_id = $1',
      [replica],
    );
    expect(rows).toHaveLength(1);
    first = rows[0].last_seen_at;
  } finally {
    await stop();
  }
  await delay(10);

  const stopRestart = await startHeartbeat(runtime, workerUrl.toString(), replica, () => {
    throw new Error('Heartbeat failed after restart.');
  });
  try {
    const { rows } = await runtime.query<{ last_seen_at: Date }>(
      'SELECT last_seen_at FROM public.worker_heartbeat WHERE replica_id = $1',
      [replica],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].last_seen_at.getTime()).toBeGreaterThan(first.getTime());
  } finally {
    await stopRestart();
  }
  await expect(runtime.query('CREATE TABLE public.forbidden (id integer)')).rejects.toMatchObject({
    code: '42501',
  });
});

it('allows queue DML and finishes an in-flight fixture job while the worker drains', async () => {
  const boss = createWorker({ executeSql: (sql, values) => runtime.query(sql, values) });
  let backgroundErrors = 0;
  boss.on('error', () => {
    backgroundErrors++;
  });
  const ready = Promise.withResolvers<void>();
  const entered = Promise.withResolvers<string>();
  const release = Promise.withResolvers<void>();
  const shutdown = new AbortController();
  const running = runWorker(boss, shutdown.signal, ready.resolve);

  try {
    await beforeDeadline(Promise.race([ready.promise, running]), 'Worker readiness timed out.');
    const queue = 'plan.generate';
    await boss.work(queue, { pollingIntervalSeconds: 1 }, async ([job]) => {
      entered.resolve(job.id);
      await release.promise;
    });
    const jobId = await boss.send(queue, { schema_version: 1, work_id: randomUUID() });
    expect(await beforeDeadline(entered.promise, 'Fixture job was not claimed.')).toBe(jobId);

    shutdown.abort();
    await expect(
      Promise.race([running.then(() => 'stopped'), delay(50, 'draining')]),
    ).resolves.toBe('draining');
    release.resolve();
    await beforeDeadline(running, 'Worker drain timed out.');

    expect(
      await runtime.query('SELECT state FROM pgboss.job WHERE id = $1', [jobId]),
    ).toMatchObject({
      rows: [{ state: 'completed' }],
    });
    expect(backgroundErrors).toBe(0);
  } finally {
    release.resolve();
    shutdown.abort();
    await beforeDeadline(running, 'Worker cleanup timed out.');
  }
});

it.skipIf(process.platform === 'win32')(
  'stops the built worker cleanly on POSIX SIGTERM',
  async () => {
    const entrypoint = fileURLToPath(new URL('../../dist/worker.js', import.meta.url));
    await access(entrypoint).catch(() => {
      throw new Error('Run npm run build:worker before the POSIX process integration test.');
    });
    const child = spawn(process.execPath, [entrypoint], {
      env: {
        NODE_ENV: 'test',
        APP_ENV: 'test',
        DATABASE_URL: workerUrl.toString(),
        WORKER_REPLICA_ID: 'fixture-posix-worker',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const ready = Promise.withResolvers<void>();
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk;
      if (output.includes('"event":"worker_started"')) ready.resolve();
    });
    child.stderr.resume();
    const closed = once(child, 'close');

    try {
      await beforeDeadline(
        Promise.race([ready.promise, closed]),
        'Worker process startup timed out.',
      );
      expect(output).toContain('"event":"worker_started"');
      expect(
        await runtime.query(
          'SELECT last_seen_at FROM public.worker_heartbeat WHERE replica_id = $1',
          ['fixture-posix-worker'],
        ),
      ).toMatchObject({ rows: [{ last_seen_at: expect.any(Date) }] });
      expect(child.kill('SIGTERM')).toBe(true);
      expect(await beforeDeadline(closed, 'Worker process shutdown timed out.')).toEqual([0, null]);
      expect(output).toContain('"event":"worker_stopped"');
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      await beforeDeadline(closed, 'Worker process cleanup timed out.');
    }
  },
);
