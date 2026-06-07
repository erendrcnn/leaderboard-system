// LeaderboardHeader - displays the current week number, live prize pool,
// and a countdown to the next weekly reset (RFC §4.1).
// My addition: enhanced with dot separators, blinking countdown dot, and Top 100 stat.
import { memo, useEffect, useState } from 'react';

interface LeaderboardHeaderProps {
  weekNo?: number;
  prizePoolCents?: number; // integer minor units (cents)
}

/** Format integer cents as a dollar string with commas: 150075 → "$1,500.75" */
function formatPool(cents: number): string {
  return `$${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Milliseconds until the next Sunday 00:00 UTC (weekly reset target). */
function msUntilReset(): number {
  const now = new Date();
  const nextReset = new Date(now);
  const dayOfWeek = now.getUTCDay(); // 0=Sun … 6=Sat
  const daysUntilSunday = dayOfWeek === 0 ? 7 : 7 - dayOfWeek;
  nextReset.setUTCDate(now.getUTCDate() + daysUntilSunday);
  nextReset.setUTCHours(0, 0, 0, 0);
  return nextReset.getTime() - now.getTime();
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const d = Math.floor(totalSeconds / 86400);
  const h = Math.floor((totalSeconds % 86400) / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function LeaderboardHeaderBase({ weekNo, prizePoolCents }: LeaderboardHeaderProps) {
  const [remaining, setRemaining] = useState(() => msUntilReset());

  useEffect(() => {
    const id = setInterval(() => setRemaining(msUntilReset()), 1_000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="lb-header glass">
      <div className="lb-header__title">
        <span className="lb-header__title-icon">🏆</span>
        Weekly Leaderboard
      </div>
      <div className="lb-header__meta">
        {weekNo != null && (
          <span className="lb-header__stat">
            <span>Week</span>
            <span className="lb-header__stat-value">#{weekNo}</span>
          </span>
        )}

        {weekNo != null && <span className="lb-header__dot" aria-hidden="true" />}

        {prizePoolCents != null && (
          <span className="lb-header__stat">
            <span>Prize Pool</span>
            <span className="lb-header__stat-value lb-header__stat-value--pool">
              {formatPool(prizePoolCents)}
            </span>
          </span>
        )}

        <span className="lb-header__dot" aria-hidden="true" />

        <span className="lb-header__stat">
          <span>Top 100</span>
          <span className="lb-header__stat-value">Players</span>
        </span>

        <span className="lb-header__countdown" aria-label="Time until next weekly reset">
          <span className="lb-header__countdown-dot" aria-hidden="true" />
          {formatCountdown(remaining)}
        </span>
      </div>
    </header>
  );
}

export const LeaderboardHeader = memo(LeaderboardHeaderBase);
