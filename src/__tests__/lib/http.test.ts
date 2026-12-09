import { z } from 'zod';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceError } from '@/lib/errors';
import { HttpError, withHttpBoundary } from '@/lib/http';
import { logger } from '@/lib/logger';
import { t } from '@/lib/t';

vi.mock('@/lib/env', () => ({ getWebEnv: () => ({ appOrigin: 'https://app.example.test' }) }));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const request = (init?: RequestInit) => new Request('https://internal.example.test/api/test', init);

describe('shared HTTP boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['SESSION_REQUIRED', 401, 'http.sessionRequired'],
    ['FORBIDDEN', 403, 'http.forbidden'],
    ['NOT_FOUND', 404, 'http.notFound'],
    ['CONFLICT', 409, 'http.conflict'],
    ['INVALID_INPUT', 422, 'validation.invalid'],
    ['RATE_LIMITED', 429, 'http.rateLimited'],
    ['UNAVAILABLE', 503, 'http.unavailable'],
  ] as const)('maps %s to %d with a safe Persian error', async (code, status, messageKey) => {
    const handle = withHttpBoundary('private', () => {
      throw new HttpError(code);
    });
    const response = await handle(request({ headers: { 'X-Request-Id': 'client-id' } }), undefined);
    const correlationId = response.headers.get('X-Request-Id');

    expect(response.status).toBe(status);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(correlationId).toMatch(uuid);
    expect(await response.json()).toEqual({
      code,
      message: t(messageKey),
      field_errors: {},
      request_id: correlationId,
    });
  });

  it('uses the owner-miss code and redacts service details', async () => {
    const handle = withHttpBoundary('private', () => {
      throw new ServiceError('another-session-private-record', 'NOT_FOUND');
    });
    const response = await handle(request(), undefined);

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain('another-session-private-record');
  });

  it('maps input fields without returning rejected values', async () => {
    const handle = withHttpBoundary('private', () => {
      z.object({ limit: z.number({ error: 'invalid-private-input' }) }).parse({ limit: 'secret' });
      return Response.json({ accepted: true });
    });
    const response = await handle(request(), undefined);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: 'INVALID_INPUT',
      field_errors: { limit: [t('validation.invalid')] },
    });
  });

  it('redacts unexpected errors in both the response and logs', async () => {
    const handle = withHttpBoundary('public', () => {
      throw new Error('test-token-and-connection-url');
    });
    const response = await handle(request(), undefined);
    const correlationId = response.headers.get('X-Request-Id');

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      code: 'INTERNAL_ERROR',
      message: t('errors.unexpected'),
      field_errors: {},
      request_id: correlationId,
    });
    expect(logger.error).toHaveBeenCalledExactlyOnceWith(
      { request_id: correlationId, error_code: 'INTERNAL_ERROR' },
      'HTTP request failed',
    );
  });

  it('emits Retry-After when a rate limit has a known wait', async () => {
    const handle = withHttpBoundary('private', () => {
      throw new HttpError('RATE_LIMITED', { retryAfterSeconds: 17 });
    });

    expect((await handle(request(), undefined)).headers.get('Retry-After')).toBe('17');
  });

  it('keeps the successful request_id and sets a separate fresh correlation ID', async () => {
    const handle = withHttpBoundary('private', () =>
      Response.json({ request_id: 'plan-id' }, { headers: { 'Cache-Control': 'public' } }),
    );
    const first = await handle(request(), undefined);
    const second = await handle(request(), undefined);

    expect(first.headers.get('X-Request-Id')).toMatch(uuid);
    expect(first.headers.get('X-Request-Id')).not.toBe(second.headers.get('X-Request-Id'));
    expect(first.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await first.json()).toEqual({ request_id: 'plan-id' });
  });

  it('forces no-store if a response sets cookies, including on a public endpoint', async () => {
    const handle = withHttpBoundary('public', () => {
      const headers = new Headers({ 'Cache-Control': 'public, max-age=60' });
      headers.append('Set-Cookie', 'first=test; Path=/');
      headers.append('Set-Cookie', 'second=test; Path=/');
      return new Response(null, { status: 204, headers });
    });
    const response = await handle(request(), undefined);

    expect(response.status).toBe(204);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.getSetCookie()).toEqual(['first=test; Path=/', 'second=test; Path=/']);
  });

  it.each([undefined, 'null', 'https://evil.example.test', 'http://app.example.test'])(
    'rejects unsafe mutations with Origin %s before running the handler',
    async (origin) => {
      const handler = vi.fn(() => Response.json({ accepted: false }));
      const handle = withHttpBoundary('public', handler);
      const headers = new Headers({
        'X-Forwarded-Host': 'app.example.test',
        'X-Forwarded-Proto': 'https',
      });
      if (origin) headers.set('Origin', origin);
      const response = await handle(request({ method: 'POST', headers }), undefined);

      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: 'ORIGIN_FORBIDDEN' });
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it('accepts the configured Origin even when the internal URL has a different host', async () => {
    const handle = withHttpBoundary('private', () => new Response(null, { status: 204 }));
    const response = await handle(
      request({ method: 'DELETE', headers: { Origin: 'https://app.example.test' } }),
      undefined,
    );

    expect(response.status).toBe(204);
  });
});
