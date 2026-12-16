import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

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
