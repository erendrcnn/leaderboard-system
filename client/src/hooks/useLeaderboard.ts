// AI-assisted (Gemini): TanStack Query hook with SSE-driven invalidation and a
// short-interval polling fallback so the board stays live either way.
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchLeaderboard, subscribeLeaderboard } from '../api/leaderboard';

const QUERY_KEY = ['leaderboard'];

export function useLeaderboard(playerId?: string | null, accessToken?: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: [...QUERY_KEY, playerId ?? 'none', accessToken ?? 'anon'],
    queryFn: () => fetchLeaderboard(playerId, accessToken),
    // Polling fallback: refetch every 5s even if SSE is unavailable.
    refetchInterval: 5_000,
  });

  useEffect(() => {
    const unsubscribe = subscribeLeaderboard(() => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    });
    return unsubscribe;
  }, [queryClient]);

  return query;
}
