import { z } from 'zod';
import { normalizeDigits } from '@/lib/persian';
import { t } from '@/lib/t';
import { MAX_PILOT_ADULTS, type PilotInput } from '@/lib/validations/pilot';

const adults = z.string().transform((value, ctx) => {
  const normalized = normalizeDigits(value.trim());
  const count = Number(normalized);
  if (
    /^\d+$/.test(normalized) &&
    Number.isSafeInteger(count) &&
    count > 0 &&
    count <= MAX_PILOT_ADULTS
  )
    return count;
  ctx.addIssue({ code: 'custom', message: t('pilot.adultsInvalid') });
  return z.NEVER;
});

const budget = z.string().transform((value, ctx) => {
  const normalized = normalizeDigits(value.trim().replaceAll('٬', ','));
  if (/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(normalized)) {
    return normalized.replaceAll(',', '').replace(/^0+(?=\d)/, '');
  }
  ctx.addIssue({ code: 'custom', message: t('pilot.budgetInvalid') });
  return z.NEVER;
});

const periodSchema = z.enum(['', 'morning', 'afternoon', 'night']);
export type PilotPeriod = z.infer<typeof periodSchema>;

const windows: Record<PilotPeriod, Pick<PilotInput, 'start_time' | 'end_time'>> = {
  '': { start_time: '00:00', end_time: '23:59' },
  morning: { start_time: '06:00', end_time: '12:00' },
  afternoon: { start_time: '12:00', end_time: '18:00' },
  night: { start_time: '18:00', end_time: '23:59' },
};

export const pilotFormSchema = z
  .object({
    date: z.iso.date(t('pilot.dateInvalid')),
    period: periodSchema.default(''),
    adult_count: adults,
    budget_toman: budget,
    place_id: z.string(),
  })
  .transform(({ place_id, period, ...draft }) => {
    const input: PilotInput = {
      ...draft,
      ...windows[period],
      ...(place_id && { place_id }),
    };
    return { input, period };
  });

export type PilotDraft = z.input<typeof pilotFormSchema>;
