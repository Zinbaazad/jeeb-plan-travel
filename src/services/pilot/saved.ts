import type { SavedPilotPlan as SavedPilotPlanRow } from '@prisma/client';
import { getPrisma } from '@/lib/prisma';
import type { PilotPlan } from '@/lib/validations/pilot';
import { pilotIrrToToman, pilotTomanToIrr } from '@/services/pilot/money';
import { lockActiveGuestSession } from '@/services/session/guest';

export type SavedPilotPlan = PilotPlan & { id: string };

function publicSnapshot(row: SavedPilotPlanRow): SavedPilotPlan {
  return {
    id: row.id,
    place_id: row.placeId,
    title: row.title,
    source_url: row.sourceUrl,
    starts_at: row.startsAt.toISOString(),
    ends_at: row.endsAt.toISOString(),
    adult_count: row.adultCount,
    total_toman: pilotIrrToToman(row.totalIrr),
    verified_at: row.verifiedAt.toISOString(),
  };
}

/** Save the server-recomputed snapshot using its verified, owner-scoped digest. */
export function savePilotPlan(ownerId: string, token: string, plan: PilotPlan) {
  return getPrisma().$transaction(async (tx) => {
    await lockActiveGuestSession(tx, ownerId);
    const saved = await tx.savedPilotPlan.findUnique({
      where: { ownerSessionId_planTokenHash: { ownerSessionId: ownerId, planTokenHash: token } },
    });
    if (saved) return publicSnapshot(saved);

    const totalIrr = pilotTomanToIrr(plan.total_toman);
    if (totalIrr === null) throw new Error('Invalid pilot snapshot total.');
    const created = await tx.savedPilotPlan.create({
      data: {
        ownerSessionId: ownerId,
        planTokenHash: token,
        placeId: plan.place_id,
        title: plan.title,
        sourceUrl: plan.source_url,
        startsAt: new Date(plan.starts_at),
        endsAt: new Date(plan.ends_at),
        adultCount: plan.adult_count,
        totalIrr,
        verifiedAt: new Date(plan.verified_at),
      },
    });
    return publicSnapshot(created);
  });
}

export async function listSavedPilotPlans(ownerId: string): Promise<SavedPilotPlan[]> {
  const rows = await getPrisma().savedPilotPlan.findMany({
    where: { ownerSessionId: ownerId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(publicSnapshot);
}

export function deleteSavedPilotPlan(ownerId: string, id: string) {
  return getPrisma().$transaction(async (tx) => {
    await lockActiveGuestSession(tx, ownerId);
    const deleted = await tx.savedPilotPlan.deleteMany({ where: { id, ownerSessionId: ownerId } });
    return deleted.count === 1;
  });
}
