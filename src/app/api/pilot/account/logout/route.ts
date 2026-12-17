import { withHttpBoundary } from '@/lib/http';
import { logoutPilotMember } from '@/lib/pilot-account';

export const POST = withHttpBoundary('private', async () => {
  await logoutPilotMember();
  return new Response(null, { status: 204 });
});
