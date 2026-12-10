import { expect, it } from 'vitest';
import { adminCookiePolicy } from '@/lib/admin-session';
import { guestCookiePolicy } from '@/lib/guest-session';
import { SESSION_COOKIE } from '@/lib/session-cookie';

it.each(['staging', 'production', 'development', 'test'] as const)(
  'uses a separate host-only secure admin cookie over HTTPS in %s',
  (appEnv) => {
    const config = { appEnv, appOrigin: 'https://app.example.test' };
    expect(adminCookiePolicy(config)).toEqual({
      name: '__Host-jibplan_admin',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
    expect(adminCookiePolicy(config).name).not.toBe(guestCookiePolicy(config).name);
    expect(adminCookiePolicy(config).name).not.toBe(SESSION_COOKIE);
  },
);

it.each(['http://127.0.0.1:3196', 'http://localhost:3000', 'http://[::1]:3000'])(
  'allows only the separate admin development cookie for local HTTP at %s',
  (appOrigin) => {
    const config = { appEnv: 'test', appOrigin } as const;
    expect(adminCookiePolicy(config)).toMatchObject({ name: 'jibplan_admin_dev', secure: false });
    expect(adminCookiePolicy(config).name).not.toBe(guestCookiePolicy(config).name);
  },
);

it('requires a secure admin cookie for a non-loopback or deployed origin', () => {
  expect(adminCookiePolicy({ appEnv: 'test', appOrigin: 'http://other.example.test' }).secure).toBe(
    true,
  );
  expect(adminCookiePolicy({ appEnv: 'production', appOrigin: 'http://localhost' }).secure).toBe(
    true,
  );
});
