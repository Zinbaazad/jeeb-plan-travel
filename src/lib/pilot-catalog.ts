import 'server-only';
import { open } from 'node:fs/promises';
import { getWebEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';
import type { PilotInput } from '@/lib/validations/pilot';
import { parsePilotCatalog, publicPilotPlaces } from '@/services/pilot/catalog';
import { choosePilotPlan } from '@/services/pilot/planner';

const maxCatalogBytes = 2 * 1024 * 1024;

async function reviewedPlaces(now: Date) {
  const { pilotCatalogPath, appEnv, appOrigin } = getWebEnv();
  if (!pilotCatalogPath) return [];
  try {
    const file = await open(pilotCatalogPath);
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > maxCatalogBytes) throw new Error('Invalid catalog file.');
      const buffer = Buffer.allocUnsafe(stat.size + 1);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      if (bytesRead !== stat.size) throw new Error('Catalog changed during reading.');
      const data: unknown = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead)),
      );
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(appOrigin).hostname);
      return parsePilotCatalog(data, loopback ? appEnv : 'production', now);
    } finally {
      await file.close();
    }
  } catch {
    throw new HttpError('UNAVAILABLE');
  }
}

export async function listPilotPlaces() {
  return publicPilotPlaces(await reviewedPlaces(new Date()));
}

export async function findPilotPlan(input: PilotInput) {
  const now = new Date();
  return choosePilotPlan(input, await reviewedPlaces(now), now);
}
