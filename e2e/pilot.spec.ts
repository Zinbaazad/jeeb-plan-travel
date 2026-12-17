import { expect, test, type Page } from '@playwright/test';
import { format as formatJalali } from 'date-fns-jalali';
import { toLocaleDigits } from '../src/lib/persian';
import { t } from '../src/lib/t';

async function pickDate(page: Page, date: string) {
  const trigger = page.getByLabel(t('pilot.date'));
  const day = toLocaleDigits(formatJalali(new Date(date + 'T12:00:00Z'), 'yyyy-MM-dd'));
  await trigger.click();
  const calendar = page.getByRole('dialog');
  await expect(calendar.getByRole('grid')).toBeVisible();
  const cell = calendar.locator(`[role="gridcell"][data-day="${day}"]:not([data-outside])`);
  if (!(await cell.count())) await calendar.locator('button.rdp-button_next').click();
  await cell.getByRole('button').click();
  await expect(calendar).toBeHidden();
  await expect(trigger).toBeFocused();
}

for (const width of [320, 1280]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`planner fits ${width}px in ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/planner');
      await expect(page.getByRole('heading', { name: t('nav.planner') })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      await expect(page.getByLabel(t('pilot.budget'))).toBeVisible();
      const date = page.getByLabel(t('pilot.date'));
      await date.focus();
      await page.keyboard.press('Enter');
      const calendar = page.getByRole('dialog');
      await expect(calendar.getByRole('grid')).toBeVisible();
      const box = await calendar.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await page.keyboard.press('Escape');
      await expect(date).toBeFocused();
      await expect(page.getByRole('radio', { name: t('pilot.periodAny') })).toBeChecked();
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
  await pickDate(page, date!);
  await page.getByText(t('pilot.periodAfternoon'), { exact: true }).click();
  await expect(page.getByRole('radio', { name: t('pilot.periodAfternoon') })).toBeChecked();
  await page.getByLabel(t('pilot.adultCount')).fill('۲');
  await page.getByLabel(t('pilot.budget')).fill('۳۰٬۰۰۰');
  await page.getByRole('button', { name: t('pilot.preview') }).click();
  await expect(page).toHaveURL('/planner/result');
  await expect(page.getByRole('heading', { level: 1, name: t('pilot.resultTitle') })).toBeVisible();
  await expect(page.getByText('۳۰٬۰۰۰ تومان', { exact: true })).toBeVisible();
  await page.reload();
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

test('no match opens the result page and editing restores the request', async ({ page }) => {
  const date = process.env.PILOT_FIXTURE_DATE;
  if (!date && process.env.CI) throw new Error('The CI pilot fixture date is missing.');
  test.skip(!date, 'Enable the explicit pilot fixture for this test.');
  await page.goto('/planner');
  await pickDate(page, date!);
  await expect(page.getByRole('radio', { name: t('pilot.periodAny') })).toBeChecked();
  await page.getByLabel(t('pilot.budget')).fill('۰');
  await page.getByRole('button', { name: t('pilot.preview') }).click();
  await expect(page).toHaveURL('/planner/result');
  await expect(page.getByText(t('pilot.noFit'))).toBeVisible();
  await page.getByRole('link', { name: t('pilot.editRequest') }).click();
  await expect(page).toHaveURL('/planner?edit=1');
  await expect(page.getByLabel(t('pilot.date'))).not.toContainText(t('pilot.pickDate'));
  await expect(page.getByLabel(t('pilot.budget'))).toHaveValue('0');
  await expect(page.getByRole('radio', { name: t('pilot.periodAny') })).toBeChecked();
  await page.getByLabel(t('pilot.budget')).fill('۱۵٬۰۰۰');
  await page.getByRole('button', { name: t('pilot.preview') }).click();
  await expect(page).toHaveURL('/planner/result');
  await expect(page.getByText('۱۵٬۰۰۰ تومان', { exact: true })).toBeVisible();
});
