import { establishGuestSession } from '@/lib/guest-session';
import { withHttpBoundary } from '@/lib/http';
import { readPilotMember } from '@/lib/pilot-account';

export const POST = withHttpBoundary('private', async (request) => {
  if (!(await readPilotMember())) await establishGuestSession(request.headers);
  return new Response(null, { status: 204 });
});
