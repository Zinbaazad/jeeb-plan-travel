import { describe, expect, it } from 'vitest';
import { isReadySchema } from '@/services/ops/readiness';

const required = ['0001_init', '0003_worker_heartbeat'];

describe('readiness schema compatibility', () => {
  it('accepts the minimum app schema and the pinned queue schema', () => {
    expect(isReadySchema(required, 48)).toBe(true);
  });

  it('accepts later additive app migrations regardless of ordering', () => {
    expect(isReadySchema(['0004_additive', ...required, '0002_guest_identity'], 48)).toBe(true);
  });

  it.each([[], ['0001_init'], ['0003_worker_heartbeat'], ['0004_additive']])(
    'rejects incomplete application migration history %j',
    (...migrations) => expect(isReadySchema(migrations, 48)).toBe(false),
  );

  it.each([null, 47, 49])('rejects incompatible queue schema %s', (version) => {
    expect(isReadySchema(required, version)).toBe(false);
  });
});
