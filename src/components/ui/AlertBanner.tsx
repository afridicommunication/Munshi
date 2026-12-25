import React from 'react';
import { cn } from '@/lib/utils';

export type AlertBannerVariant = 'error' | 'warning' | 'success' | 'info' | 'neutral';

export interface AlertBannerProps {
  variant?: AlertBannerVariant;
  icon?: React.ReactNode;
  title?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

const ALERT_STYLES: Record<AlertBannerVariant, string> = {
  error: 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]',
  warning: 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]',
  success: 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]',
  info: 'bg-[#eff6ff] border-[#bfdbfe] text-[#1e40af]',
  neutral: 'bg-[#f7f8f4] border-[#dde5dc] text-[#4b5563]',
};

export const AlertBanner: React.FC<AlertBannerProps> = ({
  variant = 'neutral',
  icon,
  title,
  children,
  actions,
  className,
}) => {
  return (
    <div
      className={cn(
        'p-3 rounded-xl border text-xs flex items-start justify-between gap-2.5',
        ALERT_STYLES[variant],
        className
      )}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        {icon && <span className="shrink-0 mt-0.5 inline-flex">{icon}</span>}
        <div className="min-w-0 space-y-0.5">
          {title && <div className="font-bold">{title}</div>}
          <div>{children}</div>
        </div>
      </div>
      {actions && <div className="shrink-0 flex items-center gap-1.5">{actions}</div>}
    </div>
  );
};
