'use client';

let inFlight: Promise<void> | undefined;

async function bootstrap() {
  const request = () =>
    fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    });

  let response = await request();
  if (response.status === 401) response = await request();
  if (!response.ok) throw new Error('GUEST_SESSION_BOOTSTRAP_FAILED');
}

export function ensureGuestSession() {
  return (inFlight ??= bootstrap().finally(() => {
    inFlight = undefined;
  }));
}
