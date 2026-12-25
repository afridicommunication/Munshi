import React from 'react';
import { AlertTriangle, Banknote, Building2, Calendar, RotateCcw } from '../icons';
import { CashOutflowSource, ClosedShiftPostingMode, DailyRegister, User } from '../../types';
import { getNextBusinessDate } from '../../lib/dateUtils';
import { cn } from '../../lib/utils';

export const canUserReopenClosedShift = (user?: User | null): boolean => {
  if (!user) return false;
  if (user.role === 'owner') return true;
  if (user.role === 'manager') {
    return user.permissionOverrides?.canDeleteOrReverse !== false;
  }
  return Boolean(user.permissionOverrides?.canDeleteOrReverse);
};

interface CashSourceSelectorProps {
  value: CashOutflowSource;
  onChange: (value: CashOutflowSource) => void;
  disabled?: boolean;
  label?: string;
}

export const CashSourceSelector: React.FC<CashSourceSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Pay Cash From',
}) => {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-gray-700 block">{label}</label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('drawer')}
          className={cn(
            'flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all',
            value === 'drawer'
              ? 'border-[#10a37f] bg-emerald-50/70 ring-1 ring-[#10a37f]/30'
              : 'border-gray-200 bg-white hover:bg-gray-50',
            disabled && 'opacity-60 cursor-not-allowed'
          )}
        >
          <Banknote
            className={cn(
              'h-4 w-4 mt-0.5 shrink-0',
              value === 'drawer' ? 'text-[#0e906f]' : 'text-gray-400'
            )}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-gray-900">Counter Cash Drawer</p>
            <p className="text-[11px] text-gray-500 leading-tight mt-0.5">
              Deducts from today&apos;s Roznamcha drawer cash
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('external')}
          className={cn(
            'flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all',
            value === 'external'
              ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/25'
              : 'border-gray-200 bg-white hover:bg-gray-50',
            disabled && 'opacity-60 cursor-not-allowed'
          )}
        >
          <Building2
            className={cn(
              'h-4 w-4 mt-0.5 shrink-0',
              value === 'external' ? 'text-blue-600' : 'text-gray-400'
            )}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-gray-900">Safe / Personal Cash</p>
            <p className="text-[11px] text-gray-500 leading-tight mt-0.5">
              Paid outside counter (drawer balance unchanged)
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};

interface ClosedShiftGuardBannerProps {
  closedRegister: DailyRegister;
  selectedMode: ClosedShiftPostingMode | null;
  onSelectMode: (mode: ClosedShiftPostingMode) => void;
  canReopen: boolean;
  entryLabel?: string;
}

export const ClosedShiftGuardBanner: React.FC<ClosedShiftGuardBannerProps> = ({
  closedRegister,
  selectedMode,
  onSelectMode,
  canReopen,
  entryLabel = 'cash entry',
}) => {
  const nextDate = getNextBusinessDate(closedRegister.businessDate);

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 space-y-2.5">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-950">
          <p className="font-semibold">
            Today&apos;s Daily Register ({closedRegister.businessDate}) is already CLOSED
          </p>
          <p className="text-amber-800 mt-0.5 leading-relaxed">
            Closed at {closedRegister.closedAt || closedRegister.businessDate}. Choose how to
            record this {entryLabel} so your closed cash count stays accurate:
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onSelectMode('next_business_day')}
          className={cn(
            'flex items-start gap-2 p-2.5 rounded-lg border text-left transition-all',
            selectedMode === 'next_business_day'
              ? 'border-[#10a37f] bg-white ring-1 ring-[#10a37f]/35'
              : 'border-amber-200 bg-white/75 hover:bg-white'
          )}
        >
          <Calendar
            className={cn(
              'h-4 w-4 mt-0.5 shrink-0',
              selectedMode === 'next_business_day' ? 'text-[#0e906f]' : 'text-amber-600'
            )}
          />
          <div>
            <p className="text-xs font-semibold text-gray-900">
              Post to Next Day ({nextDate})
            </p>
            <p className="text-[11px] text-gray-500 leading-tight mt-0.5">
              Keep today locked; count in {nextDate} Roznamcha
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={!canReopen}
          onClick={() => onSelectMode('reopen_today')}
          className={cn(
            'flex items-start gap-2 p-2.5 rounded-lg border text-left transition-all',
            selectedMode === 'reopen_today'
              ? 'border-blue-500 bg-white ring-1 ring-blue-500/35'
              : 'border-amber-200 bg-white/75 hover:bg-white',
            !canReopen && 'opacity-50 cursor-not-allowed'
          )}
        >
          <RotateCcw
            className={cn(
              'h-4 w-4 mt-0.5 shrink-0',
              selectedMode === 'reopen_today' ? 'text-blue-600' : 'text-amber-600'
            )}
          />
          <div>
            <p className="text-xs font-semibold text-gray-900">Reopen Today &amp; Record</p>
            <p className="text-[11px] text-gray-500 leading-tight mt-0.5">
              {canReopen
                ? `Reopens ${closedRegister.businessDate} so you can re-close later`
                : 'Owner or Manager access required'}
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};
