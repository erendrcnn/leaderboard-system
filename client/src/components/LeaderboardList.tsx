import { useAutoAnimate } from '@formkit/auto-animate/react';
import { LeaderboardRow } from './LeaderboardRow';
import type { LeaderboardEntry } from '../api/leaderboard';

interface LeaderboardListProps {
  entries: LeaderboardEntry[];
  selfRank?: number;
  rowHeight?: number;
  prizePoolCents?: number;
}

export function LeaderboardList({
  entries,
  selfRank,
  rowHeight = 64, // Default row height
  prizePoolCents,
}: LeaderboardListProps) {
  const [parent] = useAutoAnimate<HTMLDivElement>({ duration: 300, easing: 'ease-in-out' });

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar relative">
      <div ref={parent} className="flex flex-col w-full relative pb-4">
        {entries.map((entry) => (
          <LeaderboardRow
            key={entry.playerId}
            entry={entry}
            isSelf={entry.rank === selfRank}
            prizePoolCents={prizePoolCents}
            style={{ height: rowHeight }}
          />
        ))}
      </div>
    </div>
  );
}
