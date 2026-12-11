import { afterAll, beforeAll, expect, it } from 'vitest';
import { startFakeOidcIssuer } from '../fixtures/fake-oidc.mjs';
import { finishAdminOidc, startAdminOidc } from '@/services/admin/oidc';
import type { AdminOidcEnv } from '@/runtime/env';

const appOrigin = 'http://127.0.0.1:3196';
const client = {
  clientId: 'fixture-admin-client',
  clientSecret: 'fake-client-password',
  requiredAcr: 'urn:fixture:mfa',
};
let fake: Awaited<ReturnType<typeof startFakeOidcIssuer>>;
let config: AdminOidcEnv;

beforeAll(async () => {
  fake = await startFakeOidcIssuer({ appOrigin, ...client });
  config = {
    ...client,
    issuer: fake.issuer,
    stateSecret: 'r'.repeat(43),
    callback: appOrigin + '/api/admin/auth/callback',
    allowHttp: true,
  };
});

afterAll(async () => {
  await fake?.stop();
});

async function authorize(variant?: string) {
  const { url, flow } = await startAdminOidc(config);
  if (variant) url.searchParams.set('fixture_variant', variant);
  const response = await fetch(url, { redirect: 'manual' });
  expect(response.status).toBe(303);
  return { flow, callback: new URL(response.headers.get('Location')!) };
}

it('exchanges one PKCE code for a verified issuer and subject, then denies replay', async () => {
  const { flow, callback } = await authorize();
  expect(await finishAdminOidc(config, flow, callback.search)).toEqual({
    issuer: fake.issuer,
    subject: 'fixture-admin',
  });
  await expect(finishAdminOidc(config, flow, callback.search)).rejects.toMatchObject({
    code: 'SESSION_REQUIRED',
  });
});

it.each(['state', 'nonce', 'issuer', 'audience', 'signature'])(
  'rejects invalid %s',
  async (variant) => {
    const { flow, callback } = await authorize(variant);
    await expect(finishAdminOidc(config, flow, callback.search)).rejects.toMatchObject({
      code: 'SESSION_REQUIRED',
    });
  },
);

it('requires the approved MFA ACR on the signed ID token', async () => {
  const { flow, callback } = await authorize('mfa');
  await expect(finishAdminOidc(config, flow, callback.search)).rejects.toMatchObject({
    code: 'FORBIDDEN',
  });
});

it('denies a code without its original PKCE verifier', async () => {
  const { flow, callback } = await authorize();
  await expect(
    finishAdminOidc(config, { ...flow, verifier: 'v'.repeat(43) }, callback.search),
  ).rejects.toMatchObject({
    code: 'SESSION_REQUIRED',
  });
});
