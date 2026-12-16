import { withHttpBoundary } from '@/lib/http';
import { listPilotPlaces } from '@/lib/pilot-catalog';

export const GET = withHttpBoundary('public', async () => {
  return Response.json({ places: await listPilotPlaces() });
});
