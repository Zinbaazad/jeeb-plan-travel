import { establishGuestSession } from '@/lib/guest-session';
import { withHttpBoundary } from '@/lib/http';

export const POST = withHttpBoundary('private', async () => {
  await establishGuestSession();
  return new Response(null, { status: 204 });
});
