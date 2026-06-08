// AI-assisted (Copilot): typed fetcher for the leaderboard + an SSE subscriber
// with a short-interval polling fallback (RFC §4.6).

export interface LeaderboardEntry {
  playerId: string;
  score: number;
  rank: number;
  username?: string;
}

export interface LeaderboardView {
  top: LeaderboardEntry[];
  selfWindow?: LeaderboardEntry[];
  selfRank?: number;
  /** Current prize pool in integer minor units (cents). */
  prizePoolCents?: number;
  /** Current week number. */
  weekNo?: number;
  /** Total players on the leaderboard. */
  totalPlayers?: number;
}

const BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '') || '';

export async function fetchLeaderboard(
  playerId?: string | null,
  accessToken?: string,
): Promise<LeaderboardView> {
  const path = playerId ? `/leaderboard/top?playerId=${playerId}` : '/leaderboard/top';
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    throw new Error(`leaderboard fetch failed: ${res.status}`);
  }
  return (await res.json()) as LeaderboardView;
}

/**
 * Subscribe to live deltas via SSE. Returns an unsubscribe function. If SSE is
 * unavailable (no EventSource / connection error), the caller's polling keeps
 * the UI fresh, so this is best-effort.
 */
export function subscribeLeaderboard(onMessage: () => void): () => void {
  if (typeof EventSource === 'undefined') {
    return () => {};
  }
  const source = new EventSource(`${BASE_URL}/leaderboard/stream`);
  source.onmessage = () => onMessage();
  source.onerror = () => {
    // Let TanStack Query's polling fallback take over; close the broken stream.
    source.close();
  };
  return () => source.close();
}
