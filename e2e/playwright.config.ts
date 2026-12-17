import 'dotenv/config';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { locale } from '../src/lib/locale';
import { fixtureOidcEnv, fixtureOidcIssuer } from './fixtures/oidc';

function localPort(value: string) {
  if (!/^\d{1,5}$/.test(value) || Number(value) < 1 || Number(value) > 65_535) {
    throw new Error('Playwright server ports must be integers from 1 to 65535.');
  }
  return value;
}

const productPort = localPort(process.env.PORT ?? '3192');
const legacyPort = localPort(process.env.JEEB_E2E_LEGACY_PORT ?? '3194');
const productOrigin = new URL(process.env.BASE_URL ?? `http://localhost:${productPort}`);
if (
  productOrigin.protocol !== 'http:' ||
  !['localhost', '127.0.0.1'].includes(productOrigin.hostname) ||
  productOrigin.username ||
  productOrigin.password ||
  productOrigin.pathname !== '/' ||
  productOrigin.search ||
  productOrigin.hash
) {
  throw new Error('Playwright requires a loopback HTTP product origin.');
}
const productBaseURL = productOrigin.origin;
const legacyBaseURL = `http://localhost:${legacyPort}`;
const projectRoot = path.resolve(__dirname, '..');
const legacyDatabaseUrl = process.env.LEGACY_DATABASE_URL ?? '';
const reuseExistingServer = !process.env.CI;
const desktop = devices['Desktop Chrome'];

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'html',
  use: {
    trace: 'on-first-retry',
    locale: locale.tag,
    timezoneId: locale.timeZone,
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
  },
  projects: [
    {
      name: 'guest',
      testMatch:
        /(?:guest-ownership|health|http-boundary|pilot-api|pilot-account|pilot)\.spec\.ts$/,
      use: { ...desktop, baseURL: productBaseURL },
    },
    {
      name: 'request-limits',
      testMatch: /request-limits\.spec\.ts$/,
      use: { ...desktop, baseURL: productBaseURL },
      dependencies: ['guest'],
    },
    {
      name: 'admin',
      testMatch: /product-(?:admin|legacy-boundary)\.spec\.ts$/,
      use: { ...desktop, baseURL: productBaseURL },
    },
    {
      name: 'local-setup',
      testMatch: /auth\.setup\.ts$/,
      use: { ...desktop, baseURL: legacyBaseURL },
    },
    {
      name: 'local-auth',
      testMatch: /(?:^|[\\/])auth\.spec\.ts$/,
      use: { ...desktop, baseURL: legacyBaseURL },
    },
    {
      name: 'local',
      testMatch: /(?:admin-users|locale)\.spec\.ts$/,
      use: { ...desktop, baseURL: legacyBaseURL, storageState: 'e2e/.auth/user.json' },
      dependencies: ['local-setup'],
    },
  ],
  webServer: [
    {
      cwd: projectRoot,
      command: 'node tests/fixtures/fake-oidc.mjs',
      url: `${fixtureOidcIssuer}/.well-known/openid-configuration`,
      env: {
        ADMIN_OIDC_ISSUER: fixtureOidcIssuer,
        ADMIN_OIDC_CLIENT_ID: fixtureOidcEnv.ADMIN_OIDC_CLIENT_ID,
        ADMIN_OIDC_CLIENT_SECRET: fixtureOidcEnv.ADMIN_OIDC_CLIENT_SECRET,
        ADMIN_OIDC_REQUIRED_ACR: fixtureOidcEnv.ADMIN_OIDC_REQUIRED_ACR,
        APP_ORIGIN: productBaseURL,
      },
      reuseExistingServer,
    },
    {
      cwd: projectRoot,
      command: `npm run dev -- --hostname 127.0.0.1 --port ${productPort}`,
      url: `${productBaseURL}/api/health/live`,
      env: { ...fixtureOidcEnv, APP_ENV: 'test', APP_ORIGIN: productBaseURL },
      reuseExistingServer,
      timeout: 120_000,
    },
    {
      cwd: projectRoot,
      command: `npm run ${process.env.CI ? 'legacy:start' : 'legacy:dev'} -- --port ${legacyPort}`,
      url: `${legacyBaseURL}/login`,
      env: { DATABASE_URL: legacyDatabaseUrl, APP_ENV: 'test', SKIP_AUTH: 'false' },
      reuseExistingServer,
      timeout: 120_000,
    },
  ],
});
