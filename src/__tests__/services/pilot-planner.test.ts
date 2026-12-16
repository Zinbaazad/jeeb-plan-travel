import { describe, expect, it } from 'vitest';
import type { PilotInput } from '@/lib/validations/pilot';
import { parsePilotCatalog, publicPilotPlaces } from '@/services/pilot/catalog';
import { choosePilotPlan } from '@/services/pilot/planner';

const now = new Date('2026-12-10T00:00:00Z');
const date = '2026-12-11';
const place = {
  id: 'fixture-park',
  title: 'مکان آزمایشی',
  source_url: 'https://catalog.example.invalid/place',
  verified_at: '2026-12-09T12:00:00Z',
  valid_until: '2026-12-12T00:00:00Z',
  longitude: 51.4,
  latitude: 35.7,
  price_per_adult_irr: '105',
  max_adults: 3,
  visit_minutes: 60,
  opening_windows: [{ date, start_time: '10:00', end_time: '11:00' }],
};
const fixture = {
  kind: 'fixture',
  boundary: {
    geojson: {
      type: 'Polygon',
      coordinates: [
        [
          [51.1, 35.5],
          [51.7, 35.5],
          [51.7, 35.9],
          [51.1, 35.9],
          [51.1, 35.5],
        ],
        [
          [51.5, 35.6],
          [51.5, 35.65],
          [51.6, 35.65],
          [51.6, 35.6],
          [51.5, 35.6],
        ],
      ],
    },
    source_url: 'https://boundary.example.invalid/fixture',
    verified_at: '2026-12-09T12:00:00Z',
  },
  places: [place],
};
const request: PilotInput = {
  date,
  start_time: '10:00',
  end_time: '11:00',
  adult_count: 2,
  budget_toman: '21',
};

function plan(input: PilotInput = request, data: unknown = fixture, clock = now) {
  return choosePilotPlan(input, parsePilotCatalog(data, 'test', clock), clock);
}

describe('trusted pilot catalog', () => {
  it('only exposes public fields and preserves a fractional Toman', () => {
    expect(publicPilotPlaces(parsePilotCatalog(fixture, 'test', now))).toEqual([
      {
        id: place.id,
        title: place.title,
        source_url: place.source_url,
        verified_at: '2026-12-09T12:00:00.000Z',
        price_per_adult_toman: '10.5',
      },
    ]);
  });

  it.each(['staging', 'production'] as const)('rejects fixture catalogs in %s', (profile) => {
    expect(parsePilotCatalog(fixture, profile, now)).toEqual([]);
    expect(parsePilotCatalog({ ...fixture, kind: 'verified' }, profile, now)).toEqual([]);
  });

  it.each([
    { longitude: 51.1 },
    { longitude: 51.9 },
    { longitude: 51.55, latitude: 35.625 },
    { longitude: 51.5, latitude: 35.625 },
    { source_url: 'http://catalog.example.invalid/place' },
    { source_url: fixture.boundary.source_url },
    { longitude: NaN },
    { price_per_adult_irr: null },
    { verified_at: '2026-12-11T00:00:00Z' },
    { verified_at: '2026-12-03T00:00:00Z' },
    { valid_until: '2026-12-10T00:00:00Z' },
    { opening_windows: [{ date, start_time: '10:00', end_time: '09:00' }] },
  ])('excludes unsuitable evidence: %j', (properties) => {
    expect(plan(request, { ...fixture, places: [{ ...place, ...properties }] })).toBeNull();
  });

  it('rejects unverified and malformed boundary evidence', () => {
    expect(plan(request, { ...fixture, boundary: null })).toBeNull();
    expect(
      plan(request, {
        ...fixture,
        boundary: { ...fixture.boundary, verified_at: '2027-01-01T00:00:00Z' },
      }),
    ).toBeNull();
    expect(
      plan(request, {
        ...fixture,
        boundary: {
          ...fixture.boundary,
          geojson: {
            type: 'Polygon',
            coordinates: [
              [
                [51.1, 35.5],
                [51.7, 35.5],
                [51.7, 35.9],
              ],
            ],
          },
        },
      }),
    ).toBeNull();
  });

  it('excludes ambiguous duplicate stable IDs', () => {
    expect(
      plan(request, { ...fixture, places: [place, { ...place, price_per_adult_irr: '1' }] }),
    ).toBeNull();
  });
});

describe('one-stop Tehran pilot planner', () => {
  it('fits a complete visit at the exact half-open time and budget boundaries', () => {
    expect(plan()).toEqual({
      place_id: place.id,
      title: place.title,
      source_url: place.source_url,
      starts_at: '2026-12-11T06:30:00.000Z',
      ends_at: '2026-12-11T07:30:00.000Z',
      adult_count: 2,
      total_toman: '21',
      verified_at: '2026-12-09T12:00:00.000Z',
    });
    expect(plan({ ...request, start_time: '10:01' })).toBeNull();
    expect(plan({ ...request, end_time: '10:59' })).toBeNull();
    expect(plan({ ...request, budget_toman: '20' })).toBeNull();
    expect(plan({ ...request, date: '2026-12-12' })).toBeNull();
  });

  it('excludes a visit when evidence expires before departure', () => {
    expect(
      plan(request, {
        ...fixture,
        places: [{ ...place, valid_until: '2026-12-11T11:00:00+03:30' }],
      }),
    ).not.toBeNull();
    expect(
      plan(request, {
        ...fixture,
        places: [{ ...place, valid_until: '2026-12-11T07:29:59.999Z' }],
      }),
    ).toBeNull();
    expect(
      plan(request, {
        ...fixture,
        places: [{ ...place, verified_at: '2026-12-04T07:29:59.999Z' }],
      }),
    ).toBeNull();
  });

  it('checks capacity and preserves the exact selected place', () => {
    expect(plan({ ...request, adult_count: 4, budget_toman: '42' })).toBeNull();
    expect(plan({ ...request, place_id: 'another-place' })).toBeNull();
    expect(plan({ ...request, place_id: place.id })).not.toBeNull();
  });

  it('compares large amounts exactly and rejects totals outside the saved IRR range', () => {
    const data = { ...fixture, places: [{ ...place, price_per_adult_irr: '90071992547409911' }] };
    expect(plan({ ...request, adult_count: 1, budget_toman: '9007199254740991' }, data)).toBeNull();
    expect(
      plan({ ...request, adult_count: 1, budget_toman: '9007199254740992' }, data)?.total_toman,
    ).toBe('9007199254740991.1');
    expect(
      plan(
        { ...request, budget_toman: '99999999999999999999' },
        {
          ...fixture,
          places: [{ ...place, price_per_adult_irr: '9223372036854775807' }],
        },
      ),
    ).toBeNull();
  });

  it('uses the earliest complete opening and breaks ties by exact cost then ASCII ID', () => {
    const options = [
      { ...place, id: 'b-park', price_per_adult_irr: '100' },
      { ...place, id: 'a-park', price_per_adult_irr: '100' },
      {
        ...place,
        id: 'earlier',
        opening_windows: [{ date, start_time: '09:30', end_time: '10:30' }],
      },
      place,
    ];
    expect(plan(request, { ...fixture, places: options })?.place_id).toBe('a-park');
    expect(
      plan({ ...request, start_time: '09:30' }, { ...fixture, places: options })?.place_id,
    ).toBe('earlier');
  });

  it('uses only future time in the Tehran day and excludes a passed opening', () => {
    const clock = new Date('2026-12-11T06:30:01Z');
    expect(plan(request, fixture, clock)).toBeNull();
    const data = {
      ...fixture,
      places: [{ ...place, opening_windows: [{ date, start_time: '10:00', end_time: '11:01' }] }],
    };
    expect(plan({ ...request, end_time: '11:01' }, data, clock)?.starts_at).toBe(
      '2026-12-11T06:31:00.000Z',
    );
  });
});
