import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { t } from '../src/lib/t';
import { fixtureOidcIssuer } from './fixtures/oidc';

test.use({ storageState: { cookies: [], origins: [] } });
const adminCookie = 'jibplan_admin_dev';
const flowCookie = adminCookie + '_oidc';
const subject = 'fixture-admin';
let pool: Pool;
let actorId: string;

test.beforeAll(async () => {
  const database = URL.parse(process.env.DATABASE_URL ?? '');
  if (
    !database ||
    !['postgres:', 'postgresql:'].includes(database.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
    [...database.searchParams.keys()].some((key) =>
      /^(host|hostaddr|port|database|dbname)$/i.test(key),
    )
  )
    throw new Error('Admin browser tests require an isolated loopback PostgreSQL fixture.');

  pool = new Pool({ connectionString: database.href, connectionTimeoutMillis: 5_000 });
  const result = await pool.query<{ id: string }>(
    `INSERT INTO admin_users (id, issuer, subject, role)
     VALUES ($1, $2, $3, 'DATA_ADMIN')
     ON CONFLICT (issuer, subject) DO UPDATE SET role = 'DATA_ADMIN'
     RETURNING id`,
    [randomUUID(), fixtureOidcIssuer, subject],
  );
  actorId = result.rows[0].id;
});

test.afterAll(async () => {
  if (!pool) return;
  try {
    if (actorId)
      await pool.query('DELETE FROM admin_users WHERE id = $1 AND issuer = $2 AND subject = $3', [
        actorId,
        fixtureOidcIssuer,
        subject,
      ]);
  } finally {
    await pool.end();
  }
});

test('fake MFA admits the enrolled admin and local logout revokes the cookie', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('/admin');
  const heading = page.getByRole('heading', { name: t('admin.page.title') });
  const logout = page.getByRole('button', { name: t('admin.page.logout') });
  await expect(heading).toBeVisible();

  for (const width of [320, 1280]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await page.reload();
      await expect(heading).toBeVisible();
      await expect(logout).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    }
  }

  const credential = (await context.cookies()).find(({ name }) => name === adminCookie);
  if (!credential || !baseURL) throw new Error('Expected the admin fixture cookie and app origin.');
  expect(credential.httpOnly).toBe(true);
  await logout.click();
  await expect(page).toHaveURL('/');
  expect((await context.cookies()).some(({ name }) => name === adminCookie)).toBe(false);

  await context.addCookies([{ name: adminCookie, value: credential.value, url: baseURL }]);
  const afterLogout = await context.request.get('/admin', { maxRedirects: 0 });
  expect(afterLogout.headers().location).toMatch(/\/api\/admin\/auth\/login$/);
});

test('rejects invalid return-to, bad state and replay of a consumed code', async ({
  context,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Expected the app origin.');
  const invalidRedirect = await context.request.get(
    '/api/admin/auth/login?return_to=https%3A%2F%2Fother.invalid',
    { maxRedirects: 0 },
  );
  expect(invalidRedirect.status()).toBe(422);
  const started = await context.request.get('/api/admin/auth/login', { maxRedirects: 0 });
  expect(started.status()).toBe(303);
  const sealed = (await context.cookies()).find(({ name }) => name === flowCookie);
  if (!sealed) throw new Error('Expected an OIDC flow cookie.');
  const authorization = await context.request.get(started.headers().location, { maxRedirects: 0 });
  expect(authorization.status()).toBe(303);
  const callback = new URL(authorization.headers().location);
  const wrong = new URL(callback);
  wrong.searchParams.set('state', 'wrong-fixture-state');
  const rejected = await context.request.get(wrong.href, { maxRedirects: 0 });
  expect(rejected.status()).toBe(401);
  expect((await context.cookies()).some(({ name }) => name === adminCookie)).toBe(false);

  const completed = await context.request.get(callback.href, { maxRedirects: 0 });
  expect(completed.status()).toBe(303);
  expect(completed.headers().location).toBe(baseURL + '/admin');
  await context.addCookies([{ name: flowCookie, value: sealed.value, url: baseURL }]);
  const replay = await context.request.get(callback.href, { maxRedirects: 0 });
  expect(replay.status()).toBe(401);
  expect(replay.headers()['cache-control']).toBe('private, no-store');
});

test('guest and legacy credentials cannot enter the admin page', async ({ context, baseURL }) => {
  if (!baseURL) throw new Error('Expected the app origin.');
  await context.addCookies([
    { name: 'jibplan_guest_dev', value: 'g'.repeat(43), url: baseURL },
    { name: 'session', value: 'f'.repeat(64), url: baseURL },
  ]);
  const response = await context.request.get('/admin', { maxRedirects: 0 });
  expect(response.headers().location).toMatch(/\/api\/admin\/auth\/login$/);
  expect((await context.cookies()).some(({ name }) => name === adminCookie)).toBe(false);
});

test('removing the data-admin role denies an existing admin session', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: t('admin.page.title') })).toBeVisible();
  await pool.query('UPDATE admin_users SET role = NULL WHERE id = $1', [actorId]);
  try {
    const response = await page.request.get('/admin', { maxRedirects: 0 });
    expect(response.status()).toBe(404);
  } finally {
    await pool.query("UPDATE admin_users SET role = 'DATA_ADMIN' WHERE id = $1", [actorId]);
  }
});
