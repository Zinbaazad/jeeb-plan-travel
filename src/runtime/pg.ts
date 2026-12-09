import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { RuntimeEnvError, type DatabaseEnv } from '@/runtime/env';

export function createPostgresPool(config: DatabaseEnv): Pool {
  const uri = new URL(config.databaseUrl);
  const tlsRequired =
    config.appEnv === 'staging' || config.appEnv === 'production' || Boolean(config.databaseCaPem);

  let ca: string | undefined;
  if (config.databaseCaPem) {
    try {
      ca = readFileSync(config.databaseCaPem, 'utf8');
    } catch {
      throw new RuntimeEnvError('Invalid runtime environment variables: DATABASE_CA_PEM.');
    }
  }

  if (tlsRequired) {
    // pg applies SSL query parameters after the pool's TLS options.
    for (const name of [...uri.searchParams.keys()]) {
      if (name.toLowerCase().startsWith('ssl')) uri.searchParams.delete(name);
    }
  }

  return new Pool({
    connectionString: uri.toString(),
    connectionTimeoutMillis: 5000,
    max: config.dbPoolMax,
    ssl: tlsRequired ? { rejectUnauthorized: true, ca } : undefined,
  });
}
