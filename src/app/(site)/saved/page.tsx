import { PilotSaved } from '@/components/pilot/PilotSaved';
import { t } from '@/lib/t';

export default function SavedPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.saved')}</h1>
      <PilotSaved />
    </section>
  );
}
