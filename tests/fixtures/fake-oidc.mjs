import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export async function startFakeOidcIssuer({
  appOrigin,
  clientId,
  clientSecret,
  requiredAcr,
  port = 0,
}) {
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const alternate = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const kid = 'fixture-rsa';
  const jwk = { ...keys.publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' };
  const expectedCallback = new URL('/api/admin/auth/callback', appOrigin).href;
  const codes = new Map();
  let issuer;

  const server = createServer(async (request, response) => {
    const json = (body, status = 200) =>
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    const url = new URL(request.url ?? '/', issuer);
    if (url.pathname === '/.well-known/openid-configuration') {
      return json({
        issuer,
        authorization_endpoint: issuer + '/authorize',
        token_endpoint: issuer + '/token',
        jwks_uri: issuer + '/jwks',
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        token_endpoint_auth_methods_supported: ['client_secret_basic'],
        code_challenge_methods_supported: ['S256'],
      });
    }
    if (url.pathname === '/jwks') return json({ keys: [jwk] });
    if (url.pathname === '/authorize' && request.method === 'GET') {
      const flow = Object.fromEntries(url.searchParams);
      if (
        flow.client_id !== clientId ||
        flow.redirect_uri !== expectedCallback ||
        flow.scope !== 'openid' ||
        flow.response_type !== 'code' ||
        flow.code_challenge_method !== 'S256' ||
        !flow.code_challenge ||
        !flow.state ||
        !flow.nonce ||
        flow.acr_values !== requiredAcr
      ) {
        return json({ error: 'invalid_request' }, 400);
      }
      const code = randomUUID();
      codes.set(code, { ...flow, expiresAt: Date.now() + 60_000 });
      const callback = new URL(expectedCallback);
      callback.searchParams.set('code', code);
      callback.searchParams.set(
        'state',
        flow.fixture_variant === 'state' ? 'wrong-fixture-state' : flow.state,
      );
      return response.writeHead(303, { Location: callback.href }).end();
    }
    if (url.pathname === '/token' && request.method === 'POST') {
      const basic = /^Basic (.+)$/i.exec(request.headers.authorization ?? '')?.[1];
      try {
        const [id, secret] = Buffer.from(basic ?? '', 'base64')
          .toString('utf8')
          .split(':');
        const decode = (value) => decodeURIComponent((value ?? '').replaceAll('+', ' '));
        if (decode(id) !== clientId || decode(secret) !== clientSecret)
          throw new Error('bad credentials');
      } catch {
        return json({ error: 'invalid_client' }, 401);
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const input = new URLSearchParams(Buffer.concat(chunks).toString());
      const code = input.get('code');
      const flow = codes.get(code);
      codes.delete(code);
      const challenge = createHash('sha256')
        .update(input.get('code_verifier') ?? '')
        .digest('base64url');
      if (
        !flow ||
        flow.expiresAt < Date.now() ||
        input.get('grant_type') !== 'authorization_code' ||
        input.get('redirect_uri') !== expectedCallback ||
        challenge !== flow.code_challenge
      )
        return json({ error: 'invalid_grant' }, 400);

      const variant = flow.fixture_variant;
      const timestamp = Math.floor(Date.now() / 1000);
      const claims = {
        iss: variant === 'issuer' ? issuer + '/other' : issuer,
        sub: variant === 'unknown-subject' ? 'unlisted-fixture' : 'fixture-admin',
        aud: variant === 'audience' ? 'another-client' : clientId,
        nonce: variant === 'nonce' ? 'wrong-fixture-nonce' : flow.nonce,
        acr: variant === 'mfa' ? 'fixture-no-mfa' : requiredAcr,
        iat: timestamp,
        exp: timestamp + 60,
      };
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      const payload = encode({ alg: 'RS256', kid }) + '.' + encode(claims);
      const signature = sign(
        'RSA-SHA256',
        Buffer.from(payload),
        variant === 'signature' ? alternate : keys.privateKey,
      );
      return json({
        token_type: 'Bearer',
        access_token: randomUUID(),
        id_token: payload + '.' + signature.toString('base64url'),
      });
    }
    return json({ error: 'not_found' }, 404);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  issuer = 'http://127.0.0.1:' + server.address().port;
  return { issuer, stop: () => new Promise((resolve) => server.close(resolve)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const issuer = new URL(process.env.ADMIN_OIDC_ISSUER ?? 'http://127.0.0.1:3193');
  const appOrigin = process.env.APP_ORIGIN;
  const clientId = process.env.ADMIN_OIDC_CLIENT_ID;
  const clientSecret = process.env.ADMIN_OIDC_CLIENT_SECRET;
  const requiredAcr = process.env.ADMIN_OIDC_REQUIRED_ACR;
  if (
    issuer.protocol !== 'http:' ||
    issuer.hostname !== '127.0.0.1' ||
    !appOrigin ||
    !clientId ||
    !clientSecret ||
    !requiredAcr
  ) {
    throw new Error('Fake OIDC issuer requires its loopback app and client fixture configuration.');
  }
  await startFakeOidcIssuer({
    appOrigin,
    clientId,
    clientSecret,
    requiredAcr,
    port: Number(issuer.port),
  });
}
