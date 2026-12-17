import { z } from 'zod';
import { HttpError, withHttpBoundary } from '@/lib/http';
import { requirePilotSession } from '@/lib/pilot-account';
import { deleteSavedPilotPlan } from '@/services/pilot/saved';

type SavedRouteContext = { params: Promise<{ id: string }> };

export const DELETE = withHttpBoundary<SavedRouteContext>('private', async (_request, context) => {
  const owner = await requirePilotSession();
  const { id } = await context.params;
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success || !(await deleteSavedPilotPlan(owner, parsed.data))) {
    throw new HttpError('NOT_FOUND');
  }
  return new Response(null, { status: 204 });
});
