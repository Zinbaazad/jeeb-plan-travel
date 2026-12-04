import type { Page } from '@playwright/test';
import { t } from '../../src/lib/t';

export const ADMIN = {
  username: process.env.TEST_USERNAME ?? process.env.SEED_ADMIN_USERNAME ?? 'admin',
  password: process.env.TEST_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? '',
};

/** Fill the login form and wait for the admin area. */
export async function login(page: Page, username = ADMIN.username, password = ADMIN.password) {
  await page.goto('/login');
  await page.getByLabel(t('auth.login.username')).fill(username);
  await page.getByLabel(t('auth.login.password'), { exact: true }).fill(password);
  await page.getByRole('button', { name: t('auth.login.submit') }).click();
  await page.waitForURL('/admin/users');
}

/** Log out through the header user menu. */
export async function logout(page: Page) {
  await page.getByTestId('user-menu').click();
  await page.getByRole('menuitem', { name: t('auth.logout') }).click();
  await page.waitForURL('/login');
}
