import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { getWebEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';
import { getPrisma } from '@/lib/prisma';
import {
  consumeRateLimit,
  type RateLimitPolicy,
  type RateLimitSubject,
} from '@/services/session/rate-limit';

function canonicalAddress(supplied: string | null) {
  if (!supplied || supplied.includes('%')) return null;
  const version = isIP(supplied);
  if (version === 4) return supplied;
  if (version !== 6) return null;

  const normalized = new URL(`http://[${supplied}]`).hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(normalized);
  if (!mapped) return normalized;

  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

const digest = (value: string) => createHash('sha256').update(value).digest();

export function networkSubject(headers: Headers, expectedToken?: string): RateLimitSubject | null {
  if (!expectedToken) return { kind: 'unverified' };

  const token = headers.get('X-Jibplan-Ingress-Token');
  if (!token || !timingSafeEqual(digest(token), digest(expectedToken))) return null;

  const address = canonicalAddress(headers.get('X-Jibplan-Client-IP'));
  return address ? { kind: 'network', value: address } : null;
}

export async function enforceNetworkRateLimit(headers: Headers, policy: RateLimitPolicy) {
  const { rateLimitSecret, trustedIngressToken } = getWebEnv();
  const subject = networkSubject(headers, trustedIngressToken);
  if (!subject) throw new HttpError('UNAVAILABLE');

  const decision = await consumeRateLimit(getPrisma(), rateLimitSecret, policy, subject);
  if (!decision.allowed) {
    throw new HttpError('RATE_LIMITED', { retryAfterSeconds: decision.retryAfterSeconds });
  }
}
