import { z } from 'zod';
import { requireGuestSession } from '@/lib/guest-session';
import { HttpError, withHttpBoundary } from '@/lib/http';
import { findPilotPlan } from '@/lib/pilot-catalog';
import { enforcePilotRateLimit, previewToken, readPilotJson } from '@/lib/pilot-http';
import { pilotInputSchema } from '@/lib/validations/pilot';
import { listSavedPilotPlans, savePilotPlan } from '@/services/pilot/saved';

const saveSchema = z.strictObject({
  input: pilotInputSchema,
  token: z.string().regex(/^[a-f0-9]{64}$/),
});

export const GET = withHttpBoundary('private', async () => {
  const guest = await requireGuestSession();
  return Response.json({ plans: await listSavedPilotPlans(guest.id) });
});

export const POST = withHttpBoundary('private', async (request) => {
  const guest = await requireGuestSession();
  const { input, token } = saveSchema.parse(await readPilotJson(request));
  await enforcePilotRateLimit(guest.id);
  const plan = await findPilotPlan(input);
  if (!plan || previewToken(guest.id, plan) !== token) throw new HttpError('CONFLICT');
  return Response.json({ plan: await savePilotPlan(guest.id, token, plan) });
});
