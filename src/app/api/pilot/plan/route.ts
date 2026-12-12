import { requireGuestSession } from '@/lib/guest-session';
import { withHttpBoundary } from '@/lib/http';
import { findPilotPlan } from '@/lib/pilot-catalog';
import { enforcePilotRateLimit, previewToken, readPilotJson } from '@/lib/pilot-http';
import { pilotInputSchema } from '@/lib/validations/pilot';

export const POST = withHttpBoundary('private', async (request) => {
  const guest = await requireGuestSession();
  const input = pilotInputSchema.parse(await readPilotJson(request));
  await enforcePilotRateLimit(guest.id);
  const plan = await findPilotPlan(input);
  return Response.json({ plan, token: plan ? previewToken(guest.id, plan) : null });
});
