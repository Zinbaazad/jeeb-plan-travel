import { expect, test } from '@playwright/test';
import { APP_NAME } from '../src/lib/app-config';
import { locale } from '../src/lib/locale';

test.use({ storageState: { cookies: [], origins: [] } });

for (const width of [320, 1280]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`home is public at ${width}px in ${colorScheme} mode`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await page.addInitScript(() => {
        let locationRequests = 0;
        const requestLocation = () => {
          locationRequests += 1;
        };
        Object.defineProperty(navigator, 'geolocation', {
          value: { getCurrentPosition: requestLocation, watchPosition: requestLocation },
        });
        Object.defineProperty(window, 'testLocationRequests', { get: () => locationRequests });
      });

      const response = await page.goto('/');

      expect(response?.status()).toBe(200);
      expect(response?.headers()['set-cookie']).toBeUndefined();
      expect(response?.headers()['permissions-policy']).toContain('geolocation=(self)');
      await expect(page.getByRole('heading', { level: 1, name: APP_NAME })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('dir', locale.dir);
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      expect(await page.evaluate(() => Reflect.get(window, 'testLocationRequests'))).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    });
  }
}

test('only the legacy Users entry redirects to the password login', async ({ request }) => {
  const users = await request.get('/admin/users', { maxRedirects: 0 });
  expect(users.status()).toBe(307);
  expect(users.headers().location).toMatch(/\/login$/);
  expect(users.headers()['cache-control']).toContain('no-store');

  for (const path of ['/admin', '/explore', '/items/example', '/planner', '/for-you']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers().location ?? '').not.toMatch(/\/login$/);
  }
});

test('the public health probe preserves no-store and generates correlation IDs', async ({
  request,
}) => {
  const response = await request.get('/api/health', {
    headers: { 'X-Request-Id': 'client-supplied' },
    maxRedirects: 0,
  });

  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(response.headers()['x-request-id']).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  expect(await response.json()).toMatchObject({ status: 'healthy', checks: { database: 'ok' } });
});
