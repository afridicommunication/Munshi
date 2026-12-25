import React from 'react';
import { cn } from '@/lib/utils';

export interface CurrencyDisplayProps {
  amount: number;
  currencySymbol?: string;
  short?: boolean;
  className?: string;
  fractionDigits?: number;
}

export const CurrencyDisplay: React.FC<CurrencyDisplayProps> = ({
  amount,
  currencySymbol = 'Rs. ',
  short = false,
  className,
  fractionDigits = 0,
}) => {
  const formatShort = (val: number): string => {
    const absVal = Math.abs(val);
    if (absVal >= 1_000_000_000) {
      return (val / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
    }
    if (absVal >= 1_000_000) {
      return (val / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
    }
    if (absVal >= 1_000) {
      return (val / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
    }
    return val.toLocaleString(undefined, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
  };

  const formatted = short
    ? formatShort(amount)
    : amount.toLocaleString(undefined, {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      });

  return (
    <span className={cn('inline-flex items-baseline font-mono', className)}>
      <span className="text-[0.7em] font-medium mr-1 opacity-80">{currencySymbol}</span>
      <span>{formatted}</span>
    </span>
  );
};
