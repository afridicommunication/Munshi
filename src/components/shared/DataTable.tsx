import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from '../icons';
import { EmptyState } from './EmptyState';
import { Select } from '../ui/Select';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  width?: string;
  className?: string;
  headerClassName?: string;
  noWrap?: boolean;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  onRowClick?: (item: T) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  isLoading?: boolean;
  pageSize?: number;
  minWidth?: string;
}

export function DataTable<T>({
  columns,
  data = [],
  keyExtractor,
  onRowClick,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter.',
  emptyActionLabel,
  onEmptyAction,
  isLoading = false,
  pageSize = 15,
  minWidth = 'min-w-[680px]',
}: DataTableProps<T>) {
  const [currentPage, setCurrentPage] = useState(1);
  const [activePageSize, setActivePageSize] = useState(pageSize);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const safeData = Array.isArray(data) ? data : [];

  // Deterministic dataset signature so filter changes reset to page 1 even if row count collides
  const firstKey = safeData.length > 0 ? keyExtractor(safeData[0]) : '';
  const lastKey = safeData.length > 1 ? keyExtractor(safeData[safeData.length - 1]) : firstKey;
  const dataSignature = `${safeData.length}:${firstKey}:${lastKey}`;

  useEffect(() => {
    setCurrentPage(1);
  }, [dataSignature, activePageSize]);

  const sortedData = React.useMemo(() => {
    if (!sortKey) return safeData;
    const activeCol = columns.find((c) => c.key === sortKey);
    const collator = new Intl.Collator(undefined, { numeric: true });
    const dir = sortDirection === 'asc' ? 1 : -1;
    // Schwartzian transform: compute sortValue once per row instead of O(N log N) times
    const keyed = safeData.map((row) => ({
      row,
      val: activeCol?.sortValue ? activeCol.sortValue(row) : (row as Record<string, unknown>)[sortKey],
    }));
    keyed.sort((a, b) => {
      const aVal = a.val;
      const bVal = b.val;
      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return (aVal - bVal) * dir;
      }
      return collator.compare(String(aVal), String(bVal)) * dir;
    });
    return keyed.map((k) => k.row);
  }, [safeData, sortKey, sortDirection, columns]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / activePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = sortedData.slice((safePage - 1) * activePageSize, safePage * activePageSize);

  const pageSizeOptions = React.useMemo(() => {
    const set = new Set<number>([15, 50, 100]);
    if (pageSize > 0) set.add(pageSize);
    return Array.from(set).sort((a, b) => a - b);
  }, [pageSize]);

  const handleSort = (key: string) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortKey(null);
      setSortDirection('asc');
    }
  };

  if (isLoading) {
    return (
      <div className="w-full bg-white border border-[#dde5dc] rounded-xl overflow-hidden">
        <div className="h-10 bg-[#f2f5ef] border-b border-[#dde5dc]" />
        <div className="p-6 space-y-3 animate-pulse">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-9 bg-[#f2f5ef] rounded w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!safeData || safeData.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={emptyActionLabel}
        onAction={onEmptyAction}
      />
    );
  }

  return (
    <div className="w-full bg-white border border-[#dde5dc] rounded-xl overflow-hidden flex flex-col">
      <div className="w-full overflow-x-auto">
        <table className={`w-full text-left border-collapse ${minWidth}`}>
          <thead>
            <tr className="h-10 bg-[#f2f5ef] border-b border-[#dde5dc] text-[11px] font-bold text-[#4b5563] uppercase tracking-wider select-none">
              {columns.map((col) => {
                const isSortable = col.sortable !== false && col.key !== 'actions';
                const isActiveSort = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    style={{ width: col.width }}
                    className={`px-4 py-2.5 font-semibold ${
                      col.noWrap !== false ? 'whitespace-nowrap' : ''
                    } ${
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                    } ${isSortable ? 'cursor-pointer hover:text-[#1b1f1c] transition-colors' : ''} ${
                      isActiveSort ? 'text-[#1b1f1c]' : ''
                    } ${col.headerClassName || ''}`}
                    onClick={() => isSortable && handleSort(col.key)}
                  >
                    <div
                      className={`flex items-center gap-1.5 ${
                        col.align === 'right'
                          ? 'justify-end'
                          : col.align === 'center'
                          ? 'justify-center'
                          : 'justify-start'
                      }`}
                    >
                      <span>{col.header}</span>
                      {isSortable &&
                        (isActiveSort ? (
                          sortDirection === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-primary shrink-0" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-primary shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-[#9ca3af] shrink-0" />
                        ))}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#dde5dc]/60 text-sm text-[#1b1f1c]">
            {paginatedData.map((row, idx) => (
              <tr
                key={keyExtractor(row)}
                onClick={() => onRowClick && onRowClick(row)}
                className={`transition-colors ${
                  idx % 2 === 1 ? 'bg-[#fcfdfa]' : 'bg-white'
                } hover:bg-[#eef7f0] ${onRowClick ? 'cursor-pointer' : ''}`}
              >
                {columns.map((col) => {
                  const rendered = col.render ? col.render(row) : (row as any)[col.key];
                  const plainTitle =
                    typeof rendered === 'string' || typeof rendered === 'number'
                      ? String(rendered)
                      : undefined;
                  const shouldClampCell = col.noWrap !== false && col.key !== 'actions';
                  return (
                    <td
                      key={col.key}
                      style={{ width: col.width }}
                      title={plainTitle}
                      className={`px-4 py-3 text-xs sm:text-sm ${
                        shouldClampCell ? 'whitespace-nowrap max-w-[280px] truncate' : ''
                      } ${
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                      } ${col.className || ''}`}
                    >
                      {rendered}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(totalPages > 1 || sortedData.length > 15) && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-2.5 bg-[#f7f8f4] border-t border-[#dde5dc] text-xs text-[#4b5563]">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-mono tabular-nums">
              {(safePage - 1) * activePageSize + 1}–{Math.min(safePage * activePageSize, sortedData.length)} of{' '}
              {sortedData.length.toLocaleString()}
            </span>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[#6b7280]">
              <span>Rows</span>
              <Select
                inline
                selectSize="xs"
                searchable={false}
                aria-label="Rows per page"
                value={String(activePageSize)}
                onChange={(e) => setActivePageSize(Number(e.target.value) || 15)}
                containerClassName="w-[68px]"
                className="font-mono font-semibold"
                options={pageSizeOptions.map((opt) => ({
                  value: String(opt),
                  label: String(opt),
                }))}
              />
            </div>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={safePage === 1}
                className="p-1.5 rounded hover:bg-[#dde5dc] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                aria-label="First page"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="p-1.5 rounded hover:bg-[#dde5dc] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono tabular-nums font-semibold">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="p-1.5 rounded hover:bg-[#dde5dc] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={safePage === totalPages}
                className="p-1.5 rounded hover:bg-[#dde5dc] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                aria-label="Last page"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
