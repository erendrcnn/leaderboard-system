// AI-assisted (Copilot): a single memoized row reused for BOTH the Top 100 and
// the self-window (RFC §4.1) — single source of truth for row presentation.
import { memo, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LeaderboardEntry } from '../api/leaderboard';

export interface LeaderboardRowProps {
  entry: LeaderboardEntry;
  isSelf?: boolean;
  style?: CSSProperties;
}

const globalRankCache = new Map<string, number>();

function LeaderboardRowBase({ entry, isSelf = false, style }: LeaderboardRowProps) {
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

  return (
    <div
      className={`lb-row${selfClass}${podiumClass}${animClass}`}
      style={style}
      data-testid="leaderboard-row"
      role="row"
    >
      <span className="lb-rank" role="cell">
        {medal ?? `#${entry.rank}`}
      </span>
      <span className="lb-name" role="cell">
        {entry.username ?? entry.playerId}
      </span>
      <span className="lb-score" role="cell">
        {entry.score.toLocaleString()}
      </span>
    </div>
  );
}

export const LeaderboardRow = memo(LeaderboardRowBase);
