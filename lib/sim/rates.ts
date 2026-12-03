import type { CurvePoint } from './types.ts';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const YEAR = 365 * DAY;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Spread of a curve at a lent share. Points are joined by straight lines. */
export function spreadAt(curve: CurvePoint[], share: number): number {
  const s = clamp01(share);
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (s <= b.share) {
      if (b.share === a.share) return b.spread;
      return a.spread + ((b.spread - a.spread) * (s - a.share)) / (b.share - a.share);
    }
  }
  return curve[curve.length - 1].spread;
}

/** Average height of the curve between two lent shares. This is a loan's spread. */
export function avgSpread(curve: CurvePoint[], from: number, to: number): number {
  const a = clamp01(from);
  const b = clamp01(to);
  if (b - a < 1e-12) return spreadAt(curve, a);
  const cuts = [a, ...curve.map((p) => p.share).filter((x) => x > a && x < b), b];
  let area = 0;
  for (let i = 1; i < cuts.length; i++) {
    area += ((spreadAt(curve, cuts[i - 1]) + spreadAt(curve, cuts[i])) / 2) * (cuts[i] - cuts[i - 1]);
  }
  return area / (b - a);
}

/** Largest lent share whose spread is at or under a target, or -1 when even an empty Vault is above it. */
export function shareAtSpread(curve: CurvePoint[], target: number): number {
  if (target < curve[0].spread - 1e-12) return -1;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (target >= b.spread - 1e-12) continue;
    return a.share + ((target - a.spread) / (b.spread - a.spread)) * (b.share - a.share);
  }
  return 1;
}

/** Simple interest on a 365-day year. */
export function interest(principal: number, rate: number, ms: number): number {
  return (principal * rate * ms) / YEAR;
}
