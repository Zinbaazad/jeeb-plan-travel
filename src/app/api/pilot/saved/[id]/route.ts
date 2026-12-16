import { z } from 'zod';
import { requireGuestSession } from '@/lib/guest-session';
import { HttpError, withHttpBoundary } from '@/lib/http';
import { deleteSavedPilotPlan } from '@/services/pilot/saved';

type SavedRouteContext = { params: Promise<{ id: string }> };

export const DELETE = withHttpBoundary<SavedRouteContext>('private', async (_request, context) => {
  const guest = await requireGuestSession();
  const { id } = await context.params;
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success || !(await deleteSavedPilotPlan(guest.id, parsed.data))) {
    throw new HttpError('NOT_FOUND');
  }
  return new Response(null, { status: 204 });
});
