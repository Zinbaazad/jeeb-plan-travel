import { PilotPlanner } from '@/components/pilot/PilotPlanner';
import { t } from '@/lib/t';
import { pilotPlaceIdSchema } from '@/lib/validations/pilot';

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string | string[] }>;
}) {
  const initialPlace = pilotPlaceIdSchema.safeParse((await searchParams).place);
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.planner')}</h1>
      <p className="text-muted-foreground">{t('pilot.plannerIntro')}</p>
      <PilotPlanner key={initialPlace.data ?? ''} initialPlace={initialPlace.data ?? ''} />
    </section>
  );
}
