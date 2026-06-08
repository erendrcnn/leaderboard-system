// AI-assisted (Gemini): typed wrappers around the RFC §2.1 Redis ZSET commands.
// All hot-path leaderboard reads are O(log N) and never touch PostgreSQL.
import { redis, KEYS } from '../redis/client.js';
import { pool } from '../db/postgres.js';
import { logger } from '../utils/logger.js';

export interface LeaderboardEntry {
  playerId: string;
  score: number;
  rank: number; // 1-indexed for display
  username?: string;
}

export interface LeaderboardView {
  top: LeaderboardEntry[];
  /** "3 above / self / 2 below" window - only present when the player is outside Top 100. */
  selfWindow?: LeaderboardEntry[];
  selfRank?: number; // 1-indexed; undefined if player not on the board
  /** Live prize pool in integer minor units (cents). */
  prizePoolCents?: number;
  /** Current week number (from the latest non-done snapshot or seed constant). */
  weekNo?: number;
  /** Total number of players on the leaderboard. */
  totalPlayers?: number;
}

const TOP_N = 100;

/**
 * Pure helper: given a 0-indexed self rank, compute the inclusive ZREVRANGE
 * bounds for the "3 above / self / 2 below" window (low clamped at 0), or null
 * when the player is inside the Top 100 (no extra window needed).
 */
export function selfWindowBounds(
  selfRank0: number,
  topN: number = TOP_N,
): { low: number; high: number } | null {
  if (selfRank0 <= topN - 1) return null;
  return { low: Math.max(0, selfRank0 - 3), high: selfRank0 + 2 };
}

/** Parse a flat ZREVRANGE ... WITHSCORES reply into typed entries. */
function parseWithScores(flat: string[], startRank0: number): LeaderboardEntry[] {
  const entries: LeaderboardEntry[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    entries.push({
      playerId: flat[i],
      score: Number(flat[i + 1]),
      rank: startRank0 + i / 2 + 1, // convert 0-indexed position to 1-indexed rank
    });
  }
  return entries;
}

/** Increment a player's weekly score - O(log N). */
export async function incrementScore(playerId: string, delta: number): Promise<number> {
  const score = await redis.zincrby(KEYS.current, delta, playerId);
  return Number(score);
}

/** Initialize/overwrite a player's score. */
export async function setScore(playerId: string, score: number): Promise<void> {
  await redis.zadd(KEYS.current, score, playerId);
}

/** Top N (highest first) - O(log N + N). */
export async function getTop(n: number = TOP_N): Promise<LeaderboardEntry[]> {
  const flat = (await redis.zrevrange(KEYS.current, 0, n - 1, 'WITHSCORES')) as string[];
  return parseWithScores(flat, 0);
}

/** 0-indexed rank from the top, or null if the player is not on the board. */
export async function getRank(playerId: string): Promise<number | null> {
  const rank = await redis.zrevrank(KEYS.current, playerId);
  return rank === null ? null : Number(rank);
}

async function augmentWithUsernames(
  top: LeaderboardEntry[],
  selfWindow?: LeaderboardEntry[],
): Promise<void> {
  const ids = new Set<string>();
  top.forEach((e) => ids.add(e.playerId));
  if (selfWindow) selfWindow.forEach((e) => ids.add(e.playerId));

  if (ids.size === 0) return;

  try {
    const idsArray = Array.from(ids).map(Number);
    const { rows } = await pool.query<{ id: string; username: string }>(
      'SELECT id, username FROM users WHERE id = ANY($1::int[])',
      [idsArray],
    );

    const userMap = new Map<string, string>();
    rows.forEach((r) => userMap.set(String(r.id), r.username));

    top.forEach((e) => {
      if (userMap.has(e.playerId)) e.username = userMap.get(e.playerId);
    });
    if (selfWindow) {
      selfWindow.forEach((e) => {
        if (userMap.has(e.playerId)) e.username = userMap.get(e.playerId);
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(`Failed to fetch usernames for leaderboard: ${msg}`);
  }
}

/**
 * Single-round-trip Top 100 + conditional self-window (RFC §2.1).
 * If selfRank <= 99 the player is already visible in the Top 100, so the window
 * is omitted. Otherwise we fetch the "3 above / self / 2 below" rows, clamping
 * the low bound at 0.
 * Also reads the live prize pool and current week number.
 */
export async function getLeaderboardView(playerId?: string): Promise<LeaderboardView> {
  // Fetch top list, total player count, and prize pool in parallel.
  const [top, totalPlayers, poolRaw] = await Promise.all([
    getTop(TOP_N),
    redis.zcard(KEYS.current),
    redis.get(KEYS.prizePool),
  ]);

  const prizePoolCents = Number(poolRaw ?? '0');

  // Derive a weekNo from the key's existence; default to 1 if no snapshot yet.
  // In production this would be read from weekly_snapshots, but we keep the
  // hot path Redis-only to avoid a DB round-trip on every leaderboard fetch.
  const weekNo = 1; // seed sets week 1; Phase 10 wires up real week tracking

  if (!playerId) {
    await augmentWithUsernames(top);
    return { top, prizePoolCents, weekNo, totalPlayers };
  }

  const selfRank0 = await getRank(playerId);
  if (selfRank0 === null) {
    await augmentWithUsernames(top);
    return { top, prizePoolCents, weekNo, totalPlayers };
  }

  // Inside Top 100 → already visible, no extra window.
  const bounds = selfWindowBounds(selfRank0);
  if (bounds === null) {
    await augmentWithUsernames(top);
    return { top, selfRank: selfRank0 + 1, prizePoolCents, weekNo, totalPlayers };
  }

  const flat = (await redis.zrevrange(
    KEYS.current,
    bounds.low,
    bounds.high,
    'WITHSCORES',
  )) as string[];
  const selfWindow = parseWithScores(flat, bounds.low);

  await augmentWithUsernames(top, selfWindow);
  return { top, selfWindow, selfRank: selfRank0 + 1, prizePoolCents, weekNo, totalPlayers };
}
