import { expect, it } from 'vitest';
import { productCookiePolicy } from '@/lib/session-cookie';
import { pilotAccountCredentialsSchema } from '@/lib/validations/pilot-account';

it('canonicalizes only the ASCII username and keeps passwords exact', () => {
  const password = '  phrase with فضا  ';
  expect(pilotAccountCredentialsSchema.parse({ username: '  Jeeb.Plan_1 ', password })).toEqual({
    username: 'jeeb.plan_1',
    password,
  });
});

it('rejects short passwords, oversized UTF-8 passwords, non-ASCII usernames and extra fields', () => {
  const credentials = { username: 'jeeb', password: 'a safe sample password' };
  for (const input of [
    { ...credentials, username: 'جیب' },
    { ...credentials, password: 'short' },
    { ...credentials, password: '😀'.repeat(33) },
    { ...credentials, password: 'a'.repeat(15) + '\ud800' },
    { ...credentials, role: 'DATA_ADMIN' },
  ]) {
    expect(pilotAccountCredentialsSchema.safeParse(input).success).toBe(false);
  }
  expect(
    pilotAccountCredentialsSchema.safeParse({ ...credentials, password: '😀'.repeat(32) }).success,
  ).toBe(true);
});

it('sets an independent HTTPS host-only cookie for member sessions', () => {
  const config = { appEnv: 'production', appOrigin: 'https://example.invalid' } as const;
  expect(productCookiePolicy('member', config)).toEqual({
    name: '__Host-jibplan_member',
    secure: true,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
  expect(productCookiePolicy('guest', config).name).not.toBe(
    productCookiePolicy('member', config).name,
  );
  expect(productCookiePolicy('admin', config).name).not.toBe(
    productCookiePolicy('member', config).name,
  );
});
