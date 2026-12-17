import { z } from 'zod';
import { t } from '@/lib/t';

export const pilotAccountCredentialsSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/, t('account.usernameInvalid'))
    .toLowerCase(),
  password: z.string().superRefine((password, ctx) => {
    if (
      !password.isWellFormed() ||
      password.length > 128 ||
      [...password].length < 15 ||
      new TextEncoder().encode(password).byteLength > 128
    ) {
      ctx.addIssue({ code: 'custom', message: t('account.passwordInvalid') });
    }
  }),
});

export type PilotAccountCredentials = z.infer<typeof pilotAccountCredentialsSchema>;
