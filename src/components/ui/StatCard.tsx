import React from 'react';
import { cn } from '@/lib/utils';
import { getExactMetricSizeClass } from '@/lib/hardening';

export interface StatCardProps {
  label: string;
  value: number | string;
  isCurrency?: boolean;
  hint?: string;
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger';
  active?: boolean;
  onClick?: () => void;
  className?: string;
}

const VALUE_TONES: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'text-[#1b1f1c]',
  primary: 'text-primary',
  success: 'text-[#15803d]',
  warning: 'text-[#b45309]',
  danger: 'text-[#dc2626]',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  isCurrency = false,
  hint,
  tone = 'default',
  active = false,
  onClick,
  className,
}) => {
  const safeNum = typeof value === 'number' ? (Number.isFinite(value) ? Math.round(value) : 0) : null;
  const formattedValue =
    isCurrency && safeNum !== null
      ? `Rs. ${safeNum.toLocaleString()}`
      : safeNum !== null
      ? safeNum.toLocaleString()
      : String(value ?? '');

  const sizeClass = getExactMetricSizeClass(formattedValue);

  const sharedClasses = cn(
    'border border-[#dde5dc] rounded-xl p-4 flex flex-col justify-between gap-1.5 min-w-0 text-left w-full transition-colors',
    active ? 'bg-[#f2f5ef]' : 'bg-white',
    onClick &&
      'cursor-pointer hover:bg-[#f7f8f4] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
    className
  );

  const content = (
    <>
      <div className="text-xs font-medium text-[#6b7280] truncate" title={label}>
        {label}
      </div>
      <div
        className={cn(
          sizeClass,
          'font-bold font-mono tabular-nums tracking-tight whitespace-nowrap truncate',
          VALUE_TONES[tone]
        )}
        title={formattedValue}
      >
        {formattedValue}
      </div>
      {hint && (
        <div className="text-xs text-[#6b7280] font-mono tabular-nums truncate" title={hint}>
          {hint}
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={sharedClasses}
      >
        {content}
      </button>
    );
  }

  return <div className={sharedClasses}>{content}</div>;
};
