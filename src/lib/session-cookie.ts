import type { loadWebEnv } from '@/runtime/env';

export function productCookiePolicy(
  kind: 'guest' | 'member' | 'admin',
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
