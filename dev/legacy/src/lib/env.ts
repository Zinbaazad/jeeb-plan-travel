import 'server-only';
import { z } from 'zod';
import { requireLocalLegacy } from '../../environment.mjs';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const schema = z.object({
  SESSION_MAX_AGE_DAYS: z.coerce.number().int().positive().default(7),
  SKIP_AUTH: booleanString,
  PRISMA_LOG_QUERIES: booleanString,
});

let env: z.infer<typeof schema> | undefined;

export function getLegacyEnv() {
  if (env) return env;
  requireLocalLegacy();
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join('.'));
    throw new Error(`Invalid legacy environment variables: ${names.join(', ')}.`);
  }
  if (result.data.SKIP_AUTH && process.env.NODE_ENV === 'production') {
    throw new Error('SKIP_AUTH is allowed only in local development.');
  }
  return (env = result.data);
}
