import 'server-only';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { getWebEnv } from '@/lib/env';
import { ServiceError } from '@/lib/errors';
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
  const store = await cookies();
  const policy = adminCookiePolicy(getWebEnv());
  const credential = store.get(policy.name)?.value;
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

export const requireAdminPage = cache(async () => {
  try {
    return await requireAdminSession();
  } catch (error) {
    if (error instanceof ServiceError) {
      if (error.code === 'SESSION_REQUIRED') redirect('/api/admin/auth/login');
      if (error.code === 'FORBIDDEN') notFound();
    }
    throw error;
  }
});
