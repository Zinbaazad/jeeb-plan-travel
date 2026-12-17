import { PilotPlanner } from '@/components/pilot/PilotPlanner';
import { t } from '@/lib/t';
import { pilotPlaceIdSchema } from '@/lib/validations/pilot';

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string | string[]; edit?: string | string[] }>;
}) {
  const query = await searchParams;
  const initialPlace = pilotPlaceIdSchema.safeParse(query.place).data ?? '';
  const editing = query.edit === '1';

  return (
    <section className="mx-auto w-full max-w-xl space-y-5">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">{t('nav.planner')}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('pilot.plannerIntro')}</p>
      </div>
      <PilotPlanner
        key={initialPlace + Number(editing)}
        initialPlace={initialPlace}
        editing={editing}
      />
    </section>
  );
}
