import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Columns3, ArrowUp, ArrowDown, RotateCcw, Check } from '../icons';
import { Button } from '../ui/Button';
import type { Column } from './DataTable';

interface StoredColumnPrefs {
  order: string[];
  hidden: string[];
}

export interface ColumnControlItem {
  key: string;
  header: string;
  visible: boolean;
}

export interface TableColumnControl {
  items: ColumnControlItem[];
  visibleCount: number;
  totalCount: number;
  hasCustomizations: boolean;
  toggleColumn: (key: string) => void;
  moveColumn: (key: string, direction: 'up' | 'down') => void;
  resetColumns: () => void;
}

const STORAGE_PREFIX = 'munshi_table_cols_v1_';

function readStoredPrefs(tableId: string): StoredColumnPrefs | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${tableId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.order) && Array.isArray(parsed?.hidden)) {
      return { order: parsed.order, hidden: parsed.hidden };
    }
  } catch {}
  return null;
}

function writeStoredPrefs(tableId: string, prefs: StoredColumnPrefs) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${tableId}`, JSON.stringify(prefs));
  } catch {}
}

export function useTableColumns<T>(
  tableId: string,
  columns: Column<T>[]
): {
  visibleColumns: Column<T>[];
  columnControl: TableColumnControl;
} {
  const defaultKeys = useMemo(() => columns.map((c) => c.key), [columns]);
  const defaultKeysSig = defaultKeys.join('|');

  const [prefs, setPrefs] = useState<StoredColumnPrefs>(() => {
    const stored = readStoredPrefs(tableId);
    if (stored) {
      return stored;
    }
    return { order: defaultKeys, hidden: [] };
  });

  // Reconcile stored order with current column definitions (preserves saved order, appends any new columns)
  const normalizedOrder = useMemo(() => {
    const validSet = new Set(defaultKeys);
    const kept = prefs.order.filter((k) => validSet.has(k));
    const missing = defaultKeys.filter((k) => !kept.includes(k));
    return [...kept, ...missing];
  }, [prefs.order, defaultKeysSig]);

  const hiddenSet = useMemo(() => {
    const validSet = new Set(defaultKeys);
    return new Set(prefs.hidden.filter((k) => validSet.has(k)));
  }, [prefs.hidden, defaultKeysSig]);

  const persist = useCallback(
    (next: StoredColumnPrefs) => {
      setPrefs(next);
      writeStoredPrefs(tableId, next);
    },
    [tableId]
  );

  const toggleColumn = useCallback(
    (key: string) => {
      const nextHidden = new Set(hiddenSet);
      if (nextHidden.has(key)) {
        nextHidden.delete(key);
      } else {
        // Keep at least 1 column visible
        if (normalizedOrder.length - nextHidden.size <= 1) return;
        nextHidden.add(key);
      }
      persist({ order: normalizedOrder, hidden: Array.from(nextHidden) });
    },
    [hiddenSet, normalizedOrder, persist]
  );

  const moveColumn = useCallback(
    (key: string, direction: 'up' | 'down') => {
      const idx = normalizedOrder.indexOf(key);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= normalizedOrder.length) return;
      const nextOrder = [...normalizedOrder];
      const [moved] = nextOrder.splice(idx, 1);
      nextOrder.splice(targetIdx, 0, moved);
      persist({ order: nextOrder, hidden: Array.from(hiddenSet) });
    },
    [normalizedOrder, hiddenSet, persist]
  );

  const resetColumns = useCallback(() => {
    const next = { order: defaultKeys, hidden: [] };
    setPrefs(next);
    try {
      localStorage.removeItem(`${STORAGE_PREFIX}${tableId}`);
    } catch {}
  }, [defaultKeys, tableId]);

  const columnMap = useMemo(() => {
    const map = new Map<string, Column<T>>();
    columns.forEach((c) => map.set(c.key, c));
    return map;
  }, [columns]);

  const orderedColumns = useMemo(
    () => normalizedOrder.map((k) => columnMap.get(k)).filter((c): c is Column<T> => Boolean(c)),
    [normalizedOrder, columnMap]
  );

  const visibleColumns = useMemo(
    () => orderedColumns.filter((c) => !hiddenSet.has(c.key)),
    [orderedColumns, hiddenSet]
  );

  const hasCustomizations = useMemo(() => {
    if (hiddenSet.size > 0) return true;
    return normalizedOrder.some((k, i) => defaultKeys[i] !== k);
  }, [hiddenSet, normalizedOrder, defaultKeys]);

  const items: ColumnControlItem[] = useMemo(
    () =>
      orderedColumns.map((c) => ({
        key: c.key,
        header: c.header,
        visible: !hiddenSet.has(c.key),
      })),
    [orderedColumns, hiddenSet]
  );

  return {
    visibleColumns,
    columnControl: {
      items,
      visibleCount: visibleColumns.length,
      totalCount: orderedColumns.length,
      hasCustomizations,
      toggleColumn,
      moveColumn,
      resetColumns,
    },
  };
}

export const ColumnViewPopover: React.FC<{
  control: TableColumnControl;
  align?: 'left' | 'right';
}> = ({ control, align = 'right' }) => {
  const [open, setOpen] = useState(false);
  const [resolvedAlign, setResolvedAlign] = useState<'left' | 'right'>(align);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (containerRef.current && window.innerWidth < 640) {
      const rect = containerRef.current.getBoundingClientRect();
      setResolvedAlign(rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right');
    } else {
      setResolvedAlign(align);
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, align]);

  const isFiltered = control.visibleCount < control.totalCount;

  return (
    <div className="relative inline-block" ref={containerRef}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen((o) => !o)}
        leftIcon={<Columns3 className="w-3.5 h-3.5 text-[#4b5563]" />}
        className={`h-9 w-full ${control.hasCustomizations ? 'border-primary/50 text-[#1b1f1c]' : ''}`}
      >
        <span>Columns</span>
        {isFiltered && (
          <span className="font-mono tabular-nums text-[11px] text-primary">
            ({control.visibleCount}/{control.totalCount})
          </span>
        )}
      </Button>

      {open && (
        <div
          className={`absolute z-50 mt-1.5 w-64 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-[#dde5dc] shadow-xl p-2.5 ${
            resolvedAlign === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between px-1.5 pb-2 mb-1.5 border-b border-[#dde5dc]">
            <span className="text-xs font-bold text-[#1b1f1c]">Columns</span>
            {control.hasCustomizations && (
              <button
                type="button"
                onClick={control.resetColumns}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto space-y-0.5">
            {control.items.map((item, idx) => {
              const isLastVisible = item.visible && control.visibleCount <= 1;
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-1.5 px-1.5 py-1.5 rounded-lg hover:bg-[#f7f8f4] transition-colors"
                >
                  <button
                    type="button"
                    disabled={isLastVisible}
                    onClick={() => control.toggleColumn(item.key)}
                    className={`flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        item.visible
                          ? 'bg-primary border-primary text-white'
                          : 'bg-white border-[#cbd5cb] text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </span>
                    <span
                      className={`text-xs truncate ${
                        item.visible ? 'font-medium text-[#1b1f1c]' : 'text-[#9ca3af]'
                      }`}
                    >
                      {item.header}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => control.moveColumn(item.key, 'up')}
                      className="p-1 text-[#6b7280] hover:text-[#1b1f1c] hover:bg-[#e5ede6] rounded disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                      aria-label={`Move ${item.header} up`}
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === control.items.length - 1}
                      onClick={() => control.moveColumn(item.key, 'down')}
                      className="p-1 text-[#6b7280] hover:text-[#1b1f1c] hover:bg-[#e5ede6] rounded disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                      aria-label={`Move ${item.header} down`}
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
