import type { Pool } from 'pg';
import { getWebEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { createPostgresPool, quotedApplicationSchema } from '@/runtime/pg';

// The running release depends on these migrations. Later additive migrations are compatible.
const REQUIRED_APP_MIGRATIONS = [
  '0001_init',
  '0002_guest_identity',
  '0003_worker_heartbeat',
  '0004_request_limits',
  '0005_admin_identity',
  '0006_saved_pilot_plans',
  '0007_pilot_accounts',
];
const QUEUE_SCHEMA_VERSION = 48; // pg-boss 12.40.1, recorded in ADR 010
const CONNECTION_TIMEOUT_MS = 750;
const QUERY_TIMEOUT_MS = 750;
type Readiness = 'ok' | 'error';

let probePool: Pool | undefined;
let pendingCheck: Promise<Readiness> | undefined;

export function isReadySchema(appMigrations: string[], queueVersion: number | null): boolean {
  return (
    queueVersion === QUEUE_SCHEMA_VERSION &&
    REQUIRED_APP_MIGRATIONS.every((migration) => appMigrations.includes(migration))
  );
}

async function probe(): Promise<Readiness> {
  try {
    const config = getWebEnv();
    if (!probePool) {
      probePool = createPostgresPool(
        { ...config, dbPoolMax: 1 },
        { connectionTimeoutMillis: CONNECTION_TIMEOUT_MS, statement_timeout: QUERY_TIMEOUT_MS },
      );
      probePool.on('error', () => {
        logger.warn({ error_code: 'READINESS_DB_CONNECTION' }, 'Readiness connection closed');
      });
    }

    const schema = quotedApplicationSchema(config.databaseUrl);
    const query = {
      text: `SELECT ARRAY(
        SELECT migration_name::text FROM ${schema}._prisma_migrations
        WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
          AND migration_name = ANY($1::text[])
      ) AS migrations,
      (SELECT version FROM pgboss.version LIMIT 1) AS queue_version`,
      values: [REQUIRED_APP_MIGRATIONS],
      query_timeout: QUERY_TIMEOUT_MS,
    };
    const { rows } = await probePool.query<{ migrations: string[]; queue_version: number | null }>(
      query,
    );
    if (isReadySchema(rows[0].migrations, rows[0].queue_version)) return 'ok';
    logger.warn({ error_code: 'READINESS_SCHEMA_INCOMPATIBLE' }, 'Readiness schema check failed');
  } catch {
    logger.warn({ error_code: 'READINESS_DB_ERROR' }, 'Readiness database check failed');
  }
  return 'error';
}

export function checkReadiness(): Promise<Readiness> {
  return (pendingCheck ??= probe().finally(() => {
    pendingCheck = undefined;
  }));
}
