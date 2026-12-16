import { expect, test } from '@playwright/test';
import { APP_NAME } from '../src/lib/app-config';
import { locale } from '../src/lib/locale';
import { t } from '../src/lib/t';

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
      await expect(page).toHaveTitle(APP_NAME);
      await expect(page.getByRole('link', { name: APP_NAME })).toBeVisible();
      const heading = page.getByRole('heading', { level: 1, name: t('nav.discover') });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveCSS('font-size', '24px');
      await expect(heading).toHaveCSS('font-weight', '700');
      await expect(page.locator('html')).toHaveAttribute('lang', 'fa-IR');
      await expect(page.locator('body')).toHaveCSS('font-size', '16px');
      await expect(page.locator('body')).toHaveCSS('line-height', '25.6px');
      await expect(page.locator('body')).toHaveCSS(
        'background-color',
        colorScheme === 'light' ? 'rgb(248, 250, 252)' : 'rgb(15, 23, 42)',
      );

      const navigation = page.getByRole('navigation', { name: t('nav.primary') });
      await expect(navigation).toHaveCSS('position', width === 320 ? 'fixed' : 'static');
      const destinations = [
        [t('nav.discover'), '/'],
        [t('nav.planner'), '/planner'],
        [t('nav.saved'), '/saved'],
      ] as const;
      await expect(navigation.getByRole('link')).toHaveCount(destinations.length);
      for (const [label, href] of destinations) {
        const link = navigation.getByRole('link', { name: label, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', href);
        const box = await link.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
      }
      const active = navigation.locator('[aria-current="page"]');
      await expect(active).toHaveText(t('nav.discover'));
      await expect(active).toHaveCSS('font-weight', '700');
      await expect(active).toHaveCSS(
        'color',
        colorScheme === 'light' ? 'rgb(15, 118, 110)' : 'rgb(94, 234, 212)',
      );
      await expect(page.locator('html')).toHaveAttribute('dir', locale.dir);
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
      expect(await page.evaluate(() => Reflect.get(window, 'testLocationRequests'))).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    });
  }
}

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

test('keyboard skip and navigation have visible focus with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await page.goto('/');
  const skip = page.getByRole('link', { name: t('shell.skipToContent') });
  const nav = page.getByRole('navigation', { name: t('nav.primary') });
  const first = nav.getByRole('link', { name: t('nav.discover'), exact: true });

  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await skip.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: APP_NAME })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await expect(first).toHaveCSS('outline-offset', '4px');

  const toggle = page.getByRole('button', { name: t('theme.switchToDark') });
  const transition = await toggle.evaluate((button) => getComputedStyle(button).transitionDuration);
  expect(Number.parseFloat(transition)).toBeLessThan(0.001);
});

test('the mobile bottom bar clears the final control and a simulated safe-area inset', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/planner');
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--site-safe-area-bottom', '24px');
  });
  const last = page.getByRole('button', { name: t('pilot.preview') });
  const navigation = page.getByRole('navigation', { name: t('nav.primary') });
  await last.focus();
  await page.keyboard.press('End');
  await expect(navigation).toHaveCSS('padding-bottom', '24px');
  await expect
    .poll(async () => {
      const control = await last.boundingBox();
      const bar = await navigation.boundingBox();
      return !!control && !!bar && control.y + control.height <= bar.y;
    })
    .toBe(true);
  expect(
    await last.evaluate((control) => {
      const box = control.getBoundingClientRect();
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === control;
    }),
  ).toBe(true);
});
