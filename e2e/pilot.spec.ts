import { expect, test } from '@playwright/test';
import { format as formatJalali } from 'date-fns-jalali';
import { t } from '../src/lib/t';

for (const width of [320, 1280]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`planner fits ${width}px in ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/planner');
      await expect(page.getByRole('heading', { name: t('nav.planner') })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      await expect(page.getByLabel(t('pilot.budget'))).toBeVisible();
      const submit = page.getByRole('button', { name: t('pilot.preview') });
      await submit.scrollIntoViewIfNeeded();
      await expect(submit).toBeInViewport();
      await expect
        .poll(() =>
          submit.evaluate((button) => {
            const { x, y, width, height } = button.getBoundingClientRect();
            return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
          }),
        )
        .toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    });
  }
}

test('discovery offers an honest empty state', async ({ page }) => {
  await page.route('**/api/pilot/places', (route) => route.fulfill({ json: { places: [] } }));
  await page.goto('/');
  await expect(page.getByText(t('pilot.catalogEmpty'))).toBeVisible();
  expect(await page.getByRole('article').count()).toBe(0);
});

test('browse, plan and reload a saved visit in the same browser', async ({ page }) => {
  const date = process.env.PILOT_FIXTURE_DATE;
  if (!date && process.env.CI) throw new Error('The CI pilot fixture date is missing.');
  test.skip(!date, 'Enable the explicit pilot fixture for this test.');
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'مکان آزمایشی تهران' })).toBeVisible();
  await page.getByRole('link', { name: t('pilot.planHere') }).click();
  await page
    .getByLabel(t('pilot.date'))
    .fill(formatJalali(new Date(date + 'T12:00:00Z'), 'yyyy/MM/dd'));
  await page.getByLabel(t('pilot.start')).fill('۱۶:۱۵');
  await page.getByLabel(t('pilot.end')).fill('۱۷:۳۰');
  await page.getByLabel(t('pilot.adultCount')).fill('۲');
  await page.getByLabel(t('pilot.budget')).fill('۳۰٬۰۰۰');
  await page.getByRole('button', { name: t('pilot.preview') }).click();
  await expect(page.getByText('۳۰٬۰۰۰ تومان', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: t('pilot.save'), exact: true }).click();
  await expect(page.getByText(t('pilot.saved'), { exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: t('nav.primary') })
    .getByRole('link', { name: t('nav.saved') })
    .click();
  await expect(page).toHaveURL('/saved');
  await expect(page.getByRole('heading', { name: 'مکان آزمایشی تهران' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'مکان آزمایشی تهران' })).toBeVisible();
  await page.getByRole('button', { name: t('pilot.remove') }).click();
  await expect(page.getByText(t('pilot.savedEmpty'))).toBeVisible();
});
