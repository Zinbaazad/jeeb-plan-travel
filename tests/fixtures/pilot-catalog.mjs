import { writeFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';

const path = process.argv[2];
if (!path || !isAbsolute(path)) throw new Error('Provide an absolute fixture file path.');

const day = 24 * 60 * 60 * 1000;
const now = Date.now();
const date = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date(now + 2 * day));
const verifiedAt = new Date(now - 60_000).toISOString();
const catalog = {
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
      ],
    },
    source_url: 'https://boundary.example.invalid/fixture',
    verified_at: verifiedAt,
  },
  places: [
    {
      id: 'fixture-park',
      title: 'مکان آزمایشی تهران',
      source_url: 'https://catalog.example.invalid/fixture-park',
      verified_at: verifiedAt,
      valid_until: new Date(now + 4 * day).toISOString(),
      longitude: 51.4,
      latitude: 35.7,
      price_per_adult_irr: '150000',
      max_adults: 8,
      visit_minutes: 45,
      opening_windows: [{ date, start_time: '16:00', end_time: '18:00' }],
    },
  ],
};

writeFileSync(path, JSON.stringify(catalog), { flag: 'wx', mode: 0o600 });
console.log('PILOT_CATALOG_PATH=' + path);
console.log('PILOT_FIXTURE_DATE=' + date);
