import { withHttpBoundary } from '@/lib/http';
import { readPilotMember } from '@/lib/pilot-account';

export const GET = withHttpBoundary('private', async () => {
  const member = await readPilotMember();
  return Response.json({ username: member?.username ?? null });
});
