// AI-assisted (Cursor): component test for the reusable LeaderboardRow.
// Human fix: score assertion uses a locale-agnostic regex because jsdom's
// toLocaleString() output depends on the ICU build bundled with Node.
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LeaderboardRow } from './LeaderboardRow';

describe('LeaderboardRow', () => {
  const entry = { playerId: 'player42', score: 12345, rank: 7 };

  it('renders rank, player name, and formatted score', () => {
    render(<LeaderboardRow entry={entry} />);
    // Rank 7 has no medal emoji, so it renders as "#7"
    expect(screen.getByText('#7')).toBeInTheDocument();
    expect(screen.getByText('player42')).toBeInTheDocument();
    // toLocaleString() may use ',' or '.' as thousand separator depending on ICU locale.
    // Match the score cell value numerically instead of relying on formatting.
    const scoreCell = screen.getByRole('cell', { name: /12[.,]?345/ });
    expect(scoreCell).toBeInTheDocument();
  });

  it('applies the self-row class when isSelf is true', () => {
    render(<LeaderboardRow entry={entry} isSelf />);
    const row = screen.getByTestId('leaderboard-row');
    expect(row.className).toContain('lb-row--self');
  });

  it('does not apply the self-row class for a normal row', () => {
    render(<LeaderboardRow entry={entry} />);
    const row = screen.getByTestId('leaderboard-row');
    expect(row.className).not.toContain('lb-row--self');
  });

  it('renders medal emoji for top-3 ranks', () => {
    const gold = { playerId: 'p1', score: 999, rank: 1 };
    render(<LeaderboardRow entry={gold} />);
    expect(screen.getByText('🥇')).toBeInTheDocument();
  });
});
