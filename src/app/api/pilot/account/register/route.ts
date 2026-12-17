import { withHttpBoundary } from '@/lib/http';
import { authenticatePilotMember } from '@/lib/pilot-account';
import { readPilotJson } from '@/lib/pilot-http';
import { pilotAccountCredentialsSchema } from '@/lib/validations/pilot-account';

export const POST = withHttpBoundary('private', async (request) => {
  const credentials = pilotAccountCredentialsSchema.parse(await readPilotJson(request));
  return Response.json(await authenticatePilotMember('register', request.headers, credentials));
});
