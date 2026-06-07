// AI-assisted (Claude): RFC §3.2 prize-distribution formula.
// Human override: AI initially computed in floats; switched to INTEGER MINOR UNITS
//                 (cents) with largest-remainder reconciliation, allocating the
//                 leftover to rank 1, so Σ payouts === pool to the cent.

export const SIGMA_W = 4753; // Σ_{r=4}^{100} (101 − r) = Σ_{k=1}^{97} k = 97·98/2

export interface Payout {
  rank: number; // 1..100
  amount: number; // minor units (cents)
}

/**
 * Distribute a prize pool `poolCents` (integer minor units) across up to 100 ranks.
 * - 1st = 20%, 2nd = 15%, 3rd = 10%
 * - ranks 4..100 split the remaining 55% via inverse-rank weights w(r) = (101 − r)
 * - largest-remainder method reconciles rounding; leftover cents go to rank 1.
 *
 * `filledRanks` lets the seed/snapshot pass fewer than 100 players; only the
 * present ranks are paid and the full pool is still conserved across them.
 */
export function computePayouts(poolCents: number, filledRanks = 100): Payout[] {
  if (poolCents <= 0 || filledRanks <= 0) return [];
  const n = Math.min(filledRanks, 100);

  // Exact (un-rounded) target shares in cents.
  const targets: number[] = new Array(n).fill(0);

  // Fixed top three (only those that exist).
  if (n >= 1) targets[0] = 0.2 * poolCents;
  if (n >= 2) targets[1] = 0.15 * poolCents;
  if (n >= 3) targets[2] = 0.1 * poolCents;

  // Remaining 55% proportionally across ranks 4..n by inverse-rank weight.
  const remaining = 0.55 * poolCents;
  for (let rank = 4; rank <= n; rank++) {
    const weight = 101 - rank;
    targets[rank - 1] = (remaining * weight) / SIGMA_W;
  }

  // If fewer than 4 ranks exist, fold the unallocated remainder into the targets
  // proportionally to the fixed top-three so the pool is still fully distributed.
  if (n < 4) {
    const allocated = targets.reduce((s, t) => s + t, 0);
    const leftover = poolCents - allocated;
    targets[0] += leftover; // simplest conservation rule for the degenerate case
  }

  // Floor each target, track remainders for largest-remainder reconciliation.
  const floors = targets.map((t) => Math.floor(t));
  const remainders = targets.map((t, i) => ({ i, frac: t - floors[i] }));
  const distributed = floors.reduce((s, f) => s + f, 0);
  let leftover = poolCents - distributed;

  // Hand out the leftover cents to the largest fractional remainders first.
  remainders.sort((a, b) => b.frac - a.frac);
  let idx = 0;
  while (leftover > 0 && remainders.length > 0) {
    floors[remainders[idx % remainders.length].i] += 1;
    leftover -= 1;
    idx += 1;
  }

  // Any residual (e.g., negative rounding edge) is absorbed by rank 1 so Σ === pool.
  const finalSum = floors.reduce((s, f) => s + f, 0);
  if (finalSum !== poolCents) {
    floors[0] += poolCents - finalSum;
  }

  return floors.map((amount, i) => ({ rank: i + 1, amount }));
}
