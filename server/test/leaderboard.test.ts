// AI-assisted (Cursor): unit tests for the self-window clamping logic (RFC §2.1).
import { describe, it, expect } from 'vitest';
import { selfWindowBounds } from '../src/leaderboard/leaderboard.js';

describe('selfWindowBounds', () => {
  it('omits the window when the player is inside the Top 100 (rank <= 99)', () => {
    expect(selfWindowBounds(0)).toBeNull(); // rank 1
    expect(selfWindowBounds(99)).toBeNull(); // rank 100
  });

  it('produces a 6-row "3 above / self / 2 below" window outside the Top 100', () => {
    // selfRank0 = 150 → ranks 148..153 (0-indexed)
    expect(selfWindowBounds(150)).toEqual({ low: 147, high: 152 });
  });

  it('never returns a negative low bound', () => {
    // Just outside the top: selfRank0 = 100 → low would be 97, still >= 0
    expect(selfWindowBounds(100)).toEqual({ low: 97, high: 102 });
    // Force the clamp with a hypothetical small topN
    expect(selfWindowBounds(2, 1)).toEqual({ low: 0, high: 4 });
  });
});
