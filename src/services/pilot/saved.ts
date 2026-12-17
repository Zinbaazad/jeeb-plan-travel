import type { Prisma, SavedPilotPlan as SavedPilotPlanRow } from '@prisma/client';
import { getPrisma } from '@/lib/prisma';
import type { PilotPlan } from '@/lib/validations/pilot';
import { lockActivePilotMemberSession } from '@/services/pilot/account';
import { pilotIrrToToman, pilotTomanToIrr } from '@/services/pilot/money';
import { lockActiveGuestSession } from '@/services/session/guest';

export type SavedPilotPlan = PilotPlan & { id: string };
type PilotPlanOwner = { id: string; memberSessionId?: string };

function ownerScope(owner: PilotPlanOwner) {
  return owner.memberSessionId ? { ownerAccountId: owner.id } : { ownerSessionId: owner.id };
}

function lockActiveOwner(tx: Prisma.TransactionClient, { id, memberSessionId }: PilotPlanOwner) {
  return memberSessionId
    ? lockActivePilotMemberSession(tx, { id, memberSessionId })
    : lockActiveGuestSession(tx, id);
}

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
export function savePilotPlan(owner: PilotPlanOwner, token: string, plan: PilotPlan) {
  return getPrisma().$transaction(async (tx) => {
    await lockActiveOwner(tx, owner);
    const scope = ownerScope(owner);
    const saved = await tx.savedPilotPlan.findFirst({
      where: { ...scope, planTokenHash: token },
    });
    if (saved) return publicSnapshot(saved);

    const totalIrr = pilotTomanToIrr(plan.total_toman);
    if (totalIrr === null) throw new Error('Invalid pilot snapshot total.');
    const created = await tx.savedPilotPlan.create({
      data: {
        ...scope,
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

export async function listSavedPilotPlans(owner: PilotPlanOwner): Promise<SavedPilotPlan[]> {
  const rows = await getPrisma().savedPilotPlan.findMany({
    where: ownerScope(owner),
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(publicSnapshot);
}

export function deleteSavedPilotPlan(owner: PilotPlanOwner, id: string) {
  return getPrisma().$transaction(async (tx) => {
    await lockActiveOwner(tx, owner);
    const deleted = await tx.savedPilotPlan.deleteMany({ where: { id, ...ownerScope(owner) } });
    return deleted.count === 1;
  });
}
