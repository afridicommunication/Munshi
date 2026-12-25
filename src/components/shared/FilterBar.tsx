import React from 'react';
import { Search, Download, RefreshCw, X, RotateCcw } from '../icons';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { ColumnViewPopover, TableColumnControl } from './ColumnViewControl';

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterItem {
  id?: string;
  key?: string;
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (val: string) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
}

export interface FilterBarProps {
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  filters?: FilterItem[];
  totalCount?: number;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  onExport?: () => void;
  onRefresh?: () => void;
  rightActions?: React.ReactNode;
  columnControl?: TableColumnControl;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchPlaceholder = 'Search...',
  searchValue = '',
  onSearchChange,
  filters,
  totalCount,
  hasActiveFilters,
  onResetFilters,
  onExport,
  onRefresh,
  rightActions,
  columnControl,
}) => {
  const filterCount = filters?.length ?? 0;
  const hasManyFilters = filterCount > 4;
  const showReset =
    Boolean(onResetFilters) &&
    (hasActiveFilters ??
      Boolean(
        searchValue.trim() || filters?.some((f) => f.value !== 'all' && f.value !== 'ALL')
      ));

  const renderSelect = (f: FilterItem, idx: number, wideGrid: boolean) => {
    const hasAllOpt = f.options.some((opt) => opt.value === 'all' || opt.value === 'ALL');
    const normalizedOptions = hasAllOpt
      ? f.options
      : [{ label: `All ${f.label}`, value: 'all' }, ...f.options];
    const isActive = f.value !== 'all' && f.value !== 'ALL';

    return (
      <Select
        key={f.id || f.key || `filter-${f.label}-${idx}`}
        inline
        selectSize="sm"
        aria-label={f.label}
        value={f.value}
        onChange={(e) => f.onChange(e.target.value)}
        options={normalizedOptions}
        searchable={f.searchable}
        searchPlaceholder={f.searchPlaceholder || `Search ${f.label.toLowerCase()}...`}
        containerClassName={
          wideGrid
            ? 'w-full min-w-0 xl:w-auto xl:min-w-[130px] xl:max-w-[195px]'
            : 'w-full sm:w-auto sm:min-w-[130px] sm:max-w-[200px]'
        }
        className={
          isActive
            ? 'bg-[#f0fdf4] border-primary/50 text-[#1b1f1c] font-semibold'
            : 'bg-[#f7f8f4]'
        }
      />
    );
  };

  const renderUtilityControls = () => (
    <>
      {rightActions}

      {columnControl && <ColumnViewPopover control={columnControl} align="right" />}

      {showReset && onResetFilters && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onResetFilters}
          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
          className="h-9 text-[#4b5563] hover:text-[#1b1f1c]"
        >
          Reset
        </Button>
      )}

      {onRefresh && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onRefresh}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh
        </Button>
      )}

      {onExport && (
        <Button
          variant="outline"
          size="sm"
          onClick={onExport}
          leftIcon={<Download className="w-3.5 h-3.5" />}
        >
          Export
        </Button>
      )}

      {totalCount !== undefined && (
        <span
          className="inline-flex items-center justify-center h-9 px-2.5 rounded-lg bg-[#f2f5ef] border border-[#dde5dc] text-xs font-mono font-semibold tabular-nums text-[#4b5563] whitespace-nowrap shrink-0"
          title="Matching records"
        >
          {totalCount.toLocaleString()}
        </span>
      )}
    </>
  );

  if (hasManyFilters) {
    return (
      <div className="bg-white border border-[#dde5dc] rounded-xl p-3 space-y-2.5">
        {/* Top Row: Search Input + Date/Column/Count Utilities */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          {onSearchChange && (
            <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6b7280]" />
              <input
                type="text"
                dir="auto"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full h-9 pl-9 pr-8 bg-[#f7f8f4] text-base sm:text-sm text-[#1b1f1c] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary focus:bg-white placeholder:text-[#9ca3af] transition-colors"
              />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#9ca3af] hover:text-[#1b1f1c] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto shrink-0">
            {renderUtilityControls()}
          </div>
        </div>

        {/* Dedicated Clean Filter Strip */}
        <div className="border-t border-[#eef2ed] pt-2.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:flex xl:flex-wrap xl:items-center gap-2">
          {filters?.map((f, idx) => renderSelect(f, idx, true))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#dde5dc] rounded-xl p-3 flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2.5">
      {/* Search Input (never crushes below 240px on desktop) */}
      {onSearchChange && (
        <div className="relative w-full lg:flex-1 lg:min-w-[240px] lg:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6b7280]" />
          <input
            type="text"
            dir="auto"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-9 pl-9 pr-8 bg-[#f7f8f4] text-base sm:text-sm text-[#1b1f1c] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary focus:bg-white placeholder:text-[#9ca3af] transition-colors"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#9ca3af] hover:text-[#1b1f1c] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Controls Strip: 50/50 Grid on mobile, clean wrap row on sm+ */}
      <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center lg:ml-auto [&>*]:w-full sm:[&>*]:w-auto max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
        {filters?.map((f, idx) => renderSelect(f, idx, false))}
        {renderUtilityControls()}
      </div>
    </div>
  );
};
