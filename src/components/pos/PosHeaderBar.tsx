import React from 'react';
import { Clock, Keyboard } from '../icons';
import { Button } from '../ui';

interface PosHeaderBarProps {
  lastAutoSavedAt: string | null;
  isAutoSaving: boolean;
  onOpenShortcuts: () => void;
}

export const PosHeaderBar: React.FC<PosHeaderBarProps> = ({
  lastAutoSavedAt,
  isAutoSaving,
  onOpenShortcuts,
}) => {
  return (
    <div className="shrink-0 bg-white p-3 sm:px-4 rounded-xl border border-[#dde5dc]">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-base font-bold text-[#1b1f1c] font-heading truncate">POS</h1>

        <div className="flex items-center gap-2 shrink-0">
          {lastAutoSavedAt && (
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[#6b7280] whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-primary" />
              <span>{isAutoSaving ? 'Saving...' : lastAutoSavedAt}</span>
            </span>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenShortcuts}
            leftIcon={<Keyboard className="w-4 h-4 text-[#4b5563]" />}
            title="Keyboard Shortcuts"
            aria-label="Keyboard Shortcuts"
            className="w-9 px-0 sm:w-auto sm:px-3.5"
          >
            <span className="hidden sm:inline">Shortcuts</span>
          </Button>
        </div>
      </div>
    </div>
  );
};
