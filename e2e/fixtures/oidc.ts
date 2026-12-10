import { randomBytes } from 'node:crypto';

const fixtureOidcPort = process.env.JEEB_E2E_OIDC_PORT ?? '3193';

export const fixtureOidcIssuer = new URL(`http://127.0.0.1:${fixtureOidcPort}`).origin;

export const fixtureOidcEnv = {
  ADMIN_OIDC_ISSUER: fixtureOidcIssuer,
  ADMIN_OIDC_CLIENT_ID: 'jeeb-plan-browser-fixture',
  ADMIN_OIDC_CLIENT_SECRET: randomBytes(32).toString('base64url'),
  ADMIN_SESSION_SECRET: randomBytes(32).toString('base64url'),
  ADMIN_OIDC_REQUIRED_ACR: 'fixture-mfa',
};
