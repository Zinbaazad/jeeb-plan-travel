import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPostgresPool } from '@/runtime/pg';
import type { DatabaseEnv } from '@/runtime/env';

const config: DatabaseEnv = {
  appEnv: 'test',
  databaseUrl: 'postgresql://test:test@127.0.0.1:1/fixture',
  dbPoolMax: 3,
};

describe('plain Node PostgreSQL pool', () => {
  it('uses the role pool budget and a bounded connection time', async () => {
    const pool = createPostgresPool(config);
    try {
      expect(pool.options.max).toBe(3);
      expect(pool.options.connectionTimeoutMillis).toBe(5000);
      expect(pool.options.connectionString).toBe(config.databaseUrl);
    } finally {
      await pool.end();
    }
  });

  it('preserves verified TLS across the connection string and driver options', async () => {
    const pool = createPostgresPool({
      ...config,
      appEnv: 'staging',
      databaseUrl: `${config.databaseUrl}?sslmode=require&sslaccept=strict`,
    });
    try {
      expect(pool.options.ssl).toMatchObject({ rejectUnauthorized: true });
      expect(pool.options.connectionString).toBe(config.databaseUrl);
    } finally {
      await pool.end();
    }
  });

  it('reports an unreadable CA by variable name', () => {
    const path = join(tmpdir(), 'jeeb-plan-nonexistent-ca-file.pem');
    expect(() => createPostgresPool({ ...config, databaseCaPem: path })).toThrow(
      /^Invalid runtime environment variables: DATABASE_CA_PEM\.$/,
    );
  });
});
