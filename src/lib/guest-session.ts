import 'server-only';
import { cookies } from 'next/headers';
import { getWebEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';
import { enforceNetworkRateLimit } from '@/lib/network-identity';
import { getPrisma } from '@/lib/prisma';
import { createGuestSession, findActiveGuestSession } from '@/services/session/guest';

export function guestCookiePolicy(
  config: Pick<ReturnType<typeof getWebEnv>, 'appEnv' | 'appOrigin'>,
) {
  const origin = new URL(config.appOrigin);
  const localHttp =
    (config.appEnv === 'development' || config.appEnv === 'test') &&
    origin.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);

  return {
    name: localHttp ? 'jibplan_guest_dev' : '__Host-jibplan_guest',
    secure: !localHttp,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
  };
}

export async function requireGuestSession() {
  const policy = guestCookiePolicy(getWebEnv());
  const credential = (await cookies()).get(policy.name)?.value;
  const principal = await findActiveGuestSession(getPrisma(), credential);
  if (!principal) throw new HttpError('SESSION_REQUIRED');
  return principal;
}

export async function establishGuestSession(headers: Headers) {
  const policy = guestCookiePolicy(getWebEnv());
  const store = await cookies();
  const supplied = store.get(policy.name);
  const db = getPrisma();

  if (supplied) {
    if (await findActiveGuestSession(db, supplied.value)) return;
    store.set({ ...policy, value: '', expires: new Date(0), maxAge: 0 });
    throw new HttpError('SESSION_REQUIRED');
  }

  await enforceNetworkRateLimit(headers, {
    purpose: 'guest-create',
    limit: 12,
    windowSeconds: 600,
  });
  const created = await createGuestSession(db);
  store.set({ ...policy, value: created.credential, expires: created.absoluteExpiresAt });
}
