import { PrismaClient } from '@prisma/client';
import type { DatabaseEnv } from '@/runtime/env';

const CONNECT_TIMEOUT_SECONDS = 5;
const POOL_TIMEOUT_SECONDS = 10;

export function buildPrismaDatabaseUrl(config: DatabaseEnv): string {
  const url = new URL(config.databaseUrl);
  url.searchParams.set('connection_limit', String(config.dbPoolMax));
  url.searchParams.set('connect_timeout', String(CONNECT_TIMEOUT_SECONDS));
  url.searchParams.set('pool_timeout', String(POOL_TIMEOUT_SECONDS));

  url.searchParams.set('sslaccept', 'strict');
  if (config.appEnv === 'staging' || config.appEnv === 'production' || config.databaseCaPem) {
    url.searchParams.set('sslmode', 'require');
  }
  if (config.databaseCaPem) {
    url.searchParams.set('sslcert', config.databaseCaPem);
  }

  return url.toString();
}

export function createPrismaClient(config: DatabaseEnv, { logQueries = false } = {}): PrismaClient {
  const local = config.appEnv === 'development' || config.appEnv === 'test';
  return new PrismaClient({
    datasourceUrl: buildPrismaDatabaseUrl(config),
    log: logQueries && local ? ['query'] : [],
  });
}
