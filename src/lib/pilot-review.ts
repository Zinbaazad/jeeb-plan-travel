'use client';

import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { MAX_PILOT_ADULTS, pilotInputSchema, pilotPlaceIdSchema } from '@/lib/validations/pilot';

const storageKey = 'jeebplan.pilot-review.v1';
const timestamp = z.iso.datetime({ offset: true });
const planSchema = z.strictObject({
  place_id: pilotPlaceIdSchema,
  title: z.string().trim().min(1).max(160),
  source_url: z
    .string()
    .max(2048)
    .refine((value) => {
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password;
      } catch {
        return false;
      }
    }),
  starts_at: timestamp,
  ends_at: timestamp,
  adult_count: z.int().min(1).max(MAX_PILOT_ADULTS),
  total_toman: z
    .string()
    .regex(/^(?:0|[1-9][0-9]{0,17})(?:\.[1-9])?$/)
    .refine((value) => !/\s/.test(value)),
  verified_at: timestamp,
});
const reviewSchema = z
  .strictObject({
    input: pilotInputSchema,
    plan: planSchema.nullable(),
    token: z
      .string()
      .length(64)
      .regex(/^[0-9a-f]+$/)
      .nullable(),
    period: z.enum(['', 'morning', 'afternoon', 'night']),
  })
  .refine(({ input, plan, token }) => {
    if (!plan) return token === null;
    const starts = Date.parse(plan.starts_at);
    return (
      token !== null &&
      plan.adult_count === input.adult_count &&
      (!input.place_id || input.place_id === plan.place_id) &&
      Date.parse(plan.verified_at) <= starts &&
      starts < Date.parse(plan.ends_at)
    );
  });

export type PilotReview = z.infer<typeof reviewSchema>;

const subscribers = new Set<() => void>();
let current: PilotReview | null = null;
let stored: string | null = null;
let memoryOnly = false;

function decodeReview(value: string | null): PilotReview | null {
  if (!value) return null;
  try {
    const parsed = reviewSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function readPilotReview(): PilotReview | null {
  if (!memoryOnly) {
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      if (raw !== stored) {
        stored = raw;
        current = decodeReview(raw);
      }
    } catch {
      return current;
    }
  }
  return current;
}

function persistReview(review: PilotReview | null) {
  current = review;
  stored = current ? JSON.stringify(current) : null;
  try {
    if (stored === null) window.sessionStorage.removeItem(storageKey);
    else window.sessionStorage.setItem(storageKey, stored);
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  subscribers.forEach((update) => update());
}

export function storePilotReview(review: PilotReview): boolean {
  const parsed = reviewSchema.safeParse(review);
  persistReview(parsed.success ? parsed.data : null);
  return parsed.success;
}

export function clearPilotReview() {
  persistReview(null);
}

function subscribe(update: () => void) {
  subscribers.add(update);
  window.addEventListener('storage', update);
  return () => {
    subscribers.delete(update);
    window.removeEventListener('storage', update);
  };
}

export function usePilotReview() {
  return useSyncExternalStore(subscribe, readPilotReview, () => undefined);
}
