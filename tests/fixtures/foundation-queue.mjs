import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { Pool } from 'pg';

const queue = 'foundation.smoke';
const mode = process.env.JEEB_SMOKE_MODE;
assert.ok(mode === 'enqueue' || mode === 'consume', 'Set the foundation smoke mode.');

const connectionString =
  mode === 'enqueue' ? process.env.MIGRATION_DATABASE_URL : process.env.DATABASE_URL;
const url = URL.parse(connectionString ?? '');
const composeFixture =
  process.env.APP_ENV === 'development' &&
  url?.hostname === 'db' &&
  url.port === '5432' &&
  url.pathname === '/app';
const localFixture =
  process.env.APP_ENV === 'test' &&
  url?.hostname === '127.0.0.1' &&
  /^\/t012_[a-z0-9_]+$/.test(url.pathname);
assert.ok(
  url &&
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    (composeFixture || localFixture) &&
    [...url.searchParams.keys()].every((key) => key === 'schema'),
  'Foundation smoke requires a dedicated fixture database.',
);

// The Docker gate streams this file into the existing worker image from /app.
const { createWorker, runWorker } = await import(pathToFileURL(resolve('dist/worker.js')).href);
const pool = new Pool({
  connectionString: url.toString(),
  max: 2,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 5_000,
});
const boss = createWorker({ executeSql: (sql, values) => pool.query(sql, values) });
let backgroundErrors = 0;
boss.on('error', () => {
  backgroundErrors++;
});

async function jobState(jobId) {
  const { rows } = await pool.query('SELECT state FROM pgboss.job WHERE name = $1 AND id = $2', [
    queue,
    jobId,
  ]);
  assert.equal(rows.length, 1, 'Expected one durable fixture job.');
  return rows[0].state;
}

async function enqueue() {
  const workId = randomUUID();
  try {
    await boss.start();
    await boss.createQueue(queue, { partition: false });
    const jobId = await boss.send(queue, { schema_version: 1, work_id: workId });
    assert.ok(jobId, 'Queue did not create the fixture job.');
    assert.equal(await jobState(jobId), 'created');
    return `${jobId} ${workId}`;
  } finally {
    await boss.stop();
  }
}

async function consume() {
  const jobId = process.env.JEEB_SMOKE_JOB_ID;
  const workId = process.env.JEEB_SMOKE_WORK_ID;
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  assert.ok(jobId && uuid.test(jobId) && workId && uuid.test(workId), 'Expected fixture IDs.');
  assert.equal(await jobState(jobId), 'created', 'Fixture job must survive restart before claim.');

  let claims = 0;
  const claimed = Promise.withResolvers();
  const shutdown = new AbortController();
  const timer = new AbortController();
  const running = runWorker(boss, shutdown.signal, async () => {
    await boss.work(queue, { pollingIntervalSeconds: 1 }, async ([job]) => {
      claims++;
      try {
        assert.equal(job.id, jobId);
        assert.deepEqual(job.data, { schema_version: 1, work_id: workId });
        claimed.resolve();
      } catch (error) {
        claimed.reject(error);
        throw error;
      }
    });
  });
  try {
    await Promise.race([
      claimed.promise,
      running.then(() => {
        throw new Error('Worker stopped before claiming the fixture job.');
      }),
      delay(6_000, undefined, { signal: timer.signal }).then(() => {
        throw new Error('Fixture job claim timed out.');
      }),
    ]);
  } finally {
    timer.abort();
    shutdown.abort();
    await running;
  }

  assert.equal(claims, 1);
  assert.equal(await jobState(jobId), 'completed');
  return JSON.stringify({ event: 'foundation_fixture_completed', job_id: jobId, claims });
}

try {
  const { rows } = await pool.query("SELECT has_schema_privilege('pgboss', 'CREATE') AS queue_ddl");
  assert.equal(rows[0].queue_ddl, mode === 'enqueue', 'Use the matching fixture database role.');
  const evidence = mode === 'enqueue' ? await enqueue() : await consume();
  assert.equal(backgroundErrors, 0, 'Worker reported a background error.');
  console.log(evidence);
} finally {
  await pool.end();
}
