// AI-assisted (Claude): the leaderboard page. Renders the instant-load Top 100
// and appends a "3 above / self / 2 below" window when the user is outside it.
// Enhanced: podium showcase (top 3 cards rendered in 2-1-3 visual order),
// prizePoolCents threaded to rows for payout hints.
import { useUiStore } from '../store/uiStore';
import { useLeaderboard } from '../hooks/useLeaderboard';
import { LeaderboardHeader } from '../components/LeaderboardHeader';
import { LeaderboardList } from '../components/LeaderboardList';
import { LeaderboardRow } from '../components/LeaderboardRow';
import { SelfRankDivider } from '../components/SelfRankDivider';
import { PodiumCard } from '../components/PodiumCard';

export function LeaderboardPage() {
  const currentUserId = useUiStore((s) => s.currentUserId);
  const setCurrentUserId = useUiStore((s) => s.setCurrentUserId);

  // For demo purposes the "self" id is selected via an input rather than a login.
  const { data, isLoading, isError } = useLeaderboard(currentUserId);

  const outsideTop100 = data?.selfWindow && data.selfWindow.length > 0;
  const top3 = data?.top.slice(0, 3) ?? [];

  return (
    <main className="lb-page">
      {/* §4.1 - LeaderboardHeader: week number, prize pool, countdown */}
      <LeaderboardHeader weekNo={data?.weekNo} prizePoolCents={data?.prizePoolCents} />

      {/* ── Podium Top-3 Showcase (rendered in 2-1-3 visual order) ── */}
      {data && top3.length === 3 && (
        <div className="podium-showcase" role="region" aria-label="Top 3 players">
          <PodiumCard entry={top3[1]!} prizePoolCents={data.prizePoolCents} />
          <PodiumCard entry={top3[0]!} prizePoolCents={data.prizePoolCents} />
          <PodiumCard entry={top3[2]!} prizePoolCents={data.prizePoolCents} />
        </div>
      )}

      {/* Player-id picker (demo login stand-in) */}
      <div className="lb-self-picker glass">
        <label htmlFor="self">View as player:</label>
        <input
          id="self"
          value={currentUserId ?? ''}
          placeholder="Player ID…"
          onChange={(e) => setCurrentUserId(e.target.value || null)}
        />
      </div>

      {isLoading && <p className="lb-status">Loading…</p>}
      {isError && <p className="lb-status lb-status--error">Failed to load leaderboard.</p>}

      {/* §4.1 - Main Top 100 table */}
      {data && (
        <section className="lb-top" aria-label="Top 100 players">
          <div className="lb-row--head" role="row">
            <span className="lb-rank">Rank</span>
            <span>Player</span>
            <span style={{ textAlign: 'right' }}>Score</span>
          </div>
          <LeaderboardList
            entries={data.top}
            selfRank={data.selfRank}
            prizePoolCents={data.prizePoolCents}
          />
        </section>
      )}

      {/* §4.1 - SelfRankDivider + localized window for players outside Top 100 */}
      {outsideTop100 && (
        <section className="lb-self-window" aria-label="Your position">
          <SelfRankDivider />
          {data!.selfWindow!.map((entry) => (
            <LeaderboardRow
              key={entry.playerId}
              entry={entry}
              isSelf={entry.rank === data!.selfRank}
              prizePoolCents={data!.prizePoolCents}
            />
          ))}
        </section>
      )}
    </main>
  );
}
