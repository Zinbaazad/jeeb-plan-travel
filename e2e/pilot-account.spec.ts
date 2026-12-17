import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { t } from '../src/lib/t';

const fixturePlace = 'مکان آزمایشی تهران';

test('pilot accounts preserve saved visits across browser sessions', async ({
  page,
  browser,
  baseURL,
}) => {
  const date = process.env.PILOT_FIXTURE_DATE;
  if (!date && process.env.CI) throw new Error('The CI pilot fixture date is missing.');
  test.skip(!date, 'Enable the explicit pilot fixture for this test.');

  const username = 'pilot-' + randomUUID().slice(0, 12);
  const password = 'Test-only-' + randomUUID();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: 'dark' });

  const headers = { Origin: baseURL! };
  expect((await page.request.post('/api/session', { headers })).status()).toBe(204);
  const input = {
    date,
    start_time: '16:15',
    end_time: '17:30',
    adult_count: 2,
    budget_toman: '30000',
    place_id: 'fixture-park',
  };
  const preview = await page.request.post('/api/pilot/plan', { headers, data: input });
  expect(preview.ok()).toBe(true);
  const { token } = await preview.json();
  expect(typeof token).toBe('string');
  const save = await page.request.post('/api/pilot/saved', { headers, data: { input, token } });
  expect(save.ok()).toBe(true);

  await page.goto('/');
  const header = page.getByRole('banner');
  const login = header.getByRole('link', { name: t('account.login'), exact: true });
  const account = header.getByRole('link', { name: t('account.title'), exact: true });
  await login.focus();
  await expect(login).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('heading', { level: 1, name: t('account.title') })).toBeVisible();

  await page.getByRole('button', { name: t('account.switchToRegister') }).click();
  await page.getByLabel(t('account.username')).fill(username.toUpperCase());
  await page.getByLabel(t('account.password')).fill(password);
  const register = page.getByRole('button', { name: t('account.register') });
  await register.scrollIntoViewIfNeeded();
  await expect(register).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await register.click();
  await expect(page.getByRole('status')).toContainText(username);
  await expect(account).toBeVisible();

  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: fixturePlace })).toBeVisible();
  await account.click();
  await expect(page).toHaveURL('/account');
  await page.getByRole('button', { name: t('account.logout') }).click();
  await expect(login).toBeVisible();
  await page.goto('/saved');
  await expect(page.getByText(t('pilot.savedEmpty'))).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);

  const fresh = await browser.newContext({ baseURL, colorScheme: 'light' });
  try {
    const other = await fresh.newPage();
    await other.goto('/account');
    await other.getByLabel(t('account.username')).fill(username);
    await other.getByLabel(t('account.password')).fill(password + '-incorrect');
    await other.getByRole('button', { name: t('account.login'), exact: true }).click();
    await expect(other.getByRole('main').getByRole('alert')).toHaveText(
      t('http.invalidCredentials'),
    );
    await other.getByLabel(t('account.password')).fill(password);
    await other.getByLabel(t('account.password')).press('Enter');
    await expect(other.getByRole('status')).toContainText(username);
    await other.reload();
    await expect(other.getByRole('status')).toContainText(username);
    await other.goto('/saved');
    await expect(other.getByRole('heading', { name: fixturePlace })).toBeVisible();
    await page.reload();
    await expect(login).toBeVisible();
    await expect(page.getByText(t('pilot.savedEmpty'))).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(0);
  } finally {
    await fresh.close();
  }
});
