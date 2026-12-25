import React, { useState, useRef, useEffect } from 'react';
import { Calendar as CalendarIcon, ChevronDown, Check, X } from '../icons';

export type DatePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'this_year'
  | 'custom'
  | 'all';

export interface DateRangeValue {
  preset: DatePreset;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
}

export interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (val: DateRangeValue) => void;
  className?: string;
  align?: 'left' | 'right';
  showAllOption?: boolean;
  label?: string;
}

// Helper to format date string to YYYY-MM-DD in local time
export const formatLocalDate = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Calculate inclusive start & end YYYY-MM-DD bounds for presets
export const getPresetBounds = (
  preset: DatePreset,
  referenceNow: Date = new Date()
): { startDate: string; endDate: string } => {
  const now = new Date(referenceNow.getFullYear(), referenceNow.getMonth(), referenceNow.getDate());
  const todayStr = formatLocalDate(now);

  if (preset === 'today') {
    return { startDate: todayStr, endDate: todayStr };
  }

  if (preset === 'yesterday') {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const yestStr = formatLocalDate(yest);
    return { startDate: yestStr, endDate: yestStr };
  }

  if (preset === 'this_week') {
    // Current week starting Monday
    const day = now.getDay(); // 0 is Sunday, 1 is Monday...
    const diff = (day === 0 ? -6 : 1) - day;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diff);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { startDate: formatLocalDate(monday), endDate: formatLocalDate(sunday) };
  }

  if (preset === 'last_7_days') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { startDate: formatLocalDate(start), endDate: todayStr };
  }

  if (preset === 'last_30_days') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return { startDate: formatLocalDate(start), endDate: todayStr };
  }

  if (preset === 'this_month') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { startDate: formatLocalDate(firstDay), endDate: formatLocalDate(lastDay) };
  }

  if (preset === 'this_year') {
    const firstDay = new Date(now.getFullYear(), 0, 1);
    const lastDay = new Date(now.getFullYear(), 11, 31);
    return { startDate: formatLocalDate(firstDay), endDate: formatLocalDate(lastDay) };
  }

  return { startDate: '', endDate: '' };
};

export const resolveDateRangeBounds = (
  range: DateRangeValue
): { dateFrom?: string; dateTo?: string } => {
  if (range.preset === 'all') return {};
  if (range.preset === 'custom') {
    return {
      dateFrom: range.startDate || undefined,
      dateTo: range.endDate || undefined,
    };
  }
  const bounds = getPresetBounds(range.preset);
  return {
    dateFrom: bounds.startDate || undefined,
    dateTo: bounds.endDate || undefined,
  };
};

// Check if a date string falls inside the given DateRangeValue
export const isDateInRange = (
  dateInput: string | Date | undefined,
  range: DateRangeValue,
  referenceNow: Date = new Date()
): boolean => {
  if (range.preset === 'all') return true;
  if (!dateInput) return false;

  const dateStr =
    typeof dateInput === 'string'
      ? dateInput.split('T')[0].split(' ')[0]
      : formatLocalDate(dateInput);

  if (!dateStr) return false;

  if (range.preset === 'custom') {
    let start = range.startDate;
    let end = range.endDate;
    if (start && end && start > end) {
      [start, end] = [end, start];
    }
    if (start && end) return dateStr >= start && dateStr <= end;
    if (start) return dateStr >= start;
    if (end) return dateStr <= end;
    return true;
  }

  const { startDate, endDate } = getPresetBounds(range.preset, referenceNow);
  if (!startDate && !endDate) return true;
  return dateStr >= startDate && dateStr <= endDate;
};

// Format readable label for the trigger button
export const getRangeDisplayLabel = (value: DateRangeValue): string => {
  switch (value.preset) {
    case 'today':
      return 'Today';
    case 'yesterday':
      return 'Yesterday';
    case 'this_week':
      return 'This Week';
    case 'last_7_days':
      return 'Last 7 Days';
    case 'last_30_days':
      return 'Last 30 Days';
    case 'this_month':
      return 'This Month';
    case 'this_year':
      return 'All Year';
    case 'all':
      return 'All Time';
    case 'custom':
      if (value.startDate && value.endDate) {
        if (value.startDate === value.endDate) return value.startDate;
        return `${value.startDate} – ${value.endDate}`;
      }
      if (value.startDate) return `From ${value.startDate}`;
      if (value.endDate) return `Until ${value.endDate}`;
      return 'Custom';
    default:
      return 'Date';
  }
};

const PRESET_OPTIONS: Array<{ key: DatePreset; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'this_week', label: 'This Week' },
  { key: 'last_7_days', label: 'Last 7 Days' },
  { key: 'last_30_days', label: 'Last 30 Days' },
  { key: 'this_month', label: 'This Month' },
  { key: 'this_year', label: 'All Year' },
];

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({
  value,
  onChange,
  className = '',
  align = 'left',
  showAllOption = true,
  label,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [resolvedAlign, setResolvedAlign] = useState<'left' | 'right'>(align);
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next && containerRef.current && typeof window !== 'undefined') {
        if (window.innerWidth < 640) {
          const rect = containerRef.current.getBoundingClientRect();
          setResolvedAlign(rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right');
        } else {
          setResolvedAlign(align);
        }
      }
      return next;
    });
  };

  // Local draft state for custom dates until "Apply" is clicked
  const [customStart, setCustomStart] = useState(value.startDate || formatLocalDate(new Date()));
  const [customEnd, setCustomEnd] = useState(value.endDate || formatLocalDate(new Date()));

  useEffect(() => {
    if (value.startDate) setCustomStart(value.startDate);
    if (value.endDate) setCustomEnd(value.endDate);
  }, [value.startDate, value.endDate]);

  // Click outside + Escape listener
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectPreset = (preset: DatePreset) => {
    if (preset === 'all') {
      onChange({ preset: 'all' });
      setIsOpen(false);
      return;
    }

    if (preset === 'custom') {
      const start = customStart <= customEnd ? customStart : customEnd;
      const end = customStart <= customEnd ? customEnd : customStart;
      onChange({ preset: 'custom', startDate: start, endDate: end });
      return;
    }

    const { startDate, endDate } = getPresetBounds(preset);
    onChange({ preset, startDate, endDate });
    setIsOpen(false);
  };

  const handleApplyCustom = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const start = customStart && customEnd && customStart > customEnd ? customEnd : customStart;
    const end = customStart && customEnd && customStart > customEnd ? customStart : customEnd;
    setCustomStart(start);
    setCustomEnd(end);
    onChange({
      preset: 'custom',
      startDate: start,
      endDate: end,
    });
    setIsOpen(false);
  };

  const isCustomActive = value.preset === 'custom';
  const isFiltered = value.preset !== 'all';

  return (
    <div className={`relative inline-block text-left ${className}`} ref={containerRef}>
      {label && (
        <span className="block text-[11px] font-semibold text-[#6b7280] mb-1">{label}</span>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        onClick={toggleOpen}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`inline-flex w-full items-center justify-center sm:justify-between gap-2 h-9 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer shadow-2xs select-none ${
          isFiltered
            ? 'border-primary/40 bg-[#f0fdf7] text-[#1b1f1c] hover:bg-[#e6faef]'
            : 'border-[#dde5dc] bg-white hover:bg-[#f7f8f4] text-[#1b1f1c]'
        } ${isOpen ? 'ring-2 ring-primary/20' : ''}`}
      >
        <CalendarIcon
          className={`w-3.5 h-3.5 shrink-0 ${isFiltered ? 'text-primary' : 'text-[#6b7280]'}`}
        />
        <span className="truncate max-w-[160px] sm:max-w-[200px]">
          {getRangeDisplayLabel(value)}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#6b7280] transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div
          className={`absolute z-50 mt-1.5 w-[296px] max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-[#dde5dc] shadow-xl p-3 animate-in fade-in zoom-in-95 duration-100 ${
            resolvedAlign === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-[#dde5dc]">
            <span className="text-xs font-bold text-[#1b1f1c] flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-primary" /> Date Filter
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close date filter"
              className="p-1 text-[#9ca3af] hover:text-[#1b1f1c] rounded-md transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Quick Presets Grid */}
          <div className="grid grid-cols-2 gap-1.5 mb-3">
            {PRESET_OPTIONS.map((opt) => {
              const active = value.preset === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectPreset(opt.key)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1b1f1c] text-white font-semibold'
                      : 'bg-[#f7f8f4] hover:bg-[#dde5dc] text-[#1b1f1c]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}

            {showAllOption && (
              <button
                type="button"
                onClick={() => handleSelectPreset('all')}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                  value.preset === 'all'
                    ? 'bg-[#1b1f1c] text-white font-semibold'
                    : 'bg-[#f7f8f4] hover:bg-[#dde5dc] text-[#1b1f1c]'
                }`}
              >
                <span>All Time</span>
                {value.preset === 'all' && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            )}
          </div>

          {/* Custom Date Pickers */}
          <div className="pt-2.5 border-t border-[#dde5dc] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
                Custom
              </span>
              {isCustomActive && (
                <span className="text-[10px] bg-[#f0fdf7] text-primary font-bold px-1.5 py-0.5 rounded border border-primary/30">
                  Active
                </span>
              )}
            </div>

            <form onSubmit={handleApplyCustom} className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-[#6b7280] font-medium mb-1">
                    From
                  </label>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="w-full h-8 px-2 text-xs bg-[#f7f8f4] border border-[#dde5dc] rounded-md focus:outline-none focus:ring-1 focus:ring-primary focus:bg-white text-[#1b1f1c]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#6b7280] font-medium mb-1">
                    To
                  </label>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="w-full h-8 px-2 text-xs bg-[#f7f8f4] border border-[#dde5dc] rounded-md focus:outline-none focus:ring-1 focus:ring-primary focus:bg-white text-[#1b1f1c]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const todayStr = formatLocalDate(new Date());
                    setCustomStart(todayStr);
                    setCustomEnd(todayStr);
                    handleSelectPreset(showAllOption ? 'all' : 'today');
                  }}
                  className="text-[11px] text-[#6b7280] hover:text-[#1b1f1c] underline underline-offset-2 cursor-pointer"
                >
                  {showAllOption ? 'Clear' : 'Reset'}
                </button>

                <button
                  type="submit"
                  className="px-3 py-1 bg-[#1b1f1c] hover:bg-[#333a35] text-white text-xs font-semibold rounded-md shadow-2xs transition-colors cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
