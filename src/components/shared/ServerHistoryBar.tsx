import React from 'react';
import { ChevronLeft, ChevronRight, Database, RefreshCw } from '../icons';
import { Button } from '../ui/Button';

interface ServerHistoryBarProps {
  canUseServerMode: boolean;
  serverMode: boolean;
  onToggleServerMode: (next: boolean) => void;
  page: number;
  totalPages: number;
  total: number;
  isLoading: boolean;
  error?: string | null;
  onPageChange: (nextPage: number) => void;
  onRefresh: () => void;
  label?: string;
}

export const ServerHistoryBar: React.FC<ServerHistoryBarProps> = ({
  canUseServerMode,
  serverMode,
  page,
  totalPages,
  total,
  isLoading,
  error,
  onPageChange,
  onRefresh,
  label = 'Records',
}) => {
  if (!canUseServerMode || !serverMode) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#f7f8f4] border border-[#e3e8de] text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <Database className="w-3.5 h-3.5 text-primary shrink-0" />
        <span className="text-[#1b1f1c] font-medium">
          {label}: <strong className="font-mono">{total.toLocaleString()}</strong> matching record(s)
          {error ? <span className="text-[#dc2626] ml-2">({error})</span> : null}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1 font-mono text-[11px] text-[#4b5563]">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page <= 1 || isLoading}
            aria-label="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="px-2">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages || isLoading}
            aria-label="Next page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onRefresh}
          disabled={isLoading}
          aria-label="Refresh records"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
        </Button>
      </div>
    </div>
  );
};
