export const MAX_PILOT_IRR = 9_223_372_036_854_775_807n;

export function pilotIrrToToman(irr: bigint): string {
  const whole = irr / 10n;
  const remainder = irr % 10n;
  return remainder === 0n ? String(whole) : `${whole}.${remainder}`;
}

export function pilotTomanToIrr(toman: string): bigint | null {
  const match = /^(0|[1-9][0-9]{0,17})(?:\.([1-9]))?$/.exec(toman);
  if (!match || match[0] !== toman) return null;
  const irr = BigInt(match[1]) * 10n + BigInt(match[2] ?? '0');
  return irr <= MAX_PILOT_IRR ? irr : null;
}
