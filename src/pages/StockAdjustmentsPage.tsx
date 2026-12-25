import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { PlusCircle, MapPin } from '../components/icons';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { AdjustStockDrawer } from '../components/drawers/AdjustStockDrawer';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
} from '../components/shared/DateRangeFilter';
import { StockAdjustment } from '../types';
import { useDebouncedValue } from '../hooks/useHardening';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedStockAdjustmentsApi } from '../lib/apiAdapter';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';

export const StockAdjustmentsPage: React.FC = () => {
  const {
    stockAdjustments,
    deleteStockAdjustment,
    currentUser,
    selectedProductForAdjustment,
    setSelectedProductForAdjustment,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();
  const canDelete = currentUser.role === 'owner' || currentUser.role === 'manager';

  const [searchQuery, setSearchQuery] = useState('');
  const [reasonFilter, setReasonFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);

  const debouncedQuery = useDebouncedValue(searchQuery, 150);
  const canUseServerAdjustments =
    isCloudSession &&
    isOnline &&
    backendConfig.mode === 'hybrid' &&
    reasonFilter === 'all' &&
    dateFilter.preset === 'all';

  const fetchServerAdjustments = useCallback(
    (page: number) =>
      fetchPaginatedStockAdjustmentsApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        shopId: activeShop?.shopId,
      }),
    [backendConfig.apiBaseUrl, debouncedQuery, activeShop?.shopId]
  );

  useEffect(() => {
    if (selectedProductForAdjustment) {
      setIsAdjustOpen(true);
    }
  }, [selectedProductForAdjustment]);

  const handleCloseAdjustDrawer = () => {
    setIsAdjustOpen(false);
    setSelectedProductForAdjustment(null);
  };

  const filteredAdjustments = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return stockAdjustments.filter((a) => {
      const matchesSearch =
        !q ||
        a.productName.toLowerCase().includes(q) ||
        a.sku.toLowerCase().includes(q) ||
        a.performedByName.toLowerCase().includes(q) ||
        (a.notes && a.notes.toLowerCase().includes(q));

      const matchesReason = reasonFilter === 'all' || a.reason === reasonFilter;
      const matchesDate = isDateInRange(a.createdAt, dateFilter);

      return matchesSearch && matchesReason && matchesDate;
    });
  }, [stockAdjustments, searchQuery, reasonFilter, dateFilter]);

  const serverAdjustments = useServerPaginatedQuery<StockAdjustment>({
    canFetch: canUseServerAdjustments,
    fetcher: fetchServerAdjustments,
    cachePrefix: 'stock-adjustments',
    defaultServerMode: true,
    optimisticItems: filteredAdjustments,
    getId: (a) => a.id,
    deps: [debouncedQuery, activeShop?.shopId],
  });

  const usingServerAdjustments = canUseServerAdjustments && serverAdjustments.serverMode;

  const columns: Column<StockAdjustment>[] = useMemo(
    () => [
      {
        key: 'createdAt',
        header: 'Date',
        sortable: true,
        render: (a) => (
          <span className="text-xs font-mono tabular-nums text-[#6b7280]">
            {a.createdAt.split(' ')[0]}
          </span>
        ),
      },
      {
        key: 'productName',
        header: 'Product',
        sortable: true,
        render: (a) => (
          <div>
            <div className="font-bold text-xs text-[#1b1f1c]">{a.productName}</div>
            <div className="flex items-center gap-1 text-[10px] text-primary font-mono mt-0.5">
              <MapPin className="w-3 h-3" />
              <span>{a.shelfNumber}</span>
            </div>
          </div>
        ),
      },
      {
        key: 'previousQuantity',
        header: 'Before',
        align: 'right',
        sortable: true,
        sortValue: (a) => a.previousQuantity,
        render: (a) => (
          <span className="text-xs text-[#6b7280] font-mono tabular-nums">{a.previousQuantity}</span>
        ),
      },
      {
        key: 'newQuantity',
        header: 'After',
        align: 'right',
        sortable: true,
        sortValue: (a) => a.newQuantity,
        render: (a) => (
          <span className="text-xs font-bold font-mono tabular-nums text-[#1b1f1c]">
            {a.newQuantity}
          </span>
        ),
      },
      {
        key: 'difference',
        header: 'Change',
        align: 'right',
        sortable: true,
        sortValue: (a) => a.difference,
        render: (a) => (
          <span
            className={`font-bold font-mono tabular-nums text-xs whitespace-nowrap ${
              a.difference < 0
                ? 'text-[#dc2626]'
                : a.difference > 0
                ? 'text-[#16a34a]'
                : 'text-[#6b7280]'
            }`}
          >
            {a.difference > 0 ? `+${a.difference}` : a.difference}
          </span>
        ),
      },
      {
        key: 'reason',
        header: 'Reason',
        sortable: true,
        render: (a) => (
          <span className="text-xs font-semibold text-[#b45309]">{a.reason}</span>
        ),
      },
      {
        key: 'performedByName',
        header: 'Staff',
        sortable: true,
        render: (a) => (
          <div>
            <div className="font-semibold text-xs text-[#1b1f1c]">{a.performedByName}</div>
            {a.notes && <div className="text-[10px] text-[#6b7280] truncate max-w-xs">{a.notes}</div>}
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
              render: (a: StockAdjustment) => (
                <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                  <ConfirmDeleteButton
                    ariaLabel={`Delete adjustment for ${a.productName}`}
                    onConfirm={() => {
                      deleteStockAdjustment(a.id);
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

  const { visibleColumns, columnControl } = useTableColumns('stock_adjustments', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock Adjustments"
        actions={
          (currentUser.role === 'owner' || currentUser.role === 'manager') && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => setIsAdjustOpen(true)}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Adjust Stock
            </Button>
          )
        }
      />

      <FilterBar
        searchPlaceholder="Search product, SKU, staff, notes..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'reason',
            label: 'Reason',
            value: reasonFilter,
            options: [
              { label: 'All Reasons', value: 'all' },
              { label: 'Damaged', value: 'Damaged' },
              { label: 'Lost', value: 'Lost' },
              { label: 'Missing', value: 'Missing' },
              { label: 'Counting error', value: 'Counting error' },
              { label: 'Unknown', value: 'Unknown' },
            ],
            onChange: setReasonFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={usingServerAdjustments ? serverAdjustments.total : filteredAdjustments.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerAdjustments}
        serverMode={serverAdjustments.serverMode}
        onToggleServerMode={serverAdjustments.setServerMode}
        page={serverAdjustments.page}
        totalPages={serverAdjustments.totalPages}
        total={serverAdjustments.total}
        isLoading={serverAdjustments.isLoading}
        error={serverAdjustments.error}
        onPageChange={serverAdjustments.setPage}
        onRefresh={serverAdjustments.refresh}
        label="Stock Adjustments"
      />

      <DataTable
        columns={visibleColumns}
        data={usingServerAdjustments ? serverAdjustments.items : filteredAdjustments}
        isLoading={usingServerAdjustments && serverAdjustments.isLoading}
        pageSize={20}
        keyExtractor={(a) => a.id}
        emptyTitle="No adjustments found"
        emptyActionLabel="Adjust Stock"
        onEmptyAction={() => setIsAdjustOpen(true)}
      />

      <AdjustStockDrawer
        isOpen={isAdjustOpen}
        onClose={handleCloseAdjustDrawer}
        product={selectedProductForAdjustment}
      />
    </div>
  );
};
