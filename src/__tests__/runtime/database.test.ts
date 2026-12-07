import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildPrismaDatabaseUrl } from '@/runtime/database';
import type { DatabaseEnv } from '@/runtime/env';

const config: DatabaseEnv = {
  appEnv: 'test',
  databaseUrl: 'postgresql://test:test%40password@127.0.0.1:1/test?schema=fixture',
  dbPoolMax: 3,
};

describe('Prisma runtime configuration', () => {
  it('sets bounded pool and connection settings while preserving the database and schema', () => {
    const url = new URL(
      buildPrismaDatabaseUrl({
        ...config,
        databaseUrl: `${config.databaseUrl}&connection_limit=999&connection_limit=0&connect_timeout=0&pool_timeout=0`,
      }),
    );

    expect(url.password).toBe('test%40password');
    expect(url.pathname).toBe('/test');
    expect(url.searchParams.get('schema')).toBe('fixture');
    expect(url.searchParams.getAll('connection_limit')).toEqual(['3']);
    expect(url.searchParams.getAll('connect_timeout')).toEqual(['5']);
    expect(url.searchParams.getAll('pool_timeout')).toEqual(['10']);
    expect(url.searchParams.has('sslmode')).toBe(false);
  });

  it.each(['staging', 'production'] as const)(
    'requires verified PostgreSQL TLS in %s',
    (appEnv) => {
      const url = new URL(buildPrismaDatabaseUrl({ ...config, appEnv }));

      expect(url.searchParams.get('sslmode')).toBe('require');
      expect(url.searchParams.get('sslaccept')).toBe('strict');
      expect(url.searchParams.has('sslcert')).toBe(false);
    },
  );

  it('uses the injected CA file path and requires verified TLS when a CA is configured', () => {
    const databaseCaPem = '/run/secrets/database ca.pem';
    const url = new URL(buildPrismaDatabaseUrl({ ...config, databaseCaPem }));

    expect(url.searchParams.get('sslmode')).toBe('require');
    expect(url.searchParams.get('sslaccept')).toBe('strict');
    expect(url.searchParams.get('sslcert')).toBe(databaseCaPem);
  });

  it('constructs and closes a real Prisma client in Node outside the Next runtime', () => {
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `
          import { createPrismaClient } from './src/runtime/database.ts';
          const client = createPrismaClient(${JSON.stringify(config)});
          if (typeof client.$queryRaw !== 'function') process.exitCode = 1;
          await client.$disconnect();
        `,
      ],
      {
        cwd: fileURLToPath(new URL('../../../', import.meta.url)),
        timeout: 5000,
        env: { ...process.env, DATABASE_URL: '', MIGRATION_DATABASE_URL: '' },
        stdio: 'pipe',
      },
    );
  });
});
