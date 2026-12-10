import { authRedirect } from '@/lib/admin-oidc';
import { clearAdminSession } from '@/lib/admin-session';
import { getWebEnv } from '@/lib/env';
import { withHttpBoundary } from '@/lib/http';

export const POST = withHttpBoundary('private', async () => {
  await clearAdminSession();
  return authRedirect(new URL('/', getWebEnv().appOrigin));
});
