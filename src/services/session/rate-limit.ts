import { createHmac } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

export type RateLimitSubject =
  { kind: 'network' | 'session' | 'account'; value: string } | { kind: 'unverified' };

export type RateLimitPolicy = {
  purpose: 'guest-create' | 'admin-auth' | 'planner-submit' | 'member-register' | 'member-login';
  limit: number;
  windowSeconds: number;
};

type Decision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export async function consumeRateLimit(
  db: Pick<PrismaClient, '$queryRaw'>,
  secret: string,
  { purpose, limit, windowSeconds }: RateLimitPolicy,
  subject: RateLimitSubject,
): Promise<Decision> {
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 2_147_483_647 ||
    !Number.isInteger(windowSeconds) ||
    windowSeconds < 1 ||
    windowSeconds > 86_400
  ) {
    throw new Error('Invalid rate limit policy.');
  }
  const subjectKey = createHmac('sha256', secret)
    .update(JSON.stringify([purpose, subject.kind, 'value' in subject ? subject.value : null]))
    .digest('hex');

  // Use one database clock across replicas and persist a fresh digest for each window.
  const [result] = await db.$queryRaw<{ allowed: boolean; retryAfterSeconds: number }[]>`
    WITH bucket_window AS (
      SELECT to_timestamp(
        (floor(extract(epoch FROM statement_timestamp()) / ${windowSeconds}::int) + 1)
        * ${windowSeconds}::int
      ) AS expires_at
    ), pruned AS (
      DELETE FROM "request_limits"
      WHERE "bucket_key" IN (
        SELECT "bucket_key" FROM "request_limits"
        WHERE "expires_at" <= statement_timestamp()
        ORDER BY "expires_at", "bucket_key"
        LIMIT 32
        FOR UPDATE SKIP LOCKED
      )
    ), admitted AS (
      INSERT INTO "request_limits" ("bucket_key", "used", "expires_at")
      SELECT encode(sha256(convert_to(
        ${subjectKey}::text || ':' || extract(epoch FROM expires_at)::bigint::text, 'UTF8'
      )), 'hex'), 1, expires_at
      FROM bucket_window
      ON CONFLICT ("bucket_key") DO UPDATE SET "used" = "request_limits"."used" + 1
      WHERE "request_limits"."used" < ${limit}::int
      RETURNING "bucket_key"
    )
    SELECT EXISTS (SELECT 1 FROM admitted) AS allowed,
      greatest(1, ceil(extract(epoch FROM (expires_at - statement_timestamp()))))::int AS "retryAfterSeconds"
    FROM bucket_window
  `;

  return result.allowed
    ? { allowed: true }
    : {
        allowed: false,
        retryAfterSeconds: result.retryAfterSeconds,
      };
}
