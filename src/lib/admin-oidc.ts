import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { adminCookiePolicy, establishAdminSession } from '@/lib/admin-session';
import { getWebEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';
import { enforceNetworkRateLimit } from '@/lib/network-identity';
import { finishAdminOidc, startAdminOidc, type AdminOidcFlow } from '@/services/admin/oidc';

const stateSchema = z.object({
  state: z.string().min(16).max(128),
  nonce: z.string().min(16).max(128),
  verifier: z.string().min(43).max(128),
  expiresAt: z.number().int(),
});

const stateKey = (secret: string) => createHash('sha256').update(secret).digest();

function seal(flow: AdminOidcFlow, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', stateKey(secret), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(flow)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
}

function open(value: string | undefined, secret: string) {
  if (!value || value.length > 2048) return null;
  try {
    const bytes = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', stateKey(secret), bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const data = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
    return stateSchema.parse(JSON.parse(data.toString('utf8')));
  } catch {
    return null;
  }
}

function flowCookie(config: ReturnType<typeof getWebEnv>) {
  const policy = adminCookiePolicy(config);
  return { ...policy, name: policy.name + '_oidc' };
}

export async function beginAdminLogin(request: Request) {
  const config = getWebEnv();
  if (!config.adminOidc) throw new HttpError('UNAVAILABLE');
  const targets = new URL(request.url).searchParams.getAll('return_to');
  if (targets.length && (targets.length !== 1 || targets[0] !== '/admin')) {
    throw new HttpError('INVALID_INPUT');
  }

  await enforceNetworkRateLimit(request.headers, {
    purpose: 'admin-auth',
    limit: 8,
    windowSeconds: 600,
  });
  const { url, flow } = await startAdminOidc(config.adminOidc);
  (await cookies()).set({
    ...flowCookie(config),
    value: seal(flow, config.adminOidc.stateSecret),
    expires: new Date(flow.expiresAt),
  });

  return authRedirect(url);
}

export async function completeAdminLogin(request: Request) {
  const config = getWebEnv();
  if (!config.adminOidc) throw new HttpError('UNAVAILABLE');
  const cookie = flowCookie(config);
  const store = await cookies();
  const flow = open(store.get(cookie.name)?.value, config.adminOidc.stateSecret);
  const callback = new URL(request.url);
  if (
    !flow ||
    callback.searchParams.getAll('state').length !== 1 ||
    callback.searchParams.get('state') !== flow.state
  ) {
    throw new HttpError('SESSION_REQUIRED');
  }

  store.set({ ...cookie, value: '', expires: new Date(0), maxAge: 0 });
  const identity = await finishAdminOidc(config.adminOidc, flow, callback.search);
  await establishAdminSession(identity);
  return authRedirect(new URL('/admin', config.appOrigin));
}

export function authRedirect(target: URL) {
  return new Response(null, {
    status: 303,
    headers: { Location: target.href, 'Referrer-Policy': 'no-referrer' },
  });
}
