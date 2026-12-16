import { expect, it } from 'vitest';
import { currentSiteDestination } from '@/lib/navigation';

it.each([
  ['/', '/'],
  ['/explore', '/'],
  ['/items/tehran-place', '/'],
  ['/for-you', undefined],
  ['/planner', '/planner'],
  ['/plans/results/current', '/planner'],
  ['/plans/prior', '/planner'],
  ['/saved', '/saved'],
  ['/settings', undefined],
  ['/settings-old', undefined],
  ['/admin', undefined],
] as const)('maps %s to the primary navigation destination', (pathname, href) => {
  expect(currentSiteDestination(pathname)).toBe(href);
});
