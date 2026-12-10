import * as oidc from 'openid-client';
import { ServiceError } from '@/lib/errors';
import { t } from '@/lib/t';
import type { AdminOidcEnv } from '@/runtime/env';

export type AdminOidcFlow = { state: string; nonce: string; verifier: string; expiresAt: number };

function failedSignIn() {
  return new ServiceError(t('http.sessionRequired'), 'SESSION_REQUIRED');
}

async function discover(config: AdminOidcEnv) {
  const issuer = new URL(config.issuer);
  const isIssuerUrl = (value: string) => {
    const url = new URL(value);
    return url.origin === issuer.origin && !url.username && !url.password && !url.hash;
  };

  try {
    const client = await oidc.discovery(
      issuer,
      config.clientId,
      config.clientSecret,
      oidc.ClientSecretBasic(),
      {
        timeout: 5,
        execute: [
          ...(config.allowHttp ? [oidc.allowInsecureRequests] : []),
          oidc.enableNonRepudiationChecks,
        ],
        [oidc.customFetch]: (resource, options) => {
          if (!isIssuerUrl(resource)) throw new Error('Unapproved issuer endpoint.');
          const body =
            options.body instanceof Uint8Array ? new Uint8Array(options.body) : options.body;
          return fetch(resource, { ...options, body, redirect: 'error', cache: 'no-store' });
        },
      },
    );
    const metadata = client.serverMetadata();
    if (
      metadata.issuer !== config.issuer ||
      !metadata.code_challenge_methods_supported?.includes('S256') ||
      ![metadata.authorization_endpoint, metadata.token_endpoint, metadata.jwks_uri].every(
        (endpoint) => endpoint && isIssuerUrl(endpoint),
      )
    )
      throw new Error('Unexpected issuer metadata.');

    return client;
  } catch {
    throw new ServiceError(t('http.unavailable'), 'UNAVAILABLE');
  }
}

export async function startAdminOidc(config: AdminOidcEnv) {
  const client = await discover(config);
  const flow = {
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    verifier: oidc.randomPKCECodeVerifier(),
    expiresAt: Date.now() + 5 * 60 * 1000,
  };
  const url = oidc.buildAuthorizationUrl(client, {
    redirect_uri: config.callback,
    response_type: 'code',
    scope: 'openid',
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(flow.verifier),
    code_challenge_method: 'S256',
    acr_values: config.requiredAcr,
  });

  return { url, flow };
}

export async function finishAdminOidc(config: AdminOidcEnv, flow: AdminOidcFlow, search: string) {
  const callback = new URL(config.callback);
  callback.search = search;
  const states = callback.searchParams.getAll('state');
  const codes = callback.searchParams.getAll('code');
  if (
    flow.expiresAt <= Date.now() ||
    states.length !== 1 ||
    states[0] !== flow.state ||
    codes.length !== 1 ||
    !codes[0]
  ) {
    throw failedSignIn();
  }
  const client = await discover(config);
  const claims = await oidc
    .authorizationCodeGrant(client, callback, {
      pkceCodeVerifier: flow.verifier,
      expectedNonce: flow.nonce,
      expectedState: flow.state,
    })
    .then(
      (tokens) => tokens.claims(),
      () => {
        throw failedSignIn();
      },
    );

  if (
    claims?.iss !== config.issuer ||
    typeof claims.sub !== 'string' ||
    !claims.sub ||
    claims.sub.length > 255
  ) {
    throw failedSignIn();
  }
  if (claims.acr !== config.requiredAcr) throw new ServiceError(t('http.forbidden'), 'FORBIDDEN');

  return { issuer: claims.iss, subject: claims.sub };
}
