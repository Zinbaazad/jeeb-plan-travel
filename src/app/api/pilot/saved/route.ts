import { z } from 'zod';
import { HttpError, withHttpBoundary } from '@/lib/http';
import { requirePilotSession } from '@/lib/pilot-account';
import { findPilotPlan } from '@/lib/pilot-catalog';
import { enforcePilotRateLimit, previewToken, readPilotJson } from '@/lib/pilot-http';
import { pilotInputSchema } from '@/lib/validations/pilot';
import { listSavedPilotPlans, savePilotPlan } from '@/services/pilot/saved';

const saveSchema = z.strictObject({
  input: pilotInputSchema,
  token: z.string().regex(/^[a-f0-9]{64}$/),
});

export const GET = withHttpBoundary('private', async () => {
  const owner = await requirePilotSession();
  return Response.json({ plans: await listSavedPilotPlans(owner) });
});

export const POST = withHttpBoundary('private', async (request) => {
  const owner = await requirePilotSession();
  const { input, token } = saveSchema.parse(await readPilotJson(request));
  await enforcePilotRateLimit(owner.id);
  const plan = await findPilotPlan(input);
  if (!plan || previewToken(owner.id, plan) !== token) throw new HttpError('CONFLICT');
  return Response.json({ plan: await savePilotPlan(owner, token, plan) });
});
