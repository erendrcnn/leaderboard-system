// SelfRankDivider - visual separator before the "3 above / self / 2 below"
// localized window (RFC §4.1). Extracted as an independent component so it is
// reusable and independently testable.
import { memo } from 'react';

interface SelfRankDividerProps {
  label?: string;
}

function SelfRankDividerBase({ label = 'Your position' }: SelfRankDividerProps) {
  return (
    <div className="lb-divider" role="separator" aria-label={label}>
      {label}
    </div>
  );
}

export const SelfRankDivider = memo(SelfRankDividerBase);
