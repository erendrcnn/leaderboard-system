// AI-assisted (Copilot): a single memoized row reused for BOTH the Top 100 and
// the self-window (RFC §4.1) - single source of truth for row presentation.
// Enhanced: avatar initials bubble, payout hint for top 3 (RFC §3.2 formula).
import { memo, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LeaderboardEntry } from '../api/leaderboard';

export interface LeaderboardRowProps {
  entry: LeaderboardEntry;
  isSelf?: boolean;
  style?: CSSProperties;
  prizePoolCents?: number;
}

// Prize share percentages for top 3 (RFC §3.2)
const TOP3_SHARES = [0.2, 0.15, 0.1];

function formatPayoutHint(rank: number, prizePoolCents?: number): string | null {
  if (rank > 3 || prizePoolCents == null) return null;
  const share = TOP3_SHARES[rank - 1]!;
  const amount = (prizePoolCents / 100) * share;
  return `$${amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function getAvatarLetter(name?: string): string {
  return (name?.[0] ?? '?').toUpperCase();
}

const globalRankCache = new Map<string, number>();

function LeaderboardRowBase({ entry, isSelf = false, style, prizePoolCents }: LeaderboardRowProps) {
  const [animClass, setAnimClass] = useState('');

  useEffect(() => {
    const prevRank = globalRankCache.get(entry.playerId);

    if (prevRank !== undefined && entry.rank !== prevRank) {
      let nextClass = ' animate-rank-down';
      if (entry.rank < prevRank) {
        nextClass = entry.rank <= 3 ? ' animate-epic-up' : ' animate-rank-up';
      }

      globalRankCache.set(entry.playerId, entry.rank);

      const raf = requestAnimationFrame(() => {
        setAnimClass(nextClass);
      });
      const id = setTimeout(() => setAnimClass(''), 800);

      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(id);
      };
    } else {
      globalRankCache.set(entry.playerId, entry.rank);
      const raf = requestAnimationFrame(() => setAnimClass(''));
      return () => cancelAnimationFrame(raf);
    }
  }, [entry.rank, entry.playerId]);

  const podiumClass = entry.rank <= 3 ? ` lb-row--rank-${entry.rank}` : '';
  const selfClass = isSelf ? ' lb-row--self' : '';
  const medal = entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : null;
  const payoutHint = formatPayoutHint(entry.rank, prizePoolCents);

  return (
    <div
      className={`lb-row${selfClass}${podiumClass}${animClass}`}
      style={style}
      data-testid="leaderboard-row"
      role="row"
    >
      {/* Rank / Medal */}
      <span className="lb-rank" role="cell">
        {medal ?? `#${entry.rank}`}
      </span>

      {/* Name + Avatar */}
      <span className="lb-name-cell" role="cell">
        <span className="lb-avatar" aria-hidden="true">
          {getAvatarLetter(entry.username)}
        </span>
        <span className="lb-name">{entry.username ?? entry.playerId}</span>
      </span>

      {/* Score + payout hint */}
      <span className="lb-score-cell" role="cell">
        <span className="lb-score">{entry.score.toLocaleString()}</span>
        {payoutHint && (
          <span className="lb-payout-hint" title="Estimated prize payout">
            {payoutHint}
          </span>
        )}
      </span>
    </div>
  );
}

export const LeaderboardRow = memo(LeaderboardRowBase);
