import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadMigrationEnv, loadWebEnv, loadWorkerEnv } from '@/runtime/env';

const databaseUrl = 'postgresql://test:test@db.example.invalid/app';
const migrationUrl = 'postgresql://migrator:test@db.example.invalid/app';
const oidcFixture = {
  ADMIN_OIDC_ISSUER: 'https://id.example.invalid/tenant',
  ADMIN_OIDC_CLIENT_ID: 'admin-fixture',
  ADMIN_OIDC_CLIENT_SECRET: 'test-fixture-client-secret',
  ADMIN_SESSION_SECRET: 'o'.repeat(43),
  ADMIN_OIDC_REQUIRED_ACR: 'fixture-mfa',
};

describe('role-specific runtime environment', () => {
  it('reads web settings and normalizes a complete origin', () => {
    expect(
      loadWebEnv({
        DATABASE_URL: databaseUrl,
        NODE_ENV: 'test',
        APP_ORIGIN: 'http://localhost:3100/',
        PORT: '3100',
        HOSTNAME: '127.0.0.1',
        DB_POOL_MAX: '4',
        LOG_LEVEL: 'warn',
      }),
    ).toMatchObject({
      appEnv: 'test',
      databaseUrl,
      dbPoolMax: 4,
      appOrigin: 'http://localhost:3100',
      port: 3100,
      hostname: '127.0.0.1',
      logLevel: 'warn',
    });
  });

  it('keeps test runtime mode distinct from the production build mode', () => {
    expect(
      loadWebEnv({ NODE_ENV: 'production', APP_ENV: 'test', DATABASE_URL: databaseUrl }),
    ).toMatchObject({
      appEnv: 'test',
      nodeEnv: 'production',
      appOrigin: 'http://localhost:3000',
      dbPoolMax: 5,
    });
  });

  it('requires a web origin when runtime defaults to production', () => {
    expect(() => loadWebEnv({ NODE_ENV: 'production', DATABASE_URL: databaseUrl })).toThrow(
      /APP_ORIGIN/,
    );
    expect(() =>
      loadWebEnv({
        APP_ENV: 'staging',
        APP_ORIGIN: 'http://example.invalid',
        DATABASE_URL: databaseUrl,
      }),
    ).toThrow(/APP_ORIGIN/);
  });

  it.each([
    'https://user:fixture-private-value@stage.example.invalid',
    'https://stage.example.invalid/path',
    'https://stage.example.invalid?query=value',
    'https://stage.example.invalid#fragment',
  ])('rejects a web URL with components beyond the origin', (APP_ORIGIN) => {
    expect(() => loadWebEnv({ APP_ORIGIN, DATABASE_URL: databaseUrl })).toThrow(/APP_ORIGIN/);
    expect(() => loadWebEnv({ APP_ORIGIN, DATABASE_URL: databaseUrl })).not.toThrow(
      /fixture-private-value/,
    );
  });

  it('validates the worker without consuming web, migration or provider configuration', () => {
    const input = {
      APP_ENV: 'staging',
      DATABASE_URL: databaseUrl,
      APP_ORIGIN: 'not-an-origin',
      get MIGRATION_DATABASE_URL(): string {
        throw new Error('Migration settings were read by the worker');
      },
      get DEEPSEEK_API_KEY(): string {
        throw new Error('A provider key was read by the worker');
      },
    };

    expect(loadWorkerEnv(input)).toMatchObject({ appEnv: 'staging', databaseUrl, dbPoolMax: 5 });
  });

  it('requires an independent migration URL and ignores the regular runtime URL', () => {
    expect(() => loadMigrationEnv({ DATABASE_URL: databaseUrl })).toThrow(/MIGRATION_DATABASE_URL/);
    expect(
      loadMigrationEnv({ MIGRATION_DATABASE_URL: migrationUrl, DATABASE_URL: 'unrelated' }),
    ).toMatchObject({ databaseUrl: migrationUrl });
  });

  it('reports the variable name without a malformed database credential', () => {
    const input = { DATABASE_URL: 'https://user:fixture-private-value@db.example.invalid/app' };

    expect(() => loadWorkerEnv(input)).toThrow(/DATABASE_URL/);
    expect(() => loadWorkerEnv(input)).not.toThrow(/fixture-private-value/);
    expect(() => loadWebEnv({})).toThrow(/DATABASE_URL/);
  });

  it.each(['0', '51', '1e1', '1.5', 'Infinity'])(
    'bounds the per-process pool size',
    (DB_POOL_MAX) => {
      expect(() => loadWorkerEnv({ DATABASE_URL: databaseUrl, DB_POOL_MAX })).toThrow(
        /DB_POOL_MAX/,
      );
    },
  );

  it.each(['0', '65536', '3000x'])('validates the web port', (PORT) => {
    expect(() => loadWebEnv({ DATABASE_URL: databaseUrl, PORT })).toThrow(/PORT/);
  });

  it.each([
    'sslmode=disable',
    'sslmode=prefer',
    'sslmode=require&sslmode=disable',
    'sslaccept=accept_invalid_certs',
    'ssl=false',
    'sslrootcert=unmanaged.pem',
    'host=%2Fvar%2Frun%2Fpostgresql',
  ])('rejects deployed database URLs that can bypass the verified TLS policy', (query) => {
    const DATABASE_URL = `${databaseUrl}?${query}`;

    expect(() => loadWorkerEnv({ APP_ENV: 'production', DATABASE_URL })).toThrow(/DATABASE_URL/);
    expect(() =>
      loadMigrationEnv({ APP_ENV: 'staging', MIGRATION_DATABASE_URL: DATABASE_URL }),
    ).toThrow(/MIGRATION_DATABASE_URL/);
  });

  it('accepts verified TLS settings and an absolute path for the mounted CA', () => {
    const DATABASE_CA_PEM = resolve('mounted-ca.pem');
    const DATABASE_URL = `${databaseUrl}?sslmode=require&sslaccept=strict`;

    expect(loadWorkerEnv({ APP_ENV: 'production', DATABASE_URL, DATABASE_CA_PEM })).toMatchObject({
      databaseUrl: DATABASE_URL,
      databaseCaPem: DATABASE_CA_PEM,
    });
    expect(() => loadWorkerEnv({ DATABASE_URL, DATABASE_CA_PEM: 'relative.pem' })).toThrow(
      /DATABASE_CA_PEM/,
    );
  });
});

it('requires a separate web rate-limit secret in deployed mode', () => {
  const input = {
    APP_ENV: 'staging',
    APP_ORIGIN: 'https://stage.example.invalid',
    DATABASE_URL: databaseUrl,
  };
  expect(() => loadWebEnv(input)).toThrow(/RATE_LIMIT_SECRET/);
  const RATE_LIMIT_SECRET = 'r'.repeat(43);
  const TRUSTED_INGRESS_TOKEN = 'p'.repeat(43);
  expect(
    loadWebEnv({ ...input, ...oidcFixture, RATE_LIMIT_SECRET, TRUSTED_INGRESS_TOKEN }),
  ).toMatchObject({
    rateLimitSecret: RATE_LIMIT_SECRET,
    trustedIngressToken: TRUSTED_INGRESS_TOKEN,
  });
  const invalid = { ...input, RATE_LIMIT_SECRET, TRUSTED_INGRESS_TOKEN: RATE_LIMIT_SECRET };
  expect(() => loadWebEnv(invalid)).toThrow(/TRUSTED_INGRESS_TOKEN/);
  expect(() => loadWebEnv(invalid)).not.toThrow(new RegExp(RATE_LIMIT_SECRET));
});

it('confines the uncredentialed shared quota to loopback dev and test', () => {
  const input = { DATABASE_URL: databaseUrl, APP_ENV: 'test' };
  expect(loadWebEnv(input).rateLimitSecret).toBeTruthy();
  expect(() => loadWebEnv({ ...input, APP_ORIGIN: 'https://external.example.invalid' })).toThrow(
    /RATE_LIMIT_SECRET/,
  );
  expect(() => loadWebEnv({ ...input, TRUSTED_INGRESS_TOKEN: 'p'.repeat(43) })).toThrow(
    /RATE_LIMIT_SECRET/,
  );
});

it('requires the complete OIDC tuple in staging and production', () => {
  const input = {
    APP_ENV: 'staging',
    APP_ORIGIN: 'https://stage.example.invalid',
    DATABASE_URL: databaseUrl,
    RATE_LIMIT_SECRET: 'r'.repeat(43),
  };
  expect(() => loadWebEnv(input)).toThrow(/ADMIN_OIDC_ISSUER.*ADMIN_SESSION_SECRET/);
  expect(loadWebEnv({ ...input, ...oidcFixture }).adminOidc).toMatchObject({
    issuer: oidcFixture.ADMIN_OIDC_ISSUER,
    callback: 'https://stage.example.invalid/api/admin/auth/callback',
    allowHttp: false,
  });
  const insecure = { ...input, ...oidcFixture, ADMIN_OIDC_ISSUER: 'http://127.0.0.1:3193' };
  expect(() => loadWebEnv(insecure)).toThrow(/ADMIN_OIDC_ISSUER/);
});

it('allows fake HTTP OIDC only on loopback in an explicit local app mode', () => {
  const input = {
    ...oidcFixture,
    APP_ENV: 'test',
    DATABASE_URL: databaseUrl,
    ADMIN_OIDC_ISSUER: 'http://127.0.0.1:3193',
  };
  expect(loadWebEnv(input).adminOidc?.allowHttp).toBe(true);
  expect(() => loadWebEnv({ ...input, ADMIN_OIDC_ISSUER: 'http://id.example.invalid' })).toThrow(
    /ADMIN_OIDC_ISSUER/,
  );
  expect(() => loadWebEnv({ ...input, ADMIN_OIDC_CLIENT_SECRET: '' })).toThrow(
    /ADMIN_OIDC_CLIENT_SECRET/,
  );
});
