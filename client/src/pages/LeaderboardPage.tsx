// AI-assisted (Claude): the leaderboard page. Renders the instant-load Top 100
// and appends a "3 above / self / 2 below" window when the user is outside it.
// Human addition: wired up LeaderboardHeader (weekNo, prizePool, countdown) and
//                 extracted SelfRankDivider as an independent component (RFC §4.1).
import { useUiStore } from '../store/uiStore';
import { useLeaderboard } from '../hooks/useLeaderboard';
import { LeaderboardHeader } from '../components/LeaderboardHeader';
import { LeaderboardList } from '../components/LeaderboardList';
import { LeaderboardRow } from '../components/LeaderboardRow';
import { SelfRankDivider } from '../components/SelfRankDivider';

export function LeaderboardPage() {
  const currentUserId = useUiStore((s) => s.currentUserId);
  const setCurrentUserId = useUiStore((s) => s.setCurrentUserId);

  // For demo purposes the "self" id is selected via an input rather than a login.
  const { data, isLoading, isError } = useLeaderboard(currentUserId);

  const outsideTop100 = data?.selfWindow && data.selfWindow.length > 0;

  return (
    <main className="lb-page">
      {/* §4.1 — LeaderboardHeader: week number, prize pool, countdown */}
      <LeaderboardHeader weekNo={data?.weekNo} prizePoolCents={data?.prizePoolCents} />

      {/* Player-id picker (demo login stand-in) */}
      <div className="lb-self-picker">
        <label htmlFor="self">View as player id:</label>
        <input
          id="self"
          value={currentUserId ?? ''}
          placeholder="e.g. 450"
          onChange={(e) => setCurrentUserId(e.target.value || null)}
        />
      </div>

      {isLoading && <p className="lb-status">Loading…</p>}
      {isError && <p className="lb-status lb-status--error">Failed to load leaderboard.</p>}

      {data && (
        <section className="lb-top glass">
          <div className="lb-row--head" role="row">
            <span className="lb-rank">Rank</span>
            <span className="lb-name">Player</span>
            <span className="lb-score">Score</span>
          </div>
          <LeaderboardList entries={data.top} selfRank={data.selfRank} />
        </section>
      )}

      {/* §4.1 — SelfRankDivider: independent component (was inline div) */}
      {outsideTop100 && (
        <section className="lb-self-window glass">
          <SelfRankDivider />
          {data!.selfWindow!.map((entry) => (
            <LeaderboardRow
              key={entry.playerId}
              entry={entry}
              isSelf={entry.rank === data!.selfRank}
            />
          ))}
        </section>
      )}
    </main>
  );
}
