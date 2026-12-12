'use client';

import { useState } from 'react';
import { Button } from '@/components/UiComponents';
import { PilotPlanCard } from '@/components/pilot/PilotCards';
import { PilotListStatus } from '@/components/pilot/PilotListStatus';
import { loadSavedPilotPlans, pilotRequest, usePilotList } from '@/lib/pilot-browser';
import { t } from '@/lib/t';

export function PilotSaved() {
  const list = usePilotList(loadSavedPilotPlans);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function remove(id: string) {
    setDeleting(id);
    setMessage('');
    setFailed(false);
    try {
      await pilotRequest('/api/pilot/saved/' + encodeURIComponent(id), { method: 'DELETE' });
      list.setItems((items) => items?.filter((item) => item.id !== id) ?? []);
      setMessage(t('pilot.removed'));
    } catch {
      setFailed(true);
      setMessage(t('pilot.removeFailed'));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <section className="space-y-4">
      <PilotListStatus {...list} empty={t('pilot.savedEmpty')} />
      {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
      {list.items?.map((plan) => (
        <PilotPlanCard key={plan.id} plan={plan}>
          <Button
            variant="outline"
            type="button"
            className="min-h-11"
            onClick={() => remove(plan.id)}
            loading={deleting === plan.id}
            disabled={!!deleting || !list.online}
          >
            {t('pilot.remove')}
          </Button>
        </PilotPlanCard>
      ))}
    </section>
  );
}
