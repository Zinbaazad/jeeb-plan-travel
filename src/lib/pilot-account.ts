import 'server-only';
import { cookies } from 'next/headers';
import { getWebEnv } from '@/lib/env';
import { guestCookiePolicy, requireGuestSession } from '@/lib/guest-session';
import { HttpError } from '@/lib/http';
import { enforceNetworkRateLimit } from '@/lib/network-identity';
import { getPrisma } from '@/lib/prisma';
import { productCookiePolicy } from '@/lib/session-cookie';
import type { PilotAccountCredentials } from '@/lib/validations/pilot-account';
import {
  findActivePilotMemberSession,
  loginPilotAccount,
  registerPilotAccount,
  revokePilotMemberSession,
} from '@/services/pilot/account';
import { consumeRateLimit } from '@/services/session/rate-limit';

const windowSeconds = 600;

export async function readPilotMember() {
  const member = productCookiePolicy('member', getWebEnv());
  const token = (await cookies()).get(member.name)?.value;
  return findActivePilotMemberSession(getPrisma(), token);
}

export async function requirePilotSession() {
  return (await readPilotMember()) ?? requireGuestSession();
}

export async function authenticatePilotMember(
  action: 'register' | 'login',
  headers: Headers,
  credentials: PilotAccountCredentials,
) {
  const env = getWebEnv();
  const db = getPrisma();
  const store = await cookies();
  const member = productCookiePolicy('member', env);
  const guest = guestCookiePolicy(env);
  const memberToken = store.get(member.name)?.value;
  const guestToken = store.get(guest.name)?.value;

  const registering = action === 'register';
  const purpose = registering ? 'member-register' : 'member-login';
  await enforceNetworkRateLimit(headers, {
    purpose,
    limit: registering ? 12 : 32,
    windowSeconds,
  });
  if (!registering) {
    const decision = await consumeRateLimit(
      db,
      env.rateLimitSecret,
      { purpose, limit: 8, windowSeconds },
      { kind: 'account', value: credentials.username },
    );
    if (!decision.allowed) {
      throw new HttpError('RATE_LIMITED', { retryAfterSeconds: decision.retryAfterSeconds });
    }
  }

  const session = registering
    ? await registerPilotAccount(db, credentials, { member: memberToken, guest: guestToken })
    : await loginPilotAccount(db, credentials, memberToken);
  store.set({ ...member, value: session.credential, expires: session.expiresAt });
  if ('adoptedGuest' in session && session.adoptedGuest) {
    store.set({ ...guest, value: '', expires: new Date(0), maxAge: 0 });
  }
  return { username: session.username };
}

export async function logoutPilotMember() {
  const member = productCookiePolicy('member', getWebEnv());
  const store = await cookies();
  await revokePilotMemberSession(getPrisma(), store.get(member.name)?.value);
  store.set({ ...member, value: '', expires: new Date(0), maxAge: 0 });
}
