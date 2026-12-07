import 'server-only';
import { writeSync } from 'node:fs';
import { z } from 'zod';
import { loadWebEnv, RuntimeEnvError } from '@/runtime/env';

let webEnv: ReturnType<typeof loadWebEnv> | undefined;

export function getWebEnv() {
  return (webEnv ??= loadWebEnv());
}

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const legacySchema = z.object({
  SESSION_MAX_AGE_DAYS: z.coerce.number().int().positive().default(7),
  SKIP_AUTH: booleanString,
  PRISMA_LOG_QUERIES: booleanString,
});

let legacyEnv: z.infer<typeof legacySchema> | undefined;

export function getLegacyEnv() {
  if (legacyEnv) return legacyEnv;

  const parsed = legacySchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join('.'));
    throw new RuntimeEnvError(`Invalid legacy environment variables: ${names.join(', ')}.`);
  }
  legacyEnv = parsed.data;
  return legacyEnv;
}

export function validateWebStartup() {
  try {
    const { appEnv, nodeEnv } = getWebEnv();
    if (
      getLegacyEnv().SKIP_AUTH &&
      (nodeEnv === 'production' || appEnv === 'staging' || appEnv === 'production')
    ) {
      throw new RuntimeEnvError('SKIP_AUTH is allowed only in local development and tests.');
    }
  } catch (error) {
    const message =
      error instanceof RuntimeEnvError ? error.message : 'Web startup configuration failed.';
    // Next can keep its listener open when the instrumentation hook throws.
    writeSync(process.stderr.fd, `${message}\n`);
    process.exit(1);
  }
}
