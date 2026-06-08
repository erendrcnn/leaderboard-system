import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LeaderboardRow } from './LeaderboardRow';

describe('LeaderboardRow', () => {
  const entry = { playerId: 'player42', score: 12345, rank: 7 };

  it('renders rank, player name, and formatted score', () => {
    render(<LeaderboardRow entry={entry} />);
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('player42')).toBeInTheDocument();
    expect(screen.getByText(/12[.,]?345/)).toBeInTheDocument();
  });

  it('applies the self-row styling when isSelf is true', () => {
    render(<LeaderboardRow entry={entry} isSelf />);
    const row = screen.getByRole('row');
    expect(row.innerHTML).toContain('bg-primary/10');
  });

  it('does not apply the self-row styling for a normal row', () => {
    render(<LeaderboardRow entry={entry} />);
    const row = screen.getByRole('row');
    expect(row.innerHTML).not.toContain('bg-primary/10');
  });

  it('renders correctly for top-3 ranks without crashing', () => {
    const gold = { playerId: 'p1', score: 999, rank: 1 };
    render(<LeaderboardRow entry={gold} />);
    expect(screen.getByText('1')).toBeInTheDocument();
  });
});
