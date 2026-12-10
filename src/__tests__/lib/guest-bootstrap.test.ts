import { afterEach, expect, it, vi } from 'vitest';
import { ensureGuestSession } from '@/lib/guest-bootstrap';

afterEach(() => vi.unstubAllGlobals());

it('shares a pending bootstrap and checks again after it completes', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);

  const first = ensureGuestSession();
  const second = ensureGuestSession();
  expect(first).toBe(second);
  await first;
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/session', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
  });

  await ensureGuestSession();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('retries one rejected cookie and allows a later user retry after failure', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);

  await expect(ensureGuestSession()).rejects.toThrow('GUEST_SESSION_BOOTSTRAP_FAILED');
  expect(fetch).toHaveBeenCalledTimes(2);
  await expect(ensureGuestSession()).resolves.toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(3);
});
