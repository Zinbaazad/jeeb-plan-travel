import { locale } from '@/lib/locale';
import type { PilotInput, PilotPlan } from '@/lib/validations/pilot';
import type { ReviewedPlace } from '@/services/pilot/catalog';
import { MAX_PILOT_IRR, pilotIrrToToman } from '@/services/pilot/money';

const minute = 60_000;
// Verify the standard-time conversion against the IANA zone before using it.
const wallClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: locale.timeZone,
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function tehranTime(date: string, time: string) {
  const timestamp = Date.parse(date + 'T' + time + ':00+03:30');
  return Number.isFinite(timestamp) && wallClock.format(timestamp) === date + ' ' + time
    ? timestamp
    : NaN;
}

export function choosePilotPlan(
  input: PilotInput,
  places: ReviewedPlace[],
  now = new Date(),
): PilotPlan | null {
  const start = Math.max(
    tehranTime(input.date, input.start_time),
    Math.ceil(now.getTime() / minute) * minute,
  );
  const end = tehranTime(input.date, input.end_time);
  if (!(start < end)) return null;

  const budgetIrr = BigInt(input.budget_toman) * 10n;
  let best: { place: ReviewedPlace; start: number; end: number; total: bigint } | undefined;

  for (const place of places) {
    if ((input.place_id && input.place_id !== place.id) || input.adult_count > place.max_adults)
      continue;
    const total = place.priceIrr * BigInt(input.adult_count);
    if (total > budgetIrr || total > MAX_PILOT_IRR) continue;
    for (const window of place.opening_windows) {
      if (window.date !== input.date) continue;
      const visitStart = Math.max(start, tehranTime(window.date, window.start_time));
      const visitEnd = visitStart + place.visit_minutes * minute;
      const latestEnd = Math.min(end, place.validUntil, tehranTime(window.date, window.end_time));
      if (!(visitEnd <= latestEnd)) continue;
      if (
        !best ||
        visitStart < best.start ||
        (visitStart === best.start &&
          (total < best.total || (total === best.total && place.id < best.place.id)))
      )
        best = { place, start: visitStart, end: visitEnd, total };
    }
  }

  if (!best) return null;
  return {
    place_id: best.place.id,
    title: best.place.title,
    source_url: best.place.source_url,
    starts_at: new Date(best.start).toISOString(),
    ends_at: new Date(best.end).toISOString(),
    adult_count: input.adult_count,
    total_toman: pilotIrrToToman(best.total),
    verified_at: best.place.verified_at,
  };
}
