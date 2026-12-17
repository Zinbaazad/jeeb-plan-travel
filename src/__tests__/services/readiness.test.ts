import { describe, expect, it } from 'vitest';
import { isReadySchema } from '@/services/ops/readiness';

const required = [
  '0001_init',
  '0002_guest_identity',
  '0003_worker_heartbeat',
  '0004_request_limits',
  '0005_admin_identity',
  '0006_saved_pilot_plans',
  '0007_pilot_accounts',
];

describe('readiness schema compatibility', () => {
  it('accepts the minimum app schema and the pinned queue schema', () => {
    expect(isReadySchema(required, 48)).toBe(true);
  });

  it('accepts later additive app migrations regardless of ordering', () => {
    expect(isReadySchema(['0008_additive', ...required.toReversed()], 48)).toBe(true);
  });

  it.each(required)('rejects a deployment missing %s', (missing) => {
    expect(
      isReadySchema(
        required.filter((migration) => migration !== missing),
        48,
      ),
    ).toBe(false);
  });

  it.each([null, 47, 49])('rejects incompatible queue schema %s', (version) => {
    expect(isReadySchema(required, version)).toBe(false);
  });
});
