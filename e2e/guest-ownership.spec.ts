import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import ts from 'typescript';

test.use({ storageState: { cookies: [], origins: [] } });
const guestCookie = 'jibplan_guest_dev';

test('starts a guest only on request and restores it in a reopened browser', async ({
  browser,
  page,
  context,
  baseURL,
}) => {
  await page.goto('/');
  expect((await context.cookies()).some(({ name }) => name === guestCookie)).toBe(false);

  const created = await context.request.post('/api/session', { headers: { Origin: baseURL! } });
  expect(created.status()).toBe(204);
  expect(created.headers()['cache-control']).toBe('private, no-store');
  const storageState = await context.storageState();
  const cookie = storageState.cookies.find(({ name }) => name === guestCookie);
  if (!cookie) throw new Error('Guest cookie was not set.');
  expect({
    path: cookie.path,
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
  }).toEqual({
    path: '/',
    httpOnly: true,
    secure: false,
    sameSite: 'Lax',
  });

  const reopened = await browser.newContext({ baseURL, storageState });
  try {
    const restored = await reopened.request.post('/api/session', { headers: { Origin: baseURL! } });
    expect(restored.status()).toBe(204);
    expect(restored.headers()['set-cookie']).toBeUndefined();
    const current = (await reopened.cookies()).find(({ name }) => name === guestCookie);
    expect(current?.value === cookie.value).toBe(true);
  } finally {
    await reopened.close();
  }
});

test('rejects cross-origin mutation before clearing a bad guest cookie', async ({
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: guestCookie, value: 'bad-fixture', url: baseURL! }]);
  const denied = await context.request.post('/api/session', {
    headers: { Origin: 'https://other.invalid' },
  });
  expect(denied.status()).toBe(403);
  expect(denied.headers()['set-cookie']).toBeUndefined();

  const invalid = await context.request.post('/api/session', { headers: { Origin: baseURL! } });
  expect(invalid.status()).toBe(401);
  expect(invalid.headers()['cache-control']).toBe('private, no-store');
  expect(await invalid.json()).toMatchObject({ code: 'SESSION_REQUIRED' });
  expect((await context.cookies()).some(({ name }) => name === guestCookie)).toBe(false);
  const fresh = await context.request.post('/api/session', { headers: { Origin: baseURL! } });
  expect(fresh.status()).toBe(204);
});

test('concurrent actions in a tab share one real bootstrap POST', async ({ page }) => {
  const source = readFileSync('src/lib/guest-bootstrap.ts', 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  await page.route('**/__t006_guest_bootstrap.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: outputText }),
  );
  let submissions = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/session' && request.method() === 'POST')
      submissions++;
  });
  await page.goto('/');
  await page.evaluate(async () => {
    const path = '/__t006_guest_bootstrap.js';
    const { ensureGuestSession } = await import(path);
    await Promise.all([ensureGuestSession(), ensureGuestSession(), ensureGuestSession()]);
  });
  expect(submissions).toBe(1);
});

test('unverified forwarding cannot reset bootstrap quota or block valid guest return', async ({
  context,
  playwright,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Playwright baseURL is required.');
  const existing = await context.request.post('/api/session', { headers: { Origin: baseURL } });
  expect(existing.status()).toBe(204);

  async function attempt(address: string) {
    const anonymous = await playwright.request.newContext({ baseURL });
    try {
      const response = await anonymous.post('/api/session', {
        headers: {
          Origin: baseURL!,
          'X-Forwarded-For': address,
          'X-Jibplan-Client-IP': address,
          'X-Jibplan-Ingress-Token': 'untrusted-client-input',
        },
      });
      const status = response.status();
      const headers = response.headers();
      return {
        status,
        retryAfter: Number(headers['retry-after']),
        privateCache: headers['cache-control'],
        issuedCookie: Boolean(headers['set-cookie']),
        body: status === 429 ? await response.json() : null,
      };
    } finally {
      await anonymous.dispose();
    }
  }

  let blocked = await attempt('203.0.113.1');
  for (let index = 2; index <= 14 && blocked.status !== 429; index++) {
    expect(blocked.status).toBe(204);
    blocked = await attempt(`203.0.113.${index}`);
  }
  expect(blocked).toMatchObject({
    status: 429,
    privateCache: 'private, no-store',
    issuedCookie: false,
    body: { code: 'RATE_LIMITED' },
  });
  expect(blocked.retryAfter).toBeGreaterThanOrEqual(1);
  expect(blocked.retryAfter).toBeLessThanOrEqual(600);
  expect((await attempt('198.51.100.1')).status).toBe(429);

  const returning = await context.request.post('/api/session', { headers: { Origin: baseURL } });
  expect(returning.status()).toBe(204);
  expect(returning.headers()['set-cookie']).toBeUndefined();
});
