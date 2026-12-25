import React from 'react';
import { cn } from '@/lib/utils';

export type MetricTileTone = 'neutral' | 'white' | 'success' | 'warning' | 'danger' | 'primary';

export interface MetricTileProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: MetricTileTone;
  className?: string;
  valueClassName?: string;
  onClick?: () => void;
}

const TONE_CONTAINER: Record<MetricTileTone, string> = {
  neutral: 'border-[#edf2ec] bg-[#f8faf7]',
  white: 'border-[#dde5dc] bg-white',
  success: 'border-[#bbf7d0] bg-[#f0fdf4]',
  warning: 'border-[#fde68a] bg-[#fffbeb]',
  danger: 'border-[#fecaca] bg-[#fef2f2]',
  primary: 'border-primary/30 bg-[#f0fdfa]',
};

const TONE_LABEL: Record<MetricTileTone, string> = {
  neutral: 'text-[#6b7280]',
  white: 'text-[#6b7280]',
  success: 'text-[#166534]',
  warning: 'text-[#92400e]',
  danger: 'text-[#991b1b]',
  primary: 'text-[#0f766e]',
};

const TONE_VALUE: Record<MetricTileTone, string> = {
  neutral: 'text-[#1b1f1c]',
  white: 'text-[#1b1f1c]',
  success: 'text-[#15803d]',
  warning: 'text-[#b45309]',
  danger: 'text-[#dc2626]',
  primary: 'text-[#0d9488]',
};

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  hint,
  tone = 'neutral',
  className,
  valueClassName,
  onClick,
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'rounded-xl border p-3 text-left transition-colors',
        TONE_CONTAINER[tone],
        onClick && 'cursor-pointer hover:brightness-[0.98]',
        className
      )}
    >
      <p className={cn('text-[10px] font-bold uppercase tracking-wider', TONE_LABEL[tone])}>
        {label}
      </p>
      <div className={cn('text-base font-mono font-bold tabular-nums mt-1', TONE_VALUE[tone], valueClassName)}>
        {value}
      </div>
      {hint && <div className={cn('text-[11px] mt-0.5', TONE_LABEL[tone])}>{hint}</div>}
    </Tag>
  );
};
