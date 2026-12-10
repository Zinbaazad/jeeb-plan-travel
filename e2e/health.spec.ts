import { expect, test, type APIRequestContext } from '@playwright/test';
import { Pool } from 'pg';

test.use({ storageState: { cookies: [], origins: [] } });

async function checkReadiness(request: APIRequestContext, healthy: boolean) {
  const started = performance.now();
  const responses = await Promise.all(
    ['/api/health/ready', '/api/health'].map((path) => request.get(path, { maxRedirects: 0 })),
  );
  if (!healthy) expect(performance.now() - started).toBeLessThan(3_000);
  for (const response of responses) {
    expect(response.status()).toBe(healthy ? 200 : 503);
    expect(response.headers()['cache-control']).toBe('no-store');
    expect(await response.json()).toEqual({
      status: healthy ? 'healthy' : 'degraded',
      checks: { database: healthy ? 'ok' : 'error' },
      timestamp: expect.any(String),
    });
  }
}

test('public readiness and its alias have the same healthy contract', async ({ request }) => {
  await checkReadiness(request, true);
});

test('liveness stays healthy while PostgreSQL cannot answer readiness', async ({ request }) => {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required for the health fixture.');
  const fixture = new URL(connectionString);
  const addressOptions = ['host', 'hostaddr', 'port', 'database', 'dbname'];
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(fixture.hostname) ||
    [...fixture.searchParams.keys()].some((key) => addressOptions.includes(key.toLowerCase()))
  ) {
    throw new Error('The health test requires a loopback PostgreSQL fixture.');
  }

  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 1_000,
    statement_timeout: 2_000,
  });
  const blocker = await pool.connect();
  try {
    await blocker.query('BEGIN');
    await blocker.query('LOCK TABLE pgboss.version IN ACCESS EXCLUSIVE MODE');
    await checkReadiness(request, false);
    const live = await request.get('/api/health/live', { maxRedirects: 0, timeout: 3_000 });
    expect(live.status()).toBe(200);
    expect(live.headers()['cache-control']).toBe('no-store');
    expect(await live.json()).toEqual({ status: 'healthy', timestamp: expect.any(String) });
  } finally {
    await blocker.query('ROLLBACK');
    blocker.release();
    await pool.end();
  }
  await checkReadiness(request, true);
});

test('security headers are present', async ({ request }) => {
  const response = await request.get('/login');
  const headers = response.headers();
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
});
