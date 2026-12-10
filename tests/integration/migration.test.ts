import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Pool } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate, RELEASE_LOCK_KEY } from '@/worker/migrate';

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error('TEST_DATABASE_URL is required for migration tests.');
const fixtureUrl = new URL(connectionString);
const addressOptions = ['host', 'hostaddr', 'port', 'database', 'dbname'];
if (
  !['localhost', '127.0.0.1', '[::1]'].includes(fixtureUrl.hostname) ||
  addressOptions.some((option) => fixtureUrl.searchParams.has(option))
) {
  throw new Error('Migration tests require a loopback PostgreSQL fixture.');
}

const migrationDirectory = new URL('../../prisma/migrations/', import.meta.url);
const migrationNames = readdirSync(migrationDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const latestMigration = migrationNames.at(-1);

const suffix = randomUUID().replaceAll('-', '');
const admin = new Pool({ connectionString, connectionTimeoutMillis: 5_000 });
const databases = new Map<string, Pool>();
const roles: string[] = [];
const migrationRole = `t009_migrate_${suffix}`;
const migrationPassword = randomUUID().replaceAll('-', '');

beforeAll(async () => {
  const { rows } = await admin.query<{ server_version_num: string }>('SHOW server_version_num');
  expect(Number(rows[0].server_version_num)).toBeGreaterThanOrEqual(170000);
  expect(Number(rows[0].server_version_num)).toBeLessThan(180000);
  await admin.query(`CREATE ROLE "${migrationRole}" LOGIN PASSWORD '${migrationPassword}'`);
  roles.push(migrationRole);
});

afterAll(async () => {
  try {
    for (const [name, pool] of databases) {
      await pool.end();
      await admin.query(`DROP DATABASE "${name}"`);
    }
    for (const name of roles) await admin.query(`DROP ROLE "${name}"`);
  } finally {
    await admin.end();
  }
});

async function createDatabase(purpose: string) {
  const name = `t009_${purpose}_${suffix}`;
  const url = new URL(fixtureUrl);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString(), connectionTimeoutMillis: 5_000 });
  await admin.query(`CREATE DATABASE "${name}" OWNER "${migrationRole}"`);
  databases.set(name, pool);
  url.username = migrationRole;
  url.password = migrationPassword;
  return { pool, env: { APP_ENV: 'test', MIGRATION_DATABASE_URL: url.toString() } };
}

async function appliedMigrations(pool: Pool) {
  const history = await pool.query<{ migration_name: string }>(
    'SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name',
  );
  return history.rows.map(({ migration_name }) => migration_name);
}

async function expectMigrated(pool: Pool) {
  expect(await appliedMigrations(pool)).toEqual(migrationNames);
  expect(await pool.query('SELECT version FROM pgboss.version')).toMatchObject({
    rows: [{ version: 48 }],
  });
  const queues = await pool.query<{ name: string }>('SELECT name FROM pgboss.queue ORDER BY name');
  expect(queues.rows.map(({ name }) => name)).toEqual([
    'catalog.ingest',
    'maintenance.cleanup',
    'plan.generate',
  ]);
}

it('serializes releases before either schema is installed and safely replays', async () => {
  const { pool, env } = await createDatabase('fresh');
  const locker = await pool.connect();
  await locker.query('SELECT pg_advisory_lock($1::bigint)', [RELEASE_LOCK_KEY]);
  const attempts = Promise.allSettled([migrate(env), migrate(env)]);

  try {
    await expect
      .poll(async () => {
        const { rows } = await pool.query<{ waiting: number }>(`
        SELECT count(*)::int AS waiting
        FROM pg_locks
        WHERE locktype = 'advisory' AND NOT granted
          AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
      `);
        return rows[0].waiting;
      })
      .toBe(2);
    expect(
      await pool.query(
        "SELECT to_regclass('public.users'), to_regclass('pgboss.version') AS queue",
      ),
    ).toMatchObject({
      rows: [{ to_regclass: null, queue: null }],
    });
  } finally {
    await locker.query('SELECT pg_advisory_unlock($1::bigint)', [RELEASE_LOCK_KEY]);
    locker.release();
    expect(await attempts).toEqual([
      { status: 'fulfilled', value: { appSchemaVersion: latestMigration, queueSchemaVersion: 48 } },
      { status: 'fulfilled', value: { appSchemaVersion: latestMigration, queueSchemaVersion: 48 } },
    ]);
  }

  await expectMigrated(pool);
}, 45_000);

it('upgrades the boilerplate baseline and preserves existing application rows', async () => {
  const { pool, env } = await createDatabase('baseline');
  const baseline = new Pool({ connectionString: env.MIGRATION_DATABASE_URL });
  try {
    await baseline.query(
      readFileSync(new URL('0001_init/migration.sql', migrationDirectory), 'utf8'),
    );
  } finally {
    await baseline.end();
  }
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  execFileSync(
    process.execPath,
    [prismaCli, 'migrate', 'resolve', '--applied', '0001_init', '--schema', 'prisma/schema.prisma'],
    {
      env: {
        NODE_ENV: 'test',
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        DATABASE_URL: env.MIGRATION_DATABASE_URL,
        JEEB_MIGRATION_RUNTIME: '1',
        CHECKPOINT_DISABLE: '1',
      },
      stdio: 'ignore',
    },
  );
  expect(await appliedMigrations(pool)).toEqual(['0001_init']);
  await pool.query(`
    INSERT INTO public.users (id, username, "passwordHash", "fullName", "updatedAt")
    VALUES ('baseline-user', 'baseline-login', 'fixture-hash', 'Fixture', now())
  `);

  await migrate(env);
  await expectMigrated(pool);
  expect(await pool.query('SELECT id FROM public.users')).toMatchObject({
    rows: [{ id: 'baseline-user' }],
  });

  for (const kind of ['web', 'worker']) {
    const role = `t009_${kind}_${suffix}`;
    await admin.query(`CREATE ROLE "${role}" NOLOGIN`);
    roles.push(role);
    await pool.query(`GRANT USAGE ON SCHEMA public, pgboss TO "${role}"`);
    await pool.query(`GRANT SELECT ON public.users, pgboss.version TO "${role}"`);
    const client = await pool.connect();
    try {
      await client.query(`SET ROLE "${role}"`);
      await client.query('SELECT id FROM public.users');
      await client.query('SELECT version FROM pgboss.version');
      await expect(
        client.query('CREATE TABLE public.forbidden (id integer)'),
      ).rejects.toMatchObject({
        code: '42501',
      });
      await expect(
        client.query('CREATE TABLE pgboss.forbidden (id integer)'),
      ).rejects.toMatchObject({
        code: '42501',
      });
    } finally {
      await client.query('RESET ROLE');
      client.release();
    }
  }
});

it('fails by variable name when only regular runtime credentials are available', async () => {
  await expect(migrate({ DATABASE_URL: connectionString })).rejects.toThrow(
    /MIGRATION_DATABASE_URL/,
  );
});

it('reports a redacted Prisma failure and can retry the release', async () => {
  const { pool, env } = await createDatabase('failed');
  await pool.query('CREATE TABLE public.blocker (id integer)');
  await expect(migrate(env)).rejects.toThrow(/^Application migrations failed \(P3005\)\.$/);
  await pool.query('DROP TABLE public.blocker');
  await migrate(env);
  await expectMigrated(pool);
});
