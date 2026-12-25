import React from 'react';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  title: string;
  actions?: React.ReactNode;
  className?: string;
  actionsClassName?: string;
  autoSpanLastOdd?: boolean;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  actions,
  className,
  actionsClassName,
  autoSpanLastOdd = true,
}) => {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white px-4 sm:px-5 py-4 rounded-2xl border border-[#dde5dc]',
        className
      )}
    >
      <h1 className="text-lg sm:text-xl font-bold font-heading text-[#1b1f1c] tracking-tight truncate">
        {title}
      </h1>
      {actions && (
        <div
          className={cn(
            'grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center sm:shrink-0 [&>*]:w-full sm:[&>*]:w-auto',
            autoSpanLastOdd && 'max-sm:[&>*:last-child:nth-child(odd)]:col-span-2',
            actionsClassName
          )}
        >
          {actions}
        </div>
      )}
    </div>
  );
};

export interface PageSectionProps {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export const PageSection: React.FC<PageSectionProps> = ({
  title,
  actions,
  children,
  className,
  bodyClassName,
}) => {
  return (
    <section className={cn('bg-white rounded-2xl border border-[#dde5dc] p-4 sm:p-5 space-y-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold font-heading text-[#1b1f1c]">{title}</h2>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
};
