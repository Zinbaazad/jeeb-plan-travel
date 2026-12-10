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
