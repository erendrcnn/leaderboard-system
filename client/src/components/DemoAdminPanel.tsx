import { useState, useEffect, useCallback } from 'react';

export function DemoAdminPanel() {
  const [isSimulating, setIsSimulating] = useState(false);
  const [tickRate, setTickRate] = useState(500); // ms
  const [isExpanded, setIsExpanded] = useState(false);

  const triggerTick = useCallback(async () => {
    try {
      const BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '') || '';
      await fetch(`${BASE_URL}/api/simulate/tick`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ count: 5 }), // Simulate 5 players per tick
      });
    } catch {
      console.error('Failed to trigger simulation tick');
    }
  }, []);

  useEffect(() => {
    if (!isSimulating) return;

    const interval = setInterval(triggerTick, tickRate);
    return () => clearInterval(interval);
  }, [isSimulating, tickRate, triggerTick]);

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 transition-all duration-300 ease-in-out ${
        isExpanded ? 'w-64 translate-y-0' : 'w-12 translate-y-0'
      }`}
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
    >
      <div className="glass-panel overflow-hidden rounded-2xl shadow-2xl border border-primary/20 bg-surface-container-high/90 backdrop-blur-md">
        {/* Collapsed View (Icon only) */}
        <div
          className={`p-3 flex items-center justify-center cursor-pointer ${isExpanded ? 'hidden' : 'block'}`}
        >
          <span
            className={`material-symbols-outlined transition-colors ${isSimulating ? 'text-primary animate-spin' : 'text-on-surface-variant'}`}
          >
            settings
          </span>
        </div>

        {/* Expanded View */}
        <div className={`p-4 flex flex-col gap-4 ${isExpanded ? 'block' : 'hidden'}`}>
          <div className="flex items-center gap-2 border-b border-outline-variant/20 pb-2">
            <span className="material-symbols-outlined text-primary text-xl">
              admin_panel_settings
            </span>
            <h4 className="font-title-md font-bold text-on-surface text-sm uppercase tracking-wide">
              Demo Panel
            </h4>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-label-mono text-on-surface-variant">
                Live Simulation
              </span>
              <button
                onClick={() => setIsSimulating(!isSimulating)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background ${
                  isSimulating ? 'bg-primary' : 'bg-surface-container-highest'
                }`}
              >
                <span className="sr-only">Toggle simulation</span>
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                    isSimulating ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {isSimulating && (
              <div className="flex flex-col gap-1 mt-2 animate-entrance">
                <div className="flex justify-between items-center text-xs font-label-mono text-on-surface-variant">
                  <span>Tick Rate</span>
                  <span className="text-primary">{tickRate}ms</span>
                </div>
                <input
                  type="range"
                  min="100"
                  max="2000"
                  step="100"
                  value={tickRate}
                  onChange={(e) => setTickRate(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <span className="text-[10px] text-on-surface-variant/70 mt-1">
                  Adjusting the tick rate will simulate rapid leaderboard changes.
                </span>
              </div>
            )}

            <div className="flex gap-2 mt-2">
              <button
                onClick={triggerTick}
                className="flex-1 text-xs font-label-mono uppercase tracking-wider bg-surface-container-low hover:bg-surface-container border border-outline-variant/30 rounded py-1.5 transition-colors text-on-surface flex items-center justify-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">bolt</span>
                Tick
              </button>
              <button
                onClick={async () => {
                  const BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '') || '';
                  try {
                    await fetch(`${BASE_URL}/api/simulate/seed`, { method: 'POST' });
                  } catch {
                    console.error('Failed to seed');
                  }
                }}
                className="flex-[2] text-xs font-label-mono uppercase tracking-wider bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 rounded py-1.5 transition-colors flex items-center justify-center gap-1 font-bold"
              >
                <span className="material-symbols-outlined text-[14px]">groups</span>
                Seed 100
              </button>
            </div>
          </div>

          <div className="border-t border-outline-variant/20 pt-4 flex flex-col gap-2">
            <h5 className="text-xs font-label-mono text-on-surface-variant uppercase tracking-wide flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">person_add</span>
              Add Custom User
            </h5>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.target as HTMLFormElement;
                const username = (form.elements.namedItem('username') as HTMLInputElement).value;
                const score = Number((form.elements.namedItem('score') as HTMLInputElement).value);

                if (!username || isNaN(score)) return;

                const BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '') || '';
                try {
                  const res = await fetch(`${BASE_URL}/api/simulate/add-user`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, score }),
                  });
                  if (res.ok) {
                    form.reset();
                  } else {
                    console.error('Failed to add user');
                  }
                } catch {
                  console.error('Error adding user');
                }
              }}
              className="flex flex-col gap-2 animate-entrance"
            >
              <input
                name="username"
                type="text"
                required
                placeholder="Username"
                className="bg-surface-container-low border border-outline-variant/30 rounded px-2 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary/50 transition-colors w-full"
              />
              <div className="flex gap-2">
                <input
                  name="score"
                  type="number"
                  required
                  placeholder="Score"
                  className="bg-surface-container-low border border-outline-variant/30 rounded px-2 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary/50 transition-colors w-full flex-1"
                />
                <button
                  type="submit"
                  className="bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 rounded px-3 py-1.5 text-xs font-bold transition-colors shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
