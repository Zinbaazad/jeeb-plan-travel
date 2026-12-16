import { z } from 'zod';
import {
  pilotOpeningWindowSchema,
  pilotPlaceIdSchema,
  MAX_PILOT_ADULTS,
} from '@/lib/validations/pilot';
import type { PilotPlace } from '@/lib/validations/pilot';
import type { DatabaseEnv } from '@/runtime/env';
import { boundarySchema, containsPosition } from '@/services/pilot/geography';
import { MAX_PILOT_IRR, pilotIrrToToman } from '@/services/pilot/money';

const reviewLifetime = 7 * 24 * 60 * 60 * 1000;
const timestamp = z.iso.datetime({ offset: true });
const httpsUrl = z
  .string()
  .max(2048)
  .refine((value) => {
    const url = URL.parse(value);
    return Boolean(
      url?.protocol === 'https:' && !url.username && !url.password && !/\s/.test(value),
    );
  });
const boundary = z.strictObject({
  geojson: boundarySchema,
  source_url: httpsUrl,
  verified_at: timestamp,
});
const place = z.strictObject({
  id: pilotPlaceIdSchema,
  title: z.string().trim().min(1).max(160),
  source_url: httpsUrl,
  verified_at: timestamp,
  valid_until: timestamp,
  longitude: z.number().min(-180).max(180),
  latitude: z.number().min(-90).max(90),
  price_per_adult_irr: z
    .string()
    .regex(/^(0|[1-9][0-9]{0,18})$/)
    .refine((value) => !/\s/.test(value)),
  max_adults: z.int().min(1).max(MAX_PILOT_ADULTS),
  visit_minutes: z.int().min(1).max(1439),
  opening_windows: z.array(pilotOpeningWindowSchema).min(1).max(90),
});
const catalog = z.strictObject({
  kind: z.enum(['fixture', 'verified']),
  boundary,
  places: z.array(z.unknown()).max(50),
});

export type ReviewedPlace = ReturnType<typeof parsePilotCatalog>[number];

function isPublicSource(value: string) {
  const hostname = new URL(value).hostname;
  return (
    !/(?:^|\.)(?:localhost|local|test|invalid|example)$/.test(hostname) &&
    !/(?:^|\.)example\.(?:com|net|org)$/.test(hostname) &&
    hostname.includes('.')
  );
}

export function parsePilotCatalog(
  value: unknown,
  profile: DatabaseEnv['appEnv'],
  now = new Date(),
) {
  const parsed = catalog.safeParse(value);
  if (!parsed.success) return [];

  const { kind, boundary: evidence, places } = parsed.data;
  if (kind === 'fixture' && profile !== 'development' && profile !== 'test') return [];
  if (kind === 'verified' && !isPublicSource(evidence.source_url)) return [];
  const checkedAt = now.getTime();
  if (Date.parse(evidence.verified_at) > checkedAt) return [];

  const ids = new Map<string, number>();
  for (const candidate of places) {
    const id = z.object({ id: pilotPlaceIdSchema }).safeParse(candidate);
    if (id.success) ids.set(id.data.id, (ids.get(id.data.id) ?? 0) + 1);
  }

  return places.flatMap((candidate) => {
    const parsedPlace = place.safeParse(candidate);
    if (!parsedPlace.success) return [];
    const entry = parsedPlace.data;
    const verifiedAt = Date.parse(entry.verified_at);
    const validUntil = Math.min(Date.parse(entry.valid_until), verifiedAt + reviewLifetime);
    const priceIrr = BigInt(entry.price_per_adult_irr);
    if (
      ids.get(entry.id) !== 1 ||
      new URL(entry.source_url).href === new URL(evidence.source_url).href ||
      (kind === 'verified' && !isPublicSource(entry.source_url)) ||
      verifiedAt > checkedAt ||
      validUntil <= checkedAt ||
      priceIrr > MAX_PILOT_IRR ||
      !containsPosition(evidence.geojson, [entry.longitude, entry.latitude])
    )
      return [];

    return [{ ...entry, verified_at: new Date(verifiedAt).toISOString(), validUntil, priceIrr }];
  });
}

export function publicPilotPlaces(places: ReviewedPlace[]): PilotPlace[] {
  return places.map((place) => ({
    id: place.id,
    title: place.title,
    source_url: place.source_url,
    verified_at: place.verified_at,
    price_per_adult_toman: pilotIrrToToman(place.priceIrr),
  }));
}
