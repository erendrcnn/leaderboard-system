import React from 'react';

interface CompactNumberProps {
  value: number;
  currency?: boolean;
}

export const CompactNumber: React.FC<CompactNumberProps> = ({ value, currency }) => {
  let formatted: string;
  let suffix: string = '';
  let isApprox: boolean = false;

  if (value >= 1_000_000_000) {
    formatted = (value / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '');
    suffix = 'B';
    isApprox = true;
  } else if (value >= 1_000_000) {
    formatted = (value / 1_000_000).toFixed(2).replace(/\.?0+$/, '');
    suffix = 'M';
    isApprox = true;
  } else if (value >= 1_000) {
    formatted = (value / 1_000).toFixed(1).replace(/\.0$/, '');
    suffix = 'K';
    isApprox = true;
  } else {
    formatted = value.toLocaleString('en-US');
  }

  const exactValue = (currency ? '$' : '') + value.toLocaleString('en-US');
  const hoverClasses = isApprox
    ? 'group-hover/num:max-w-0 group-hover/num:opacity-0 group-hover/num:-translate-x-2'
    : '';

  return (
    <span className="group/num inline-flex items-baseline cursor-default transition-all duration-500 ease-out">
      {/* Compact version: Visible by default, shrinks horizontally on hover only if there is an exact version to swap to */}
      <span
        className={`inline-flex items-baseline whitespace-nowrap overflow-hidden transition-all duration-500 ease-out max-w-[15em] opacity-100 ${hoverClasses}`}
      >
        {isApprox && (
          <span className="text-[0.6em] opacity-60 mr-[0.15em] relative -top-[0.2em] font-light">
            ~
          </span>
        )}
        {currency && <span className="mr-[0.1em]">$</span>}
        <span>{formatted}</span>
        {suffix && <span className="font-bold tracking-tight">{suffix}</span>}
      </span>

      {/* Exact version: Hidden by default, expands horizontally on hover */}
      {isApprox && (
        <span className="inline-flex items-baseline whitespace-nowrap overflow-hidden transition-all duration-500 ease-out max-w-0 opacity-0 group-hover/num:max-w-[30em] group-hover/num:opacity-100">
          {exactValue}
        </span>
      )}
    </span>
  );
};
