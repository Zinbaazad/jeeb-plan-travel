import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const headerVariants: Record<string, string>[] = [{}, { Cookie: `session=${'f'.repeat(64)}` }];

for (const headers of headerVariants) {
  const credential = headers.Cookie ? 'with a legacy cookie' : 'without a cookie';
  test(`product has no legacy routes ${credential}`, async ({ request }) => {
    for (const path of ['/login', '/login/example', '/admin/users', '/admin/users/example']) {
      const response = await request.get(path, { headers, maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
      expect(response.headers().location, path).toBeUndefined();
    }
  });
}
