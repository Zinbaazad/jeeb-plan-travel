import { expect, it } from 'vitest';
import { guestCookiePolicy } from '@/lib/guest-session';

it.each(['staging', 'production', 'development', 'test'] as const)(
  'requires a host-only secure cookie on HTTPS in %s',
  (appEnv) => {
    expect(guestCookiePolicy({ appEnv, appOrigin: 'https://app.example.test' })).toEqual({
      name: '__Host-jibplan_guest',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
  },
);

it.each(['http://127.0.0.1:3196', 'http://localhost:3000', 'http://[::1]:3000'])(
  'uses a separate HTTP test cookie at %s',
  (appOrigin) => {
    expect(guestCookiePolicy({ appEnv: 'test', appOrigin })).toEqual({
      name: 'jibplan_guest_dev',
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
  },
);

it('limits the local HTTP exception to loopback and local app modes', () => {
  expect(
    guestCookiePolicy({ appEnv: 'test', appOrigin: 'http://unsafe.example.test' }).secure,
  ).toBe(true);
  expect(guestCookiePolicy({ appEnv: 'production', appOrigin: 'http://localhost' }).secure).toBe(
    true,
  );
});
