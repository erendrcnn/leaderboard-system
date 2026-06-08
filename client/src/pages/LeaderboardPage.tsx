import { useState, useMemo } from 'react';
import { useUiStore } from '../store/uiStore';
import { useLeaderboard } from '../hooks/useLeaderboard';
import { LeaderboardHeader } from '../components/LeaderboardHeader';
import { PrizePoolSection } from '../components/PrizePoolSection';
import { LeaderboardList } from '../components/LeaderboardList';
import { LeaderboardRow } from '../components/LeaderboardRow';
import { SelfRankDivider } from '../components/SelfRankDivider';
import { DemoAdminPanel } from '../components/DemoAdminPanel';
import { CompactNumber } from '../components/CompactNumber';

type SortOption = 'rank' | 'score' | 'name';

export function LeaderboardPage() {
  const currentUserId = useUiStore((s) => s.currentUserId);
  const setCurrentUserId = useUiStore((s) => s.setCurrentUserId);

  const { data, isLoading, isError } = useLeaderboard(currentUserId);

  const [filterText, setFilterText] = useState('');
  const [filterError, setFilterError] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('rank');
  const [isPersonalContextExpanded, setIsPersonalContextExpanded] = useState(false);

  const outsideTop100 = data?.selfWindow && data.selfWindow.length > 0;

  const isSelfIdActive = !!currentUserId;
  const isFoundInTop = data?.top?.some((e) => String(e.playerId) === currentUserId);
  const isFoundOutside = data?.selfRank !== undefined;
  const isNotFound = isSelfIdActive && !isLoading && !isError && !isFoundInTop && !isFoundOutside;

  const handleFilterChange = (val: string) => {
    setFilterText(val);
    if (val && !/^[a-zA-Z0-9_\- ]*$/.test(val)) {
      setFilterError('Örn: !?& gibi semboller kullanılamaz (Sadece harf ve rakam)');
    } else {
      setFilterError('');
    }
  };

  const topData = data?.top;
  const processedTop = useMemo(() => {
    if (!topData) return [];

    let entries = [...topData];

    // Filter
    if (filterText && !filterError) {
      const lower = filterText.toLowerCase();
      entries = entries.filter(
        (e) =>
          e.playerId.toLowerCase().includes(lower) ||
          (e.username && e.username.toLowerCase().includes(lower)),
      );
    }

    // Sort
    if (sortBy === 'name') {
      entries.sort((a, b) => {
        const nameA = a.username || a.playerId;
        const nameB = b.username || b.playerId;
        return nameA.localeCompare(nameB);
      });
    } else if (sortBy === 'score') {
      entries.sort((a, b) => b.score - a.score);
    } else {
      // default is rank (same as score but ascending rank)
      entries.sort((a, b) => a.rank - b.rank);
    }

    return entries;
  }, [topData, filterText, filterError, sortBy]);

  return (
    <div className="flex-1 flex flex-col h-[100dvh] w-full overflow-hidden bg-background">
      {/* Header */}
      <LeaderboardHeader />

      {/* Main Content Area - Full screen, no body scroll. Flex child handles scrolling. */}
      <main className="flex-1 overflow-y-auto md:overflow-hidden relative z-10 p-2 sm:px-gutter sm:py-3">
        <div className="max-w-container-max w-full mx-auto flex flex-col gap-3 sm:gap-4 min-h-full md:h-full md:min-h-0 pb-20 sm:pb-2">
          <div className="shrink-0 flex flex-col gap-3 sm:gap-4 pr-1">
            {/* Top Dashboard Row: Prize Pool & Insights */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 sm:gap-4 shrink-0">
              <div className="lg:col-span-3">
                <PrizePoolSection prizePoolCents={data?.prizePoolCents} />
              </div>
              <div className="glass-panel rounded-xl p-4 sm:p-5 relative overflow-hidden group animate-entrance flex flex-row lg:flex-col justify-between lg:justify-center border border-outline-variant/20 shadow-lg gap-4 shrink-0 lg:col-span-1">
                <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-primary/10 rounded-full blur-2xl pointer-events-none"></div>

                <div className="flex flex-col">
                  <h3 className="font-label-mono text-[10px] sm:text-xs text-on-surface-variant uppercase tracking-wider mb-1 flex items-center gap-1.5 relative z-10">
                    <span className="material-symbols-outlined text-primary text-[14px] sm:text-[16px]">
                      analytics
                    </span>{' '}
                    Active Users
                  </h3>
                  <div className="flex items-end gap-2 relative z-10">
                    <span className="font-display-lg text-[24px] sm:text-[28px] text-primary leading-none drop-shadow-[0_0_10px_rgba(var(--color-primary-rgb),0.3)]">
                      <CompactNumber value={data?.totalPlayers || 0} />
                    </span>
                  </div>
                </div>

                <div className="flex flex-col text-right lg:text-left">
                  <h3 className="font-label-mono text-[10px] sm:text-xs text-on-surface-variant uppercase tracking-wider mb-1 flex items-center justify-end lg:justify-start gap-1.5 relative z-10">
                    <span className="material-symbols-outlined text-tertiary text-[14px] sm:text-[16px]">
                      calendar_today
                    </span>{' '}
                    Current Week
                  </h3>
                  <div className="flex items-end justify-end lg:justify-start gap-2 relative z-10">
                    <span className="font-title-md text-[20px] sm:text-[24px] text-tertiary leading-none">
                      #{data?.weekNo || 1}
                    </span>
                    <span className="font-label-mono text-[10px] sm:text-xs text-on-surface-variant pb-0.5">
                      Live
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Controls Bar */}
            <div className="glass-panel rounded-xl p-3 flex flex-col md:flex-row md:items-start gap-3 animate-entrance shrink-0">
              {/* Find Me (Backend query) */}
              <div className="flex-1 min-w-[200px] flex flex-col gap-1.5">
                <label
                  htmlFor="self"
                  className="font-label-mono text-[11px] sm:text-xs text-on-surface-variant uppercase tracking-wider flex items-center"
                >
                  <span className="material-symbols-outlined text-[16px] mr-1">my_location</span>
                  Find Me / View As (ID)
                </label>
                <input
                  id="self"
                  value={currentUserId ?? ''}
                  placeholder="Enter Player ID…"
                  onChange={(e) => setCurrentUserId(e.target.value || null)}
                  className={`bg-surface-container-low border rounded-lg px-3 py-1.5 text-on-surface font-mono text-sm focus:outline-none transition-colors w-full ${isNotFound ? 'border-error focus:border-error' : 'border-outline-variant/30 focus:border-primary/50'}`}
                />
                {isNotFound && (
                  <span className="text-error text-[10px] animate-entrance">ID bulunamadı</span>
                )}
              </div>

              {/* Local Filter */}
              <div className="flex-1 min-w-[200px] flex flex-col gap-1.5">
                <label
                  htmlFor="filter"
                  className="font-label-mono text-[11px] sm:text-xs text-on-surface-variant uppercase tracking-wider flex items-center"
                >
                  <span className="material-symbols-outlined text-[16px] mr-1">search</span>
                  Filter Board (Name/ID)
                </label>
                <div className="relative">
                  <input
                    id="filter"
                    value={filterText}
                    placeholder="Search visible board..."
                    onChange={(e) => handleFilterChange(e.target.value)}
                    className={`bg-surface-container-low border rounded-lg px-3 py-1.5 text-on-surface font-mono text-sm focus:outline-none transition-colors w-full ${filterError ? 'border-error focus:border-error' : 'border-outline-variant/30 focus:border-primary/50'}`}
                  />
                  {filterText && (
                    <button
                      onClick={() => handleFilterChange('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  )}
                </div>
                {filterError && (
                  <span className="text-error text-[10px] animate-entrance">{filterError}</span>
                )}
              </div>

              {/* Local Sort */}
              <div className="flex-none min-w-[150px] flex flex-col gap-1.5">
                <label
                  htmlFor="sort"
                  className="font-label-mono text-[11px] sm:text-xs text-on-surface-variant uppercase tracking-wider flex items-center"
                >
                  <span className="material-symbols-outlined text-[16px] mr-1">sort</span>
                  Sort By
                </label>
                <div className="relative">
                  <select
                    id="sort"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-1.5 text-on-surface font-mono text-sm focus:outline-none focus:border-primary/50 transition-colors w-full appearance-none cursor-pointer"
                  >
                    <option value="score">Score (High-Low)</option>
                    <option value="rank">Rank (1-100)</option>
                    <option value="name">Name (A-Z)</option>
                  </select>
                  <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[20px]">
                    expand_more
                  </span>
                </div>
              </div>
            </div>
          </div>

          {isLoading && (
            <p className="text-center text-on-surface-variant py-8 animate-pulse font-label-mono shrink-0">
              Loading data...
            </p>
          )}
          {isError && (
            <p className="text-center text-error py-8 font-label-mono shrink-0">
              Failed to load leaderboard.
            </p>
          )}

          {/* Data Section (Occupies remaining height) */}
          {data && (
            <section className="flex flex-col flex-1 min-h-[600px] md:min-h-0 gap-2 sm:gap-4 relative">
              <div
                className="flex justify-between items-end mb-1 shrink-0 animate-entrance"
                style={{ animationDelay: '100ms' }}
              >
                <h3 className="font-title-md text-title-md text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">groups</span> Top Players
                  {filterText && !filterError && (
                    <span className="text-xs font-mono text-on-surface-variant ml-2">
                      ({processedTop.length} found)
                    </span>
                  )}
                </h3>
              </div>

              {/* Main Data Table */}
              <div
                className="w-full bg-surface-container-low/50 border border-outline-variant/20 rounded-xl flex flex-col shadow-2xl flex-1 min-h-0 animate-entrance relative z-10"
                style={{ animationDelay: '200ms' }}
              >
                {/* Responsive Table Header */}
                <div className="grid grid-cols-[55px_1fr_80px] sm:grid-cols-[60px_1fr_80px_80px_100px] gap-2 sm:gap-4 px-2 sm:px-4 py-3 border-b border-outline-variant/30 bg-surface-container-low font-label-mono text-[10px] sm:text-label-mono text-on-surface-variant uppercase tracking-wider items-center shrink-0 z-10 backdrop-blur-sm rounded-t-xl">
                  <div className="text-center">Rank</div>
                  <div>Player</div>
                  <div className="text-right hidden sm:block">K/D Ratio</div>
                  <div className="text-right hidden sm:block">Win Rate</div>
                  <div className="text-right text-primary">Score</div>
                </div>

                {/* Table Body - Takes up remaining space */}
                <div className="flex flex-col flex-1 min-h-0">
                  {processedTop.length > 0 ? (
                    <LeaderboardList
                      entries={processedTop}
                      selfRank={data.selfRank}
                      prizePoolCents={data.prizePoolCents}
                    />
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-on-surface-variant font-label-mono">
                      No players found matching "{filterText}"
                    </div>
                  )}
                </div>

                {/* Personal Context Block - Fixed at bottom if outside top 100 */}
                {outsideTop100 && !filterText && (
                  <div className="sticky bottom-0 z-50 md:z-20 shrink-0 bg-surface-container-high/95 backdrop-blur-md border-t-2 border-primary/40 animate-entrance shadow-[0_-10px_20px_rgba(0,0,0,0.5)] rounded-b-xl transition-all duration-300">
                    <SelfRankDivider
                      isExpanded={isPersonalContextExpanded}
                      onToggle={() => setIsPersonalContextExpanded(!isPersonalContextExpanded)}
                    />
                    <div className="flex flex-col pb-2 md:pb-0 transition-all duration-300">
                      {data!.selfWindow!.map((entry) => {
                        const isSelf = entry.rank === data!.selfRank;
                        if (!isPersonalContextExpanded && !isSelf) return null; // Hide surrounding if collapsed

                        return (
                          <LeaderboardRow
                            key={entry.playerId}
                            entry={entry}
                            isSelf={isSelf}
                            prizePoolCents={data!.prizePoolCents}
                            style={{ position: 'relative' }} // Override react-window absolute styles for fixed footer
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Demo Admin Panel */}
      <DemoAdminPanel />
    </div>
  );
}
