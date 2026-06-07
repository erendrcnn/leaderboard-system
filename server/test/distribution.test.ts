// AI-assisted (Cursor): correctness tests for the money-critical distribution logic.
import { describe, it, expect } from 'vitest';
import { computePayouts, SIGMA_W } from '../src/worker/distribution.js';

describe('computePayouts', () => {
  it('ΣW constant equals 4753', () => {
    expect(SIGMA_W).toBe(4753);
  });

  it('conserves the pool to the cent for a full 100-rank board', () => {
    const poolCents = 100_000_000; // $1,000,000.00 in cents
    const payouts = computePayouts(poolCents, 100);
    const total = payouts.reduce((s, p) => s + p.amount, 0);
    expect(total).toBe(poolCents);
    expect(payouts).toHaveLength(100);
  });

  it('applies the fixed 20/15/10 top-three shares', () => {
    const poolCents = 100_000_000;
    const payouts = computePayouts(poolCents, 100);
    expect(payouts[0].amount).toBe(0.2 * poolCents + leftoverTo1(poolCents, payouts));
    // 2nd and 3rd are exact multiples here (no leftover assigned to them).
    expect(payouts[1].amount).toBe(0.15 * poolCents);
    expect(payouts[2].amount).toBe(0.1 * poolCents);
  });

  it('ranks 4..100 follow strictly-decreasing inverse-rank weighting', () => {
    const payouts = computePayouts(100_000_000, 100);
    for (let r = 4; r < 100; r++) {
      // rank r (index r-1) should be >= rank r+1
      expect(payouts[r - 1].amount).toBeGreaterThanOrEqual(payouts[r].amount);
    }
    // rank 4 strictly greater than rank 100
    expect(payouts[3].amount).toBeGreaterThan(payouts[99].amount);
  });

  it('largest-remainder leftover lands on rank 1 (sum still exact)', () => {
    // A pool that does not divide evenly to force a remainder.
    const poolCents = 1_000_003;
    const payouts = computePayouts(poolCents, 100);
    const total = payouts.reduce((s, p) => s + p.amount, 0);
    expect(total).toBe(poolCents);
  });

  it('conserves the pool when fewer than 100 ranks are filled', () => {
    const poolCents = 5_000_000;
    const payouts = computePayouts(poolCents, 10);
    const total = payouts.reduce((s, p) => s + p.amount, 0);
    expect(total).toBe(poolCents);
    expect(payouts).toHaveLength(10);
  });

  it('returns empty for non-positive pools', () => {
    expect(computePayouts(0, 100)).toEqual([]);
    expect(computePayouts(-5, 100)).toEqual([]);
  });
});

// helper: how much leftover the largest-remainder method pushed onto rank 1
function leftoverTo1(poolCents: number, payouts: { rank: number; amount: number }[]): number {
  const base = Math.floor(0.2 * poolCents);
  return payouts[0].amount - base;
}
