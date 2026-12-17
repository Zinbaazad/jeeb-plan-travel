import { withHttpBoundary } from '@/lib/http';
import { requirePilotSession } from '@/lib/pilot-account';
import { findPilotPlan } from '@/lib/pilot-catalog';
import { enforcePilotRateLimit, previewToken, readPilotJson } from '@/lib/pilot-http';
import { pilotInputSchema } from '@/lib/validations/pilot';

export const POST = withHttpBoundary('private', async (request) => {
  const owner = await requirePilotSession();
  const input = pilotInputSchema.parse(await readPilotJson(request));
  await enforcePilotRateLimit(owner.id);
  const plan = await findPilotPlan(input);
  return Response.json({ plan, token: plan ? previewToken(owner.id, plan) : null });
});
