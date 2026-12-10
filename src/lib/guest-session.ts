import 'server-only';
import { cookies } from 'next/headers';
import { getWebEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';
import { enforceNetworkRateLimit } from '@/lib/network-identity';
import { getPrisma } from '@/lib/prisma';
import { productCookiePolicy } from '@/lib/session-cookie';
import { createGuestSession, findActiveGuestSession } from '@/services/session/guest';

export function guestCookiePolicy(config: Parameters<typeof productCookiePolicy>[1]) {
  return productCookiePolicy('guest', config);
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
