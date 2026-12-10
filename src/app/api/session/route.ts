import { establishGuestSession } from '@/lib/guest-session';
import { withHttpBoundary } from '@/lib/http';

export const POST = withHttpBoundary('private', async (request) => {
  await establishGuestSession(request.headers);
  return new Response(null, { status: 204 });
});
