// PodiumCard - Visual showcase for top 3 players above the main list.
// Pure presentational, reuses the same LeaderboardEntry type.
import { memo } from 'react';
import type { LeaderboardEntry } from '../api/leaderboard';

interface PodiumCardProps {
  entry: LeaderboardEntry;
  prizePoolCents?: number;
}

const PRIZE_SHARES = [0.2, 0.15, 0.1];

const PODIUM_META = [
  {
    label: '1st Place',
    medal: '🥇',
    className: 'podium-card--gold',
    height: 'podium-card--tall',
  },
  {
    label: '2nd Place',
    medal: '🥈',
    className: 'podium-card--silver',
    height: 'podium-card--mid',
  },
  {
    label: '3rd Place',
    medal: '🥉',
    className: 'podium-card--bronze',
    height: 'podium-card--short',
  },
];

function formatPool(cents: number, share: number): string {
  const amount = (cents / 100) * share;
  return `$${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getAvatarLetter(name?: string): string {
  return (name?.[0] ?? '?').toUpperCase();
}

function PodiumCardBase({ entry, prizePoolCents }: PodiumCardProps) {
  const idx = entry.rank - 1;
  const meta = PODIUM_META[idx];
  if (!meta) return null;

  const payout = prizePoolCents != null ? formatPool(prizePoolCents, PRIZE_SHARES[idx]!) : null;

  return (
    <div className={`podium-card ${meta.className} ${meta.height}`}>
      <div className="podium-card__medal">{meta.medal}</div>
      <div className="podium-card__avatar">
        <span>{getAvatarLetter(entry.username)}</span>
      </div>
      <div className="podium-card__name">{entry.username ?? entry.playerId}</div>
      <div className="podium-card__score">{entry.score.toLocaleString()}</div>
      {payout && <div className="podium-card__payout">{payout}</div>}
      <div className="podium-card__label">{meta.label}</div>
    </div>
  );
}

export const PodiumCard = memo(PodiumCardBase);
