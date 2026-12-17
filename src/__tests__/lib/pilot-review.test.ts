import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PilotReview } from '@/lib/pilot-review';

const review: PilotReview = {
  input: {
    date: '2026-12-17',
    start_time: '10:00',
    end_time: '11:00',
    adult_count: 2,
    budget_toman: '40000',
    place_id: 'fixture-park',
  },
  plan: {
    place_id: 'fixture-park',
    title: 'مکان آزمایشی',
    source_url: 'https://catalog.example.invalid/place',
    starts_at: '2026-12-17T06:30:00.000Z',
    ends_at: '2026-12-17T07:30:00.000Z',
    adult_count: 2,
    total_toman: '35000',
    verified_at: '2026-12-16T12:00:00.000Z',
  },
  token: 'a'.repeat(64),
  period: 'morning',
};

function installStorage() {
  const contents = new Map<string, string>();
  const sessionStorage = {
    getItem: vi.fn((key: string) => contents.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      contents.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      contents.delete(key);
    }),
  };
  vi.stubGlobal('window', { sessionStorage });
  return sessionStorage;
}

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('same-tab pilot review', () => {
  it('recovers the same validated request and plan after a reload', async () => {
    installStorage();
    const store = await import('@/lib/pilot-review');
    expect(store.readPilotReview()).toBeNull();
    expect(store.storePilotReview(review)).toBe(true);
    const initial = store.readPilotReview();
    expect(initial).toEqual(review);
    expect(store.readPilotReview()).toBe(initial);

    vi.resetModules();
    const reloaded = await import('@/lib/pilot-review');
    expect(reloaded.readPilotReview()).toEqual(review);

    installStorage();
    vi.resetModules();
    expect((await import('@/lib/pilot-review')).readPilotReview()).toBeNull();
  });

  it('retains the request when the service returned no fitting plan', async () => {
    installStorage();
    const { readPilotReview, storePilotReview } = await import('@/lib/pilot-review');
    const noFit = { ...review, plan: null, token: null };
    expect(storePilotReview(noFit)).toBe(true);
    expect(readPilotReview()).toEqual(noFit);
  });

  it.each([
    '{',
    '{"input":{"date":"2026-12-17"}}',
    JSON.stringify({ ...review, token: null }),
    JSON.stringify({ ...review, period: 'other' }),
    JSON.stringify({ ...review, plan: { ...review.plan, adult_count: 1 } }),
    JSON.stringify({ ...review, plan: { ...review.plan, source_url: 'javascript:alert(1)' } }),
  ])('returns no result for corrupted storage', async (value) => {
    const storage = installStorage();
    storage.getItem.mockReturnValue(value);
    expect((await import('@/lib/pilot-review')).readPilotReview()).toBeNull();
  });

  it('uses the in-memory review when a write fails over an older stored review', async () => {
    const storage = installStorage();
    const { readPilotReview, storePilotReview } = await import('@/lib/pilot-review');
    expect(storePilotReview(review)).toBe(true);
    storage.setItem.mockImplementation(() => {
      throw new Error('Storage quota');
    });
    const updated = { ...review, plan: null, token: null, period: 'afternoon' } as const;
    expect(storePilotReview(updated)).toBe(true);
    expect(readPilotReview()).toEqual(updated);
    storage.getItem.mockImplementation(() => {
      throw new Error('Storage access');
    });
    expect(readPilotReview()).toEqual(updated);
  });

  it('clears an older review instead of keeping a mismatched preview', async () => {
    installStorage();
    const { readPilotReview, storePilotReview } = await import('@/lib/pilot-review');
    expect(storePilotReview(review)).toBe(true);
    expect(storePilotReview({ ...review, token: 'unexpected' })).toBe(false);
    expect(readPilotReview()).toBeNull();
  });

  it('clears the active review and its persisted copy when identity changes', async () => {
    installStorage();
    const store = await import('@/lib/pilot-review');
    expect(store.storePilotReview(review)).toBe(true);

    store.clearPilotReview();
    expect(store.readPilotReview()).toBeNull();

    vi.resetModules();
    expect((await import('@/lib/pilot-review')).readPilotReview()).toBeNull();
  });
});
