import { describe, expect, it } from 'vitest';
import { pilotFormSchema } from '@/lib/validations/pilot-form';

const draft = { date: '2028-02-29', adult_count: '۲', budget_toman: '۳۰٬۰۰۰', place_id: '' };

describe('pilot planner form', () => {
  it.each([
    [undefined, '00:00', '23:59'],
    ['morning', '06:00', '12:00'],
    ['afternoon', '12:00', '18:00'],
    ['night', '18:00', '23:59'],
  ] as const)('maps optional period %s to the Tehran request window', (period, start, end) => {
    expect(pilotFormSchema.parse({ ...draft, period })).toEqual({
      period: period ?? '',
      input: {
        date: draft.date,
        adult_count: 2,
        budget_toman: '30000',
        start_time: start,
        end_time: end,
      },
    });
  });

  it('rejects a missing date, nonexistent date and invalid group inputs', () => {
    for (const changes of [
      { date: '' },
      { date: '2027-02-29' },
      { adult_count: '۹' },
      { budget_toman: '۰.۵' },
    ]) {
      expect(pilotFormSchema.safeParse({ ...draft, ...changes }).success).toBe(false);
    }
  });
});
