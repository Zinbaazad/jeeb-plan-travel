import { describe, expect, it } from 'vitest';
import { pilotInputSchema } from '@/lib/validations/pilot';
import { MAX_PILOT_IRR, pilotIrrToToman, pilotTomanToIrr } from '@/services/pilot/money';

const request = {
  date: '2028-02-29',
  start_time: '10:00',
  end_time: '11:00',
  adult_count: 2,
  budget_toman: '9007199254740992',
};

describe('pilot input', () => {
  it('accepts a leap day, whole Toman and an optional fixed place', () => {
    expect(pilotInputSchema.safeParse(request).success).toBe(true);
    expect(
      pilotInputSchema.safeParse({ ...request, budget_toman: '0', place_id: 'fixture-park' })
        .success,
    ).toBe(true);
  });

  it.each([
    { date: '2027-02-29' },
    { date: '2028-02-29T10:00:00Z' },
    { end_time: '24:00' },
    { start_time: '10:0' },
    { end_time: '10:00' },
    { end_time: '09:59' },
    { adult_count: 0 },
    { adult_count: 9 },
    { adult_count: 1.5 },
    { budget_toman: -1 },
    { budget_toman: '0.5' },
    { budget_toman: '12\n' },
    { child_count: 1 },
    { place_id: 'fixture-park\n' },
  ])('rejects inputs outside the supported request: %j', (override) => {
    expect(pilotInputSchema.safeParse({ ...request, ...override }).success).toBe(false);
  });
});

describe('pilot money', () => {
  it('round-trips exact IRR and omits the decimal suffix for whole Toman', () => {
    expect(pilotIrrToToman(0n)).toBe('0');
    expect(pilotIrrToToman(21n)).toBe('2.1');
    expect(pilotIrrToToman(30n)).toBe('3');
    expect(pilotTomanToIrr('9007199254740991.1')).toBe(90071992547409911n);
    expect(pilotTomanToIrr(pilotIrrToToman(MAX_PILOT_IRR))).toBe(MAX_PILOT_IRR);
  });

  it.each(['-1', '00', '1.00', '1.0', '1\n', '922337203685477580.8'])(
    'rejects a noncanonical or overflowing stored decimal %j',
    (value) => expect(pilotTomanToIrr(value)).toBeNull(),
  );
});
