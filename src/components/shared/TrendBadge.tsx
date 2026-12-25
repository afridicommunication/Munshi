import React from 'react';
import { ArrowUpRight, ArrowDownRight, Minus } from '../icons';
import { cn } from '@/lib/utils';

export interface TrendBadgeProps {
  value: number;
  label?: string;
  className?: string;
}

export const TrendBadge: React.FC<TrendBadgeProps> = ({ value, label, className }) => {
  const isPositive = value > 0;
  const isNegative = value < 0;
  const isNeutral = value === 0;

  const formattedValue = `${isPositive ? '+' : ''}${value.toFixed(1)}%`;

  return (
    <div className={cn('flex items-center justify-between gap-2 text-xs', className)}>
      <div
        className={cn(
          'inline-flex items-center gap-0.5 font-semibold font-mono tabular-nums',
          isPositive && 'text-[#15803d] dark:text-emerald-400',
          isNegative && 'text-[#dc2626] dark:text-rose-400',
          isNeutral && 'text-[#6b7280] dark:text-slate-400'
        )}
      >
        {isPositive && <ArrowUpRight className="w-3.5 h-3.5" />}
        {isNegative && <ArrowDownRight className="w-3.5 h-3.5" />}
        {isNeutral && <Minus className="w-3.5 h-3.5" />}
        <span>{formattedValue}</span>
      </div>
      {label && (
        <span className="text-[11px] text-[#6b7280] dark:text-[var(--tf-text-muted)] truncate">
          {label}
        </span>
      )}
    </div>
  );
};
