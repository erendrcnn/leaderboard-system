import { memo } from 'react';

const PRIZE_SHARES = [0.2, 0.15, 0.1]; // 1st, 2nd, 3rd shares

interface PrizePoolSectionProps {
  prizePoolCents?: number;
}

function PrizePoolSectionBase({ prizePoolCents }: PrizePoolSectionProps) {
  const formattedValue =
    prizePoolCents != null ? (prizePoolCents / 100).toLocaleString('en-US') : '0';
  const formatCents = (val: number) => (val / 100).toLocaleString('en-US');

  return (
    <section className="glass-panel rounded-xl p-4 sm:p-5 relative overflow-hidden group animate-entrance border border-outline-variant/20 shadow-lg shrink-0">
      <div className="absolute -left-16 -top-16 w-48 h-48 bg-primary/10 rounded-full blur-3xl pointer-events-none transition-transform duration-1000 group-hover:scale-110"></div>
      <div className="absolute right-0 bottom-0 w-32 h-32 bg-tertiary/10 rounded-full blur-2xl pointer-events-none transition-transform duration-1000 group-hover:scale-110"></div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
        <div className="flex flex-col">
          <h2 className="font-label-mono text-xs text-on-surface-variant uppercase tracking-widest flex items-center gap-2 mb-1">
            <span className="material-symbols-outlined text-[16px] text-primary">emoji_events</span>
            Total Weekly Prize Pool
          </h2>
          <div className="font-display-lg text-[32px] sm:text-[40px] text-primary mt-1 animate-neon-pulse-text leading-none flex items-end">
            <span className="text-on-surface-variant text-[24px] mr-1 opacity-70 leading-none">
              $
            </span>
            {formattedValue}
            <span className="text-on-surface-variant text-[14px] ml-2 pb-1 uppercase tracking-widest opacity-50 font-label-mono">
              USD
            </span>
          </div>
          <p className="text-[11px] text-on-surface-variant mt-2 font-mono flex items-center gap-1 opacity-70">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shadow-[0_0_5px_rgba(var(--color-primary-rgb),0.5)]"></span>
            Updates dynamically
          </p>
        </div>

        <div className="flex-1 bg-surface-container/50 rounded-lg p-3 border border-outline-variant/20 shimmer-effect w-full md:max-w-xs shrink-0">
          <h3 className="font-label-mono text-[10px] text-on-surface-variant uppercase tracking-wider mb-2 flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">account_balance_wallet</span>
            Estimated Top Rewards
          </h3>
          <div className="grid gap-2">
            <div className="flex justify-between items-center text-sm">
              <span className="text-on-surface font-mono flex items-center gap-2">
                <span className="text-tertiary font-bold">1st ({PRIZE_SHARES[0] * 100}%)</span>
              </span>
              <span className="text-primary font-mono tracking-wider">
                ${formatCents((prizePoolCents || 0) * PRIZE_SHARES[0])}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-on-surface font-mono flex items-center gap-2">
                <span className="text-outline-variant font-bold">
                  2nd ({PRIZE_SHARES[1] * 100}%)
                </span>
              </span>
              <span className="text-primary/80 font-mono tracking-wider">
                ${formatCents((prizePoolCents || 0) * PRIZE_SHARES[1])}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-on-surface font-mono flex items-center gap-2">
                <span className="text-outline-variant/70 font-bold">
                  3rd ({PRIZE_SHARES[2] * 100}%)
                </span>
              </span>
              <span className="text-primary/60 font-mono tracking-wider">
                ${formatCents((prizePoolCents || 0) * PRIZE_SHARES[2])}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export const PrizePoolSection = memo(PrizePoolSectionBase);
