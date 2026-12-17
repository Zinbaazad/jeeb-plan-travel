import 'server-only';
import { randomUUID } from 'node:crypto';
import { ZodError } from 'zod';
import { getWebEnv } from '@/lib/env';
import { ServiceError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { t, type MessageKey } from '@/lib/t';

const errors = {
  SESSION_REQUIRED: [401, 'http.sessionRequired'],
  INVALID_CREDENTIALS: [401, 'http.invalidCredentials'],
  FORBIDDEN: [403, 'http.forbidden'],
  ORIGIN_FORBIDDEN: [403, 'http.originForbidden'],
  NOT_FOUND: [404, 'http.notFound'],
  CONFLICT: [409, 'http.conflict'],
  INVALID_INPUT: [422, 'validation.invalid'],
  RATE_LIMITED: [429, 'http.rateLimited'],
  UNAVAILABLE: [503, 'http.unavailable'],
  INTERNAL_ERROR: [500, 'errors.unexpected'],
} as const satisfies Record<string, readonly [number, MessageKey]>;

type HttpErrorCode = keyof typeof errors;

export class HttpError extends Error {
  constructor(
    readonly code: HttpErrorCode,
    readonly details: { fieldErrors?: Record<string, string[]>; retryAfterSeconds?: number } = {},
  ) {
    super(code);
    this.name = 'HttpError';
  }
}

function fromError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof ZodError) {
    const fieldErrors = Object.fromEntries(
      error.issues
        .filter((issue) => issue.path.length > 0)
        .map((issue) => [issue.path.map(String).join('.'), [t('validation.invalid')]]),
    );
    return new HttpError('INVALID_INPUT', { fieldErrors });
  }
  if (error instanceof ServiceError && Object.hasOwn(errors, error.code)) {
    return new HttpError(error.code as HttpErrorCode);
  }
  return new HttpError('INTERNAL_ERROR');
}

function errorResponse(error: HttpError, requestId: string): Response {
  const [status, messageKey] = errors[error.code];
  const { fieldErrors = {}, retryAfterSeconds } = error.details;
  const headers = new Headers();
  if (
    retryAfterSeconds !== undefined &&
    Number.isSafeInteger(retryAfterSeconds) &&
    retryAfterSeconds >= 0
  ) {
    headers.set('Retry-After', String(retryAfterSeconds));
  }
  if (error.code === 'INTERNAL_ERROR') {
    logger.error({ request_id: requestId, error_code: error.code }, 'HTTP request failed');
  }
  return Response.json(
    { code: error.code, message: t(messageKey), field_errors: fieldErrors, request_id: requestId },
    { status, headers },
  );
}

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function verifyMutationOrigin(request: Request) {
  if (safeMethods.has(request.method)) return;
  const allowedOrigin = new URL(getWebEnv().appOrigin).origin;
  if (request.headers.get('Origin') !== allowedOrigin) throw new HttpError('ORIGIN_FORBIDDEN');
}

function finalizeResponse(
  response: Response,
  requestId: string,
  privateResponse: boolean,
): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Request-Id', requestId);
  if (privateResponse || headers.has('Set-Cookie')) {
    headers.set('Cache-Control', 'private, no-store');
  } else if (!headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Each handler must authorize its own access and delegate to the appropriate service. */
export function withHttpBoundary<Context>(
  visibility: 'public' | 'private',
  handle: (
    request: Request,
    context: Context,
    correlationId: string,
  ) => Response | Promise<Response>,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    const requestId = randomUUID();
    try {
      verifyMutationOrigin(request);
      const response = await handle(request, context, requestId);
      return finalizeResponse(response, requestId, visibility === 'private');
    } catch (error) {
      return finalizeResponse(errorResponse(fromError(error), requestId), requestId, true);
    }
  };
}
