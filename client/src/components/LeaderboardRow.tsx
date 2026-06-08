import { memo, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LeaderboardEntry } from '../api/leaderboard';
import { CompactNumber } from './CompactNumber';

export interface LeaderboardRowProps {
  entry: LeaderboardEntry;
  isSelf?: boolean;
  style?: CSSProperties;
  prizePoolCents?: number;
}

const TOP3_SHARES = [0.2, 0.15, 0.1];

function formatPayoutHint(rank: number, prizePoolCents?: number): number | null {
  if (rank > 3 || prizePoolCents == null) return null;
  const share = TOP3_SHARES[rank - 1]!;
  return Math.floor((prizePoolCents / 100) * share);
}

function getAvatarLetter(name?: string): string {
  return (name?.[0] ?? '?').toUpperCase();
}

const globalRankCache = new Map<string, number>();

function LeaderboardRowBase({ entry, isSelf = false, style, prizePoolCents }: LeaderboardRowProps) {
  const [flashClass, setFlashClass] = useState('');

  useEffect(() => {
    const prevRank = globalRankCache.get(entry.playerId);

    // If the player was already ranked, and their rank changed
    if (prevRank !== undefined && prevRank !== entry.rank) {
      requestAnimationFrame(() => {
        if (entry.rank < prevRank) {
          // Rank UP -> Semi-transparent Green
          setFlashClass(
            'bg-green-500/30 shadow-[inset_0_0_20px_rgba(34,197,94,0.3)] transition-none z-20',
          );
        } else {
          // Rank DOWN -> Semi-transparent Red
          setFlashClass(
            'bg-red-500/30 shadow-[inset_0_0_20px_rgba(239,68,68,0.3)] transition-none z-20',
          );
        }
      });

      // Fade back to normal smoothly after a tiny delay to ensure the flash renders
      const timer = setTimeout(() => {
        setFlashClass('transition-all duration-1000 ease-out bg-transparent shadow-none z-auto');

        // Completely clear the class after fade finishes
        setTimeout(() => setFlashClass(''), 1000);
      }, 50);

      globalRankCache.set(entry.playerId, entry.rank);
      return () => clearTimeout(timer);
    } else {
      globalRankCache.set(entry.playerId, entry.rank);
    }
  }, [entry.rank, entry.playerId]);

  const animClass = 'animate-entrance';

  const payoutHint = formatPayoutHint(entry.rank, prizePoolCents);

  const zScore = (entry.score - 5000000) / 2500000;
  const hash = (entry.score * 17 + (entry.playerId ? entry.playerId.charCodeAt(0) : 0)) % 100;

  // Win Rate: Mean %50, StdDev %15
  const calcWinRate = 50 + zScore * 15;
  const winJitter = (hash / 100) * 4 - 2; // -2% ile +2% arası ufak organik sapma
  const finalWinRate = Math.min(99, Math.max(1, Math.round(calcWinRate + winJitter)));

  // K/D Ratio: Mean 1.00, StdDev 0.50
  const calcKd = 1.0 + zScore * 0.5;
  const kdJitter = (hash / 100) * 0.2 - 0.1; // -0.10 ile +0.10 arası sapma
  const finalKd = Math.max(0.05, calcKd + kdJitter).toFixed(2);

  const mockWinRate = finalWinRate + '%';
  const mockKd = finalKd;
  const name = entry.username ?? entry.playerId;

  const baseGridClass = `grid grid-cols-[55px_1fr_80px] sm:grid-cols-[60px_1fr_80px_80px_100px] gap-2 sm:gap-4 px-2 sm:px-4 items-center transition-all duration-300 w-full h-full relative ${flashClass}`;

  // Use a wrapper div to handle position absolute from react-window style
  return (
    <div style={style} role="row" className="box-border">
      {isSelf ? (
        <div
          className={`${baseGridClass} bg-primary/10 relative z-10 scale-[1.02] hover:scale-[1.03] cursor-pointer animate-user-glow`}
        >
          <div className="text-center font-label-mono text-primary font-bold sm:text-lg">
            {entry.rank}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full border border-primary overflow-hidden shrink-0 flex items-center justify-center bg-surface-container font-bold text-primary text-xs sm:text-sm">
              {getAvatarLetter(name)}
            </div>
            <span className="font-body-base text-primary font-bold truncate">
              {name} <span className="hidden sm:inline">(You)</span>
            </span>
          </div>
          <div className="text-right font-label-mono text-primary hidden sm:block">{mockKd}</div>
          <div className="text-right font-label-mono text-primary hidden sm:block">
            {mockWinRate}
          </div>
          <div className="text-right font-title-md font-bold text-primary">
            <CompactNumber value={entry.score} />
          </div>
        </div>
      ) : entry.rank === 1 ? (
        <div
          className={`${baseGridClass} border-b border-outline-variant/10 hover:bg-surface-container-high bg-surface-container-high/30 ${animClass}`}
        >
          <div className="flex justify-center">
            <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-yellow-300 to-tertiary flex items-center justify-center font-title-md font-bold text-on-tertiary-fixed shadow-[0_0_15px_rgba(250,188,78,0.4)] text-xs sm:text-base">
              1
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-6 h-6 sm:w-10 sm:h-10 rounded border border-tertiary/50 bg-surface-container flex items-center justify-center text-tertiary font-bold shrink-0 text-xs sm:text-base">
              {getAvatarLetter(name)}
            </div>
            <span className="font-title-md font-bold text-tertiary truncate">{name}</span>
          </div>
          <div className="text-right font-label-mono text-on-surface hidden sm:block">{mockKd}</div>
          <div className="text-right font-label-mono text-tertiary hidden sm:block">
            {mockWinRate}
          </div>
          <div className="text-right font-title-md font-bold text-primary flex flex-col justify-center">
            <div className="leading-tight text-sm sm:text-base">
              <CompactNumber value={entry.score} />
            </div>
            {payoutHint !== null && (
              <div className="text-[9px] sm:text-[10px] text-tertiary/80 leading-tight">
                <CompactNumber value={payoutHint} currency />
              </div>
            )}
          </div>
        </div>
      ) : entry.rank === 2 ? (
        <div
          className={`${baseGridClass} border-b border-outline-variant/10 hover:bg-surface-container-high ${animClass}`}
        >
          <div className="flex justify-center">
            <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-gray-300 to-gray-500 flex items-center justify-center font-title-md font-bold text-surface-lowest shadow-[0_0_10px_rgba(156,163,175,0.3)] text-xs sm:text-base">
              2
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-6 h-6 sm:w-10 sm:h-10 rounded bg-surface-container flex items-center justify-center border border-outline-variant shrink-0 font-bold text-on-surface text-xs sm:text-base">
              {getAvatarLetter(name)}
            </div>
            <span className="font-title-md font-bold text-on-surface truncate">{name}</span>
          </div>
          <div className="text-right font-label-mono text-on-surface hidden sm:block">{mockKd}</div>
          <div className="text-right font-label-mono text-on-surface-variant hidden sm:block">
            {mockWinRate}
          </div>
          <div className="text-right font-title-md text-primary flex flex-col justify-center">
            <div className="leading-tight text-sm sm:text-base">
              <CompactNumber value={entry.score} />
            </div>
            {payoutHint !== null && (
              <div className="text-[9px] sm:text-[10px] text-on-surface-variant/80 leading-tight">
                <CompactNumber value={payoutHint} currency />
              </div>
            )}
          </div>
        </div>
      ) : entry.rank === 3 ? (
        <div
          className={`${baseGridClass} border-b border-outline-variant/10 hover:bg-surface-container-high ${animClass}`}
        >
          <div className="flex justify-center">
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-br from-amber-700 to-amber-900 flex items-center justify-center font-title-md font-bold text-on-surface shadow-[0_0_10px_rgba(180,83,9,0.3)] text-xs sm:text-sm">
              3
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-6 h-6 sm:w-8 sm:h-8 rounded bg-surface-container flex items-center justify-center border border-outline-variant shrink-0 font-bold text-on-surface text-xs sm:text-sm">
              {getAvatarLetter(name)}
            </div>
            <span className="font-title-md font-bold text-on-surface truncate">{name}</span>
          </div>
          <div className="text-right font-label-mono text-on-surface hidden sm:block">{mockKd}</div>
          <div className="text-right font-label-mono text-on-surface-variant hidden sm:block">
            {mockWinRate}
          </div>
          <div className="text-right font-title-md text-primary flex flex-col justify-center">
            <div className="leading-tight text-sm sm:text-base">
              <CompactNumber value={entry.score} />
            </div>
            {payoutHint !== null && (
              <div className="text-[9px] sm:text-[10px] text-on-surface-variant/80 leading-tight">
                <CompactNumber value={payoutHint} currency />
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`${baseGridClass} border-b border-outline-variant/5 hover:bg-surface-container-high ${animClass}`}
        >
          <div className="text-center font-label-mono text-on-surface-variant text-xs sm:text-sm">
            {entry.rank}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="font-body-base text-on-surface truncate text-sm sm:text-base">
              {name}
            </span>
          </div>
          <div className="text-right font-label-mono text-on-surface-variant hidden sm:block">
            {mockKd}
          </div>
          <div className="text-right font-label-mono text-on-surface-variant hidden sm:block">
            {mockWinRate}
          </div>
          <div className="text-right font-label-mono text-on-surface text-sm sm:text-base">
            <CompactNumber value={entry.score} />
          </div>
        </div>
      )}
    </div>
  );
}

export const LeaderboardRow = memo(LeaderboardRowBase);
