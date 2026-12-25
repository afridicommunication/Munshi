import React, { useState, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { PlusCircle, MapPin } from '../components/icons';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { MoveStockDrawer } from '../components/drawers/MoveStockDrawer';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
} from '../components/shared/DateRangeFilter';
import { StockMovement } from '../types';
import { useDebouncedValue } from '../hooks/useHardening';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedStockMovementsApi } from '../lib/apiAdapter';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';

export const StockMovementsPage: React.FC = () => {
  const {
    stockMovements,
    shelves,
    deleteStockMovement,
    currentUser,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();
  const canDelete = currentUser.role === 'owner' || currentUser.role === 'manager';

  const [searchQuery, setSearchQuery] = useState('');
  const [shelfFilter, setShelfFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });
  const [isMoveOpen, setIsMoveOpen] = useState(false);

  const debouncedQuery = useDebouncedValue(searchQuery, 150);
  const canUseServerMovements =
    isCloudSession &&
    isOnline &&
    backendConfig.mode === 'hybrid' &&
    shelfFilter === 'all' &&
    dateFilter.preset === 'all';

  const fetchServerMovements = useCallback(
    (page: number) =>
      fetchPaginatedStockMovementsApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        shopId: activeShop?.shopId,
      }),
    [backendConfig.apiBaseUrl, debouncedQuery, activeShop?.shopId]
  );

  const filteredMovements = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return stockMovements.filter((m) => {
      const matchesSearch =
        !q ||
        m.productName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.performedByName.toLowerCase().includes(q);

      const matchesShelf =
        shelfFilter === 'all' || m.fromShelfId === shelfFilter || m.toShelfId === shelfFilter;

      const matchesDate = isDateInRange(m.createdAt, dateFilter);

      return matchesSearch && matchesShelf && matchesDate;
    });
  }, [stockMovements, searchQuery, shelfFilter, dateFilter]);

  const serverMovements = useServerPaginatedQuery<StockMovement>({
    canFetch: canUseServerMovements,
    fetcher: fetchServerMovements,
    cachePrefix: 'stock-movements',
    defaultServerMode: true,
    optimisticItems: filteredMovements,
    getId: (m) => m.id,
    deps: [debouncedQuery, activeShop?.shopId],
  });

  const usingServerMovements = canUseServerMovements && serverMovements.serverMode;

  const columns: Column<StockMovement>[] = useMemo(
    () => [
      {
        key: 'createdAt',
        header: 'Date',
        sortable: true,
        render: (m) => (
          <span className="text-xs font-mono tabular-nums text-[#6b7280]">
            {m.createdAt.split(' ')[0]}
          </span>
        ),
      },
      {
        key: 'productName',
        header: 'Product',
        sortable: true,
        render: (m) => <div className="font-bold text-xs text-[#1b1f1c]">{m.productName}</div>,
      },
      {
        key: 'fromShelfNumber',
        header: 'From Rack',
        sortable: true,
        render: (m) => (
          <span className="inline-flex items-center gap-1 text-xs font-semibold font-mono text-[#dc2626]">
            <MapPin className="w-3 h-3" />
            <span>{m.fromShelfNumber}</span>
          </span>
        ),
      },
      {
        key: 'toShelfNumber',
        header: 'To Rack',
        sortable: true,
        render: (m) => (
          <span className="inline-flex items-center gap-1 text-xs font-semibold font-mono text-[#16a34a]">
            <MapPin className="w-3 h-3" />
            <span>{m.toShelfNumber}</span>
          </span>
        ),
      },
      {
        key: 'quantity',
        header: 'Qty',
        align: 'right',
        sortable: true,
        sortValue: (m) => m.quantity,
        render: (m) => (
          <span className="font-bold font-mono tabular-nums text-xs text-[#1b1f1c] whitespace-nowrap">
            {m.quantity} pcs
          </span>
        ),
      },
      {
        key: 'performedByName',
        header: 'Staff',
        sortable: true,
        render: (m) => (
          <div>
            <div className="font-semibold text-xs text-[#1b1f1c]">{m.performedByName}</div>
            {m.notes && <div className="text-[10px] text-[#6b7280] truncate">{m.notes}</div>}
          </div>
        ),
      },
      ...(canDelete
        ? [
            {
              key: 'actions',
              header: 'Actions',
              align: 'right' as const,
              sortable: false,
              render: (m: StockMovement) => (
                <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                  <ConfirmDeleteButton
                    ariaLabel={`Delete movement for ${m.productName}`}
                    onConfirm={() => {
                      deleteStockMovement(m.id);
                    }}
                  />
                </div>
              ),
            },
          ]
        : []),
    ],
    [canDelete]
  );

  const { visibleColumns, columnControl } = useTableColumns('stock_movements', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock Movements"
        actions={
          <Button
            size="sm"
            variant="primary"
            onClick={() => setIsMoveOpen(true)}
            leftIcon={<PlusCircle className="w-4 h-4" />}
          >
            Move Stock
          </Button>
        }
      />

      <FilterBar
        searchPlaceholder="Search product, SKU, staff..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'shelf',
            label: 'Racks',
            value: shelfFilter,
            searchable: true,
            searchPlaceholder: 'Search racks...',
            options: [
              { label: 'All Racks', value: 'all' },
              ...shelves.map((s) => ({ label: s.shelfNumber, value: s.id })),
            ],
            onChange: setShelfFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={usingServerMovements ? serverMovements.total : filteredMovements.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerMovements}
        serverMode={serverMovements.serverMode}
        onToggleServerMode={serverMovements.setServerMode}
        page={serverMovements.page}
        totalPages={serverMovements.totalPages}
        total={serverMovements.total}
        isLoading={serverMovements.isLoading}
        error={serverMovements.error}
        onPageChange={serverMovements.setPage}
        onRefresh={serverMovements.refresh}
        label="Stock Movements"
      />

      <DataTable
        columns={visibleColumns}
        data={usingServerMovements ? serverMovements.items : filteredMovements}
        isLoading={usingServerMovements && serverMovements.isLoading}
        pageSize={20}
        keyExtractor={(m) => m.id}
        emptyTitle="No movements yet"
        emptyActionLabel="Move Stock"
        onEmptyAction={() => setIsMoveOpen(true)}
      />

      <MoveStockDrawer isOpen={isMoveOpen} onClose={() => setIsMoveOpen(false)} />
    </div>
  );
};
