import 'server-only';
import { createHash } from 'node:crypto';
import { getWebEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';
import { getPrisma } from '@/lib/prisma';
import type { PilotPlan } from '@/lib/validations/pilot';
import { consumeRateLimit } from '@/services/session/rate-limit';

const maxBodyBytes = 2048;

export async function readPilotJson(request: Request): Promise<unknown> {
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json' || !request.body) throw new HttpError('INVALID_INPUT');

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let json = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        throw new HttpError('INVALID_INPUT');
      }
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } catch {
    throw new HttpError('INVALID_INPUT');
  } finally {
    reader.releaseLock();
  }
}

export async function enforcePilotRateLimit(ownerId: string) {
  const decision = await consumeRateLimit(
    getPrisma(),
    getWebEnv().rateLimitSecret,
    { purpose: 'planner-submit', limit: 30, windowSeconds: 600 },
    { kind: 'session', value: ownerId },
  );
  if (!decision.allowed) {
    throw new HttpError('RATE_LIMITED', { retryAfterSeconds: decision.retryAfterSeconds });
  }
}

export function previewToken(ownerId: string, plan: PilotPlan): string {
  return createHash('sha256')
    .update(JSON.stringify([ownerId, plan]))
    .digest('hex');
}
