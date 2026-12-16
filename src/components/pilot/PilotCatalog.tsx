'use client';

import { PilotPlaceCard } from '@/components/pilot/PilotCards';
import { PilotListStatus } from '@/components/pilot/PilotListStatus';
import { loadPilotPlaces, usePilotList } from '@/lib/pilot-browser';
import { t } from '@/lib/t';

export function PilotCatalog() {
  const list = usePilotList(loadPilotPlaces);

  return (
    <section className="space-y-4">
      <PilotListStatus {...list} empty={t('pilot.catalogEmpty')} />
      <div className="grid gap-4 sm:grid-cols-2">
        {list.items?.map((place) => (
          <PilotPlaceCard key={place.id} place={place} />
        ))}
      </div>
    </section>
  );
}
