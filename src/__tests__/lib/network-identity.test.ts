import { expect, it } from 'vitest';
import { networkSubject } from '@/lib/network-identity';

const proof = 'p'.repeat(43);

it('uses one unverified subject when ingress has no configured trust', () => {
  const claimed = new Headers({
    'X-Forwarded-For': '203.0.113.6',
    'X-Jibplan-Client-IP': '203.0.113.7',
    'X-Jibplan-Ingress-Token': proof,
  });
  expect(networkSubject(claimed)).toEqual({ kind: 'unverified' });
  expect(networkSubject(new Headers())).toEqual(networkSubject(claimed));
});

it.each([
  {},
  { 'X-Jibplan-Client-IP': '203.0.113.7' },
  { 'X-Jibplan-Ingress-Token': 'fake-proof', 'X-Jibplan-Client-IP': '203.0.113.7' },
  { 'X-Jibplan-Ingress-Token': proof, 'X-Forwarded-For': '203.0.113.7' },
  { 'X-Jibplan-Ingress-Token': proof, 'X-Jibplan-Client-IP': '203.0.113.7, 203.0.113.8' },
  { 'X-Jibplan-Ingress-Token': proof, 'X-Jibplan-Client-IP': 'fe80::1%scope' },
] as Record<string, string>[])(
  'denies unverifiable or ambiguous ingress without a fallback bucket',
  (values) => {
    expect(networkSubject(new Headers(values), proof)).toBeNull();
  },
);

it.each([
  ['203.0.113.7', '203.0.113.7'],
  ['2001:0DB8:0000:0000:0000:0000:0000:0001', '2001:db8::1'],
  ['::ffff:203.0.113.7', '203.0.113.7'],
])('canonically derives the verified address %s', (supplied, canonical) => {
  const headers = new Headers({
    'X-Jibplan-Client-IP': supplied,
    'X-Jibplan-Ingress-Token': proof,
    'X-Forwarded-For': '192.0.2.10',
  });
  expect(networkSubject(headers, proof)).toEqual({ kind: 'network', value: canonical });
});
