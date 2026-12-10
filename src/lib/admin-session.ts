import 'server-only';
import { cookies } from 'next/headers';
import { getWebEnv } from '@/lib/env';
import { getPrisma } from '@/lib/prisma';
import { productCookiePolicy } from '@/lib/session-cookie';
import {
  issueAdminSession,
  requireAdminPrincipal,
  revokeAdminSession,
  type VerifiedAdminIdentity,
} from '@/services/admin/identity';

export function adminCookiePolicy(config: Parameters<typeof productCookiePolicy>[1]) {
  return productCookiePolicy('admin', config);
}

export async function requireAdminSession() {
  const policy = adminCookiePolicy(getWebEnv());
  const credential = (await cookies()).get(policy.name)?.value;
  return requireAdminPrincipal(getPrisma(), credential);
}

export async function establishAdminSession(identity: VerifiedAdminIdentity) {
  const policy = adminCookiePolicy(getWebEnv());
  const store = await cookies();
  const { credential, expiresAt, principal } = await issueAdminSession(getPrisma(), identity);
  store.set({ ...policy, value: credential, expires: expiresAt });
  return principal;
}

export async function clearAdminSession() {
  const policy = adminCookiePolicy(getWebEnv());
  const store = await cookies();
  await revokeAdminSession(getPrisma(), store.get(policy.name)?.value);
  store.set({ ...policy, value: '', expires: new Date(0), maxAge: 0 });
}
