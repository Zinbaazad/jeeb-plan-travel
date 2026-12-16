import { expect, test } from '@playwright/test';

test('pilot keeps public browsing separate from protected plan and save operations', async ({
  request,
  baseURL,
}) => {
  const catalog = await request.get('/api/pilot/places');
  expect(catalog.ok()).toBe(true);
  expect(catalog.headers()['set-cookie']).toBeUndefined();
  expect(Array.isArray((await catalog.json()).places)).toBe(true);

  const plan = await request.post('/api/pilot/plan', {
    headers: { Origin: baseURL! },
    data: {},
  });
  expect(plan.status()).toBe(401);
  expect(plan.headers()['cache-control']).toBe('private, no-store');
  expect((await request.get('/api/pilot/saved')).status()).toBe(401);
});

test('preview always uses backend evidence, and save stays with its guest', async ({
  context,
  playwright,
  baseURL,
}) => {
  const date = process.env.PILOT_FIXTURE_DATE;
  if (!date && process.env.CI) throw new Error('The CI pilot fixture date is missing.');
  test.skip(!date, 'Enable the explicit pilot fixture for this test.');
  const headers = { Origin: baseURL! };
  const owner = context.request;

  const start = () =>
    playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const other = await start();
  try {
    expect((await owner.post('/api/session', { headers })).status()).toBe(204);
    expect((await other.post('/api/session', { headers })).status()).toBe(204);
    const input = {
      date,
      start_time: '16:15',
      end_time: '17:30',
      adult_count: 2,
      budget_toman: '30000',
      place_id: 'fixture-park',
    };

    const insufficient = await owner.post('/api/pilot/plan', {
      headers,
      data: { ...input, budget_toman: '29999' },
    });
    expect(await insufficient.json()).toEqual({ plan: null, token: null });

    const preview = await owner.post('/api/pilot/plan', { headers, data: input });
    expect(preview.ok()).toBe(true);
    const { plan, token } = await preview.json();
    expect(plan).toMatchObject({ place_id: 'fixture-park', total_toman: '30000', adult_count: 2 });

    const tampered = await owner.post('/api/pilot/saved', {
      headers,
      data: { input: { ...input, start_time: '16:16' }, token },
    });
    expect(tampered.status()).toBe(409);
    expect(
      (await other.post('/api/pilot/saved', { headers, data: { input, token } })).status(),
    ).toBe(409);

    const result = await owner.post('/api/pilot/saved', { headers, data: { input, token } });
    expect(result.ok()).toBe(true);
    const { plan: saved } = await result.json();
    const duplicate = await owner.post('/api/pilot/saved', { headers, data: { input, token } });
    expect((await duplicate.json()).plan.id).toBe(saved.id);
    expect(await (await owner.get('/api/pilot/saved')).json()).toEqual({ plans: [saved] });
    expect(await (await other.get('/api/pilot/saved')).json()).toEqual({ plans: [] });
    expect((await other.delete('/api/pilot/saved/' + saved.id, { headers })).status()).toBe(404);
    expect((await owner.delete('/api/pilot/saved/' + saved.id, { headers })).status()).toBe(204);
  } finally {
    await other.dispose();
  }
});
