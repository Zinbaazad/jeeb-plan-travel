import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import type { PoolClient } from 'pg';
import { PgBoss } from 'pg-boss';
import { buildPrismaDatabaseUrl } from '@/runtime/database';
import { loadMigrationEnv, RuntimeEnvError, type DatabaseEnv } from '@/runtime/env';
import { createPostgresPool } from '@/runtime/pg';

export const RELEASE_LOCK_KEY = 0x4a4545424d494752n; // JEEBMIGR
const QUEUES = ['plan.generate', 'catalog.ingest', 'maintenance.cleanup'];
const QUEUE_SCHEMA = 'pgboss';
const RELEASE_TIMEOUT_MS = 300_000;

class MigrationFailure extends Error {
  constructor(phase: string, code?: string) {
    super(code ? `${phase} failed (${code}).` : `${phase} failed.`);
  }
}

function deployApplication(config: DatabaseEnv, signal: AbortSignal) {
  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [cli, 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'],
      {
        env: {
          NODE_ENV: 'production',
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          TEMP: process.env.TEMP,
          TMP: process.env.TMP,
          TMPDIR: process.env.TMPDIR,
          DATABASE_URL: buildPrismaDatabaseUrl(config),
          JEEB_MIGRATION_RUNTIME: '1',
          CHECKPOINT_DISABLE: '1',
          NO_COLOR: '1',
        },
        signal,
        stdio: ['ignore', 'ignore', 'pipe'],
      },
    );
    let diagnostic = '';
    let prismaCode: string | undefined;
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      const output = diagnostic + chunk;
      prismaCode ??= output.match(/(?:^|\n)Error:\s*(P\d{4})\b/)?.[1];
      diagnostic = output.slice(-80);
    });
    child.on('error', () => {
      // Wait for close, including when a lost lock aborts an in-flight child.
    });
    child.on('close', (code) => {
      if (code === 0 && !signal.aborted) resolve();
      else reject(new MigrationFailure('Application migrations', prismaCode));
    });
  });
}

async function deployQueues(client: PoolClient, signal: AbortSignal) {
  const boss = new PgBoss({
    schema: QUEUE_SCHEMA,
    db: { executeSql: (text, values) => client.query(text, values) },
    migrate: true,
    createSchema: true,
    supervise: false,
    schedule: false,
    registerInstance: false,
  });
  let backgroundError = false;
  boss.on('error', () => {
    backgroundError = true;
  });

  try {
    await boss.start();
    const deadline = Date.now() + RELEASE_TIMEOUT_MS;
    for (;;) {
      signal.throwIfAborted();
      const operations = await boss.getBamStatus();
      if (backgroundError || operations.some(({ status }) => status === 'failed')) {
        throw new MigrationFailure('Queue background migrations');
      }
      if (operations.every(({ status }) => status === 'completed')) break;
      if (Date.now() >= deadline) throw new MigrationFailure('Queue background migrations');
      await delay(250, undefined, { signal });
    }

    for (const queue of QUEUES) await boss.createQueue(queue);
    const version = await boss.schemaVersion();
    if (version === null) throw new MigrationFailure('Queue schema verification');
    return version;
  } finally {
    await boss.stop();
  }
}

async function readApplicationVersion(client: PoolClient, databaseUrl: string) {
  const schema = new URL(databaseUrl).searchParams.get('schema') || 'public';
  const identifier = `"${schema.replaceAll('"', '""')}"`;
  const { rows } = await client.query<{ migration_name: string }>(`
    SELECT migration_name
    FROM ${identifier}._prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
    ORDER BY started_at DESC LIMIT 1
  `);
  const version = rows[0]?.migration_name;
  if (!version || !/^[a-zA-Z0-9_-]{1,128}$/.test(version)) {
    throw new MigrationFailure('Application schema verification');
  }
  return version;
}

export async function migrate(input?: Parameters<typeof loadMigrationEnv>[0]) {
  const config = loadMigrationEnv(input);
  const pool = createPostgresPool(config);
  const lock = new AbortController();
  let phase = 'Release lock';

  try {
    const client = await pool.connect();
    const lost = () => lock.abort();
    client.on('error', lost);
    try {
      await client.query("SET lock_timeout = '5min'");
      await client.query('SELECT pg_advisory_lock($1::bigint)', [RELEASE_LOCK_KEY]);
      phase = 'Application migrations';
      await deployApplication(config, lock.signal);
      phase = 'Queue migrations';
      const queueSchemaVersion = await deployQueues(client, lock.signal);
      phase = 'Application schema verification';
      const appSchemaVersion = await readApplicationVersion(client, config.databaseUrl);
      lock.signal.throwIfAborted();
      return { appSchemaVersion, queueSchemaVersion };
    } finally {
      client.removeListener('error', lost);
      // Destroy the lock-owning session even when either migrator fails.
      client.release(true);
    }
  } catch (error) {
    if (error instanceof MigrationFailure) throw error;
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    const sqlState = typeof code === 'string' && /^[A-Z0-9]{5}$/.test(code) ? code : undefined;
    throw new MigrationFailure(phase, sqlState);
  } finally {
    await pool.end();
  }
}

if (import.meta.main) {
  try {
    const versions = await migrate();
    console.log(JSON.stringify({ event: 'migration_completed', ...versions }));
  } catch (error) {
    const message =
      error instanceof RuntimeEnvError || error instanceof MigrationFailure
        ? error.message
        : 'Migration failed.';
    console.error(message);
    process.exitCode = 1;
  }
}
