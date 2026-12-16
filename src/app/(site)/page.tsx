import { PilotCatalog } from '@/components/pilot/PilotCatalog';
import { t } from '@/lib/t';

export default function HomePage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.discover')}</h1>
      <p className="text-muted-foreground">{t('pilot.discoveryIntro')}</p>
      <PilotCatalog />
    </section>
  );
}
