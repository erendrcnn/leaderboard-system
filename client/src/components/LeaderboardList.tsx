import { useRef, useState, useEffect } from 'react';
import { List, type RowComponentProps } from 'react-window';
import { LeaderboardRow } from './LeaderboardRow';
import type { LeaderboardEntry } from '../api/leaderboard';

interface LeaderboardListProps {
  entries: LeaderboardEntry[];
  selfRank?: number;
  rowHeight?: number;
  prizePoolCents?: number;
}

interface RowProps {
  entries: LeaderboardEntry[];
  selfRank?: number;
  prizePoolCents?: number;
}

const Row = ({ index, style, entries, selfRank, prizePoolCents }: RowComponentProps<RowProps>) => {
  const entry = entries[index];
  if (!entry) return null;
  return (
    <LeaderboardRow
      entry={entry}
      isSelf={entry.rank === selfRank}
      style={style}
      prizePoolCents={prizePoolCents}
    />
  );
};

export function LeaderboardList({
  entries,
  selfRank,
  rowHeight = 52,
  prizePoolCents,
}: LeaderboardListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(600); // initial fallback

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) {
          setHeight(entry.contentRect.height);
        }
      }
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} style={{ flex: 1, height: '100%', minHeight: 0, width: '100%' }}>
      <List
        rowCount={entries.length}
        rowHeight={rowHeight}
        rowComponent={Row}
        rowProps={{ entries, selfRank, prizePoolCents }}
        style={{
          height: height,
          width: '100%',
        }}
      />
    </div>
  );
}
