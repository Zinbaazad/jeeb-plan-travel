import type { loadWebEnv } from '@/runtime/env';

/**
 * Session cookie contract shared by the proxy (edge-safe, no server-only
 * imports) and the auth library. Keep this file free of Node/Prisma imports.
 */

export const SESSION_COOKIE = 'session';

export function productCookiePolicy(
  kind: 'guest' | 'admin',
  config: Pick<ReturnType<typeof loadWebEnv>, 'appEnv' | 'appOrigin'>,
) {
  const origin = new URL(config.appOrigin);
  const localHttp =
    (config.appEnv === 'development' || config.appEnv === 'test') &&
    origin.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);

  return {
    name: localHttp ? `jibplan_${kind}_dev` : `__Host-jibplan_${kind}`,
    secure: !localHttp,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
  };
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    expires: expiresAt,
  };
}
