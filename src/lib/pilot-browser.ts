'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PilotPlace, PilotPlan } from '@/lib/validations/pilot';

export type SavedPilotPlan = PilotPlan & { id: string };

export class PilotRequestError extends Error {
  constructor(readonly status: number) {
    super('PILOT_REQUEST_FAILED');
  }
}

export async function pilotRequest(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: 'no-store', credentials: 'same-origin' });
  if (!response.ok) throw new PilotRequestError(response.status);
  return response;
}

export async function postPilot<T>(url: string, body: unknown): Promise<T> {
  const response = await pilotRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await response.json()) as T;
}

export async function loadPilotPlaces(signal: AbortSignal) {
  const response = await pilotRequest('/api/pilot/places', { signal });
  return ((await response.json()) as { places: PilotPlace[] }).places;
}

export async function loadSavedPilotPlans(signal: AbortSignal) {
  try {
    const response = await pilotRequest('/api/pilot/saved', { signal });
    return ((await response.json()) as { plans: SavedPilotPlan[] }).plans;
  } catch (error) {
    if (error instanceof PilotRequestError && error.status === 401) return [];
    throw error;
  }
}

function subscribeOnline(update: () => void) {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

export function usePilotOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function usePilotList<T>(load: (signal: AbortSignal) => Promise<T[]>) {
  const [items, setItems] = useState<T[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const online = usePilotOnline();

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setItems(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, load]);

  function reload() {
    setFailed(false);
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  return { items, setItems, loading, failed, online, reload };
}
