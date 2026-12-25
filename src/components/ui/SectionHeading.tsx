import React from 'react';
import { cn } from '@/lib/utils';

export interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  variant?: 'eyebrow' | 'sub' | 'card';
  bordered?: boolean;
  className?: string;
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  title,
  subtitle,
  icon,
  actions,
  variant = 'eyebrow',
  bordered = false,
  className,
}) => {
  const titleStyles =
    variant === 'eyebrow'
      ? 'text-[11px] font-bold uppercase tracking-wider text-[#4b5563]'
      : variant === 'sub'
        ? 'text-xs font-bold text-[#1b1f1c]'
        : 'text-sm font-bold font-heading text-[#1b1f1c]';

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2',
        bordered && 'pb-2 border-b border-[#dde5dc]',
        className
      )}
    >
      <div className="min-w-0">
        <h3 className={cn('flex items-center gap-1.5', titleStyles)}>
          {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
          <span className="truncate">{title}</span>
        </h3>
        {subtitle && <p className="text-xs text-[#6b7280] mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
};
