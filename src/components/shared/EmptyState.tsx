import React from 'react';
import { Button } from '../ui/Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center bg-[#f2f5ef] border-2 border-dashed border-[#c7d2c5] rounded-2xl w-full">
      <div className="flex items-center justify-center w-16 h-16 mb-4 rounded-full bg-white text-primary shadow-sm border border-[#dde5dc]">
        {icon || (
          <svg className="w-8 h-8 text-[#6b7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
          </svg>
        )}
      </div>
      <h3 className="text-lg font-bold text-[#1b1f1c] mb-1 font-['IBM_Plex_Sans']">{title}</h3>
      <p className="text-sm text-[#6b7280] max-w-md mb-6">{description}</p>
      {actionLabel && onAction && (
        <Button onClick={onAction} variant="primary">
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
  return (
    <div className="w-full space-y-3 p-4 animate-pulse">
      <div className="h-8 bg-[#dde5dc]/60 rounded-md w-1/3 mb-4" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-2 border-b border-[#dde5dc]/40">
          <div className="h-4 bg-[#dde5dc]/80 rounded w-1/6" />
          <div className="h-4 bg-[#dde5dc]/80 rounded w-1/3" />
          <div className="h-4 bg-[#dde5dc]/80 rounded w-1/4" />
          <div className="h-4 bg-[#dde5dc]/80 rounded w-1/6" />
        </div>
      ))}
    </div>
  );
};
