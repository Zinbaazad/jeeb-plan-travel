import { format as formatGregorian } from 'date-fns';
import { format as formatJalali, parse as parseJalali } from 'date-fns-jalali';
import { z } from 'zod';
import { normalizeDigits } from '@/lib/persian';
import { t } from '@/lib/t';
import { MAX_PILOT_ADULTS, type PilotInput } from '@/lib/validations/pilot';

function dateValue(value: string) {
  const normalized = normalizeDigits(value.trim());
  if (!/^\d{4}\/\d{2}\/\d{2}$/.test(normalized)) return null;
  const parsed = parseJalali(normalized, 'yyyy/MM/dd', new Date(2000, 0, 1));
  if (Number.isNaN(parsed.getTime()) || formatJalali(parsed, 'yyyy/MM/dd') !== normalized)
    return null;
  return formatGregorian(parsed, 'yyyy-MM-dd');
}

const date = z.string().transform((value, ctx) => {
  const parsed = dateValue(value);
  if (parsed) return parsed;
  ctx.addIssue({ code: 'custom', message: t('pilot.dateInvalid') });
  return z.NEVER;
});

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

const time = z
  .string()
  .transform((value) => normalizeDigits(value.trim()))
  .pipe(z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, t('pilot.timeInvalid')));

export const pilotFormSchema = z
  .object({
    date,
    start_time: time,
    end_time: time,
    adult_count: adults,
    budget_toman: budget,
    place_id: z.string(),
  })
  .superRefine((input, ctx) => {
    if (input.end_time <= input.start_time) {
      ctx.addIssue({ code: 'custom', path: ['end_time'], message: t('pilot.windowInvalid') });
    }
  })
  .transform(({ place_id, ...input }): PilotInput => (place_id ? { ...input, place_id } : input));

export type PilotDraft = z.input<typeof pilotFormSchema>;
