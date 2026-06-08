import { memo } from 'react';

interface SelfRankDividerProps {
  isExpanded?: boolean;
  onToggle?: () => void;
}

function SelfRankDividerBase({ isExpanded, onToggle }: SelfRankDividerProps) {
  if (!onToggle) {
    return (
      <div className="py-2 flex justify-center border-b border-outline-variant/5 animate-entrance">
        <span className="material-symbols-outlined text-outline-variant animate-bounce text-[20px]">
          more_vert
        </span>
      </div>
    );
  }

  return (
    <button
      onClick={onToggle}
      className="w-full py-2 flex justify-center items-center border-b border-outline-variant/10 hover:bg-surface-container-highest transition-colors cursor-pointer group animate-entrance"
    >
      <div className="flex items-center gap-2 text-on-surface-variant group-hover:text-primary transition-colors">
        <span className="text-[10px] sm:text-xs font-label-mono tracking-widest uppercase">
          {isExpanded ? 'Hide Surrounding Players' : 'Show Surrounding Players'}
        </span>
        <span className="material-symbols-outlined text-[18px]">
          {isExpanded ? 'expand_less' : 'expand_more'}
        </span>
      </div>
    </button>
  );
}

export const SelfRankDivider = memo(SelfRankDividerBase);
