// LeaderboardHeader - displays the current week number, live prize pool,
// and a countdown to the next weekly reset (RFC §4.1).
import { memo, useEffect, useState, useMemo } from 'react';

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

function getWeekDateRange(): string {
  const now = new Date();
  const dayOfWeek = now.getUTCDay();

  const daysUntilSunday = dayOfWeek === 0 ? 7 : 7 - dayOfWeek;
  const end = new Date(now);
  end.setUTCDate(now.getUTCDate() + daysUntilSunday);

  const start = new Date(end);
  start.setUTCDate(end.getUTCDate() - 7);

  const formatOpts: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  };
  return `${start.toLocaleDateString('en-US', formatOpts)} - ${end.toLocaleDateString('en-US', formatOpts)}`;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00:00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function LeaderboardHeaderBase() {
  const [remaining, setRemaining] = useState(() => msUntilReset());
  const dateRange = useMemo(() => getWeekDateRange(), []);

  useEffect(() => {
    const id = setInterval(() => setRemaining(msUntilReset()), 50);
    return () => clearInterval(id);
  }, []);

  const timeString = formatCountdown(remaining);
  const msPart = String(Math.floor((remaining % 1000) / 10)).padStart(2, '0');

  return (
    <header className="bg-surface-container-lowest/80 backdrop-blur-md border-b border-outline-variant/10 z-20 shrink-0 sticky top-0">
      <div className="max-w-container-max mx-auto px-gutter py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-primary text-3xl">leaderboard</span>
          <div>
            <p className="font-label-mono text-label-mono text-on-surface-variant">
              Global Top 100 Leaderboard
            </p>
          </div>
        </div>
        <div className="text-right hidden sm:block">
          <div className="font-label-mono text-label-mono text-on-surface-variant uppercase mb-1 flex items-center justify-end gap-2">
            Season Ends In
            <span className="bg-surface-container-high px-2 py-0.5 rounded text-primary/80 normal-case tracking-normal text-[10px]">
              {dateRange}
            </span>
          </div>
          <div className="font-title-md text-title-md text-on-surface font-mono tracking-widest text-secondary">
            {timeString}:<span className="animate-timer-pulse text-tertiary">{msPart}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export const LeaderboardHeader = memo(LeaderboardHeaderBase);
