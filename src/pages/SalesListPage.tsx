import React, { useState, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { Receipt, PlusCircle, Printer, RotateCcw, Edit2, Package } from '../components/icons';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { StatusBadge } from '../components/shared/StatusBadge';
import { ReceiptModal } from '../components/modals/ReceiptModal';
import {
  EditPaymentModeModal,
  type EditPaymentModeTarget,
} from '../components/modals/EditPaymentModeModal';
import { ReturnSaleItemsModal } from '../components/modals/ReturnSaleItemsModal';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
  resolveDateRangeBounds,
} from '../components/shared/DateRangeFilter';
import { Sale } from '../types';
import { useDebouncedValue } from '../hooks/useHardening';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedSalesApi } from '../lib/apiAdapter';
import { matchesSearch } from '../lib/hardening';
import { getSaleCustomerDisplay } from '../lib/customerHelpers';
import {
  formatPaymentBreakdownDetail,
  formatPaymentBreakdownShort,
  matchesPaymentMethodFilter,
} from '../lib/financialEngine';
import { SALE_PAYMENT_METHOD_FILTER_OPTIONS } from '../constants';
import { useFeature } from '../hooks/useFeature';
import { FeatureGate } from '../components/shared/FeatureGate';

export const SalesListPage: React.FC = () => {
  const {
    sales,
    dealers,
    reverseSale,
    deleteSale,
    currentUser,
    setActiveRoute,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();
  const posCheckout = useFeature('pos.checkout');
  const invoicePrinting = useFeature('pos.invoice_printing');
  const salesReversals = useFeature('sales.reversals');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });
  const [selectedSaleForReceipt, setSelectedSaleForReceipt] = useState<Sale | null>(null);
  const [saleToReverse, setSaleToReverse] = useState<Sale | null>(null);
  const [isReversing, setIsReversing] = useState(false);
  const [editModeTarget, setEditModeTarget] = useState<EditPaymentModeTarget | null>(null);
  const [saleToReturnItems, setSaleToReturnItems] = useState<Sale | null>(null);

  const debouncedQuery = useDebouncedValue(searchQuery, 150);
  const dateBounds = useMemo(() => resolveDateRangeBounds(dateFilter), [dateFilter]);
  const canUseServerSales = isCloudSession && isOnline && backendConfig.mode === 'hybrid';

  const fetchServerSales = useCallback(
    (page: number) =>
      fetchPaginatedSalesApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        status: statusFilter,
        paymentMethod: methodFilter,
        dateFrom: dateBounds.dateFrom,
        dateTo: dateBounds.dateTo,
        shopId: activeShop?.shopId,
      }),
    [
      backendConfig.apiBaseUrl,
      debouncedQuery,
      statusFilter,
      methodFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      activeShop?.shopId,
    ]
  );

  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      const isMatch = matchesSearch(
        debouncedQuery,
        sale.invoiceNumber,
        sale.dealerName,
        sale.customerName,
        sale.customerPhone,
        sale.notes,
        ...sale.items.map((it) => it.productName)
      );

      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'reversed'
          ? sale.isReversed
          : !sale.isReversed && sale.status === statusFilter;

      const matchesMethod = matchesPaymentMethodFilter(
        methodFilter === 'all' ? 'ALL' : methodFilter,
        sale.paymentMethod,
        sale.paymentBreakdown
      );

      const matchesDate = isDateInRange(sale.createdAt, dateFilter);

      return isMatch && matchesStatus && matchesMethod && matchesDate;
    });
  }, [sales, debouncedQuery, statusFilter, methodFilter, dateFilter]);

  const serverSales = useServerPaginatedQuery<Sale>({
    canFetch: canUseServerSales,
    fetcher: fetchServerSales,
    cachePrefix: 'sales',
    defaultServerMode: true,
    optimisticItems: filteredSales,
    getId: (s) => s.id,
    deps: [
      debouncedQuery,
      statusFilter,
      methodFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      activeShop?.shopId,
    ],
  });

  const handleReverseConfirm = (reason?: string) => {
    if (!saleToReverse) return;
    setIsReversing(true);
    reverseSale(saleToReverse.id, reason || 'Incorrect items billed');
    setIsReversing(false);
    setSaleToReverse(null);
    if (serverSales.serverMode) {
      serverSales.refresh();
    }
  };

  const columns: Column<Sale>[] = useMemo(
    () => [
      {
        key: 'invoiceNumber',
        header: 'Bill #',
        sortable: true,
        render: (sale) => (
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-bold text-xs text-[#1b1f1c]">{sale.invoiceNumber}</span>
            {sale.isReversed && (
              <span className="text-[10px] font-bold text-[#dc2626]">CANCELLED</span>
            )}
          </div>
        ),
      },
      {
        key: 'createdAt',
        header: 'Date',
        sortable: true,
        render: (sale) => (
          <span className="text-xs font-mono tabular-nums text-[#6b7280]">
            {sale.createdAt.split(' ')[0]}
          </span>
        ),
      },
      {
        key: 'dealerName',
        header: 'Customer',
        sortable: true,
        sortValue: (sale) => sale.customerName || sale.dealerName,
        render: (sale) => {
          const dealer = dealers.find((d) => d.id === sale.dealerId);
          const info = getSaleCustomerDisplay(sale, dealer);
          return (
            <div className="min-w-0 max-w-[230px]">
              <span
                dir="auto"
                title={info.primaryName}
                className="block font-semibold text-xs text-[#1b1f1c] truncate"
              >
                {info.primaryName}
              </span>
              {(sale.customerPhone || info.subtitle) && (
                <div className="text-[10px] text-[#6b7280] flex items-center gap-1 truncate">
                  {sale.customerPhone && (
                    <span className="font-mono text-[#4b5563]">{sale.customerPhone}</span>
                  )}
                  {sale.customerPhone && info.subtitle && <span>·</span>}
                  {info.subtitle && <span>{info.subtitle}</span>}
                </div>
              )}
            </div>
          );
        },
      },
      {
        key: 'items',
        header: 'Items',
        sortable: true,
        sortValue: (sale) => sale.items.reduce((s, i) => s + i.quantity, 0),
        render: (sale) => (
          <span className="text-xs font-mono tabular-nums text-[#4b5563]">
            {sale.items.length} ({sale.items.reduce((s, i) => s + i.quantity, 0)} pcs)
          </span>
        ),
      },
      {
        key: 'total',
        header: 'Total',
        align: 'right',
        sortable: true,
        sortValue: (sale) => sale.total,
        render: (sale) => (
          <div>
            <span className="font-bold font-mono tabular-nums text-xs text-[#1b1f1c] whitespace-nowrap">
              Rs. {sale.total.toLocaleString()}
            </span>
            {sale.amountPaid > 0 && (
              <div className="text-[10px] text-[#047857] font-mono">
                Paid {formatPaymentBreakdownShort(sale.paymentMethod, sale.paymentBreakdown)}
                {(sale.paymentBreakdown?.length || 0) >= 2
                  ? ` (${formatPaymentBreakdownDetail(sale.paymentMethod, sale.paymentBreakdown)})`
                  : ''}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'outstandingAmount',
        header: 'Due',
        align: 'right',
        sortable: true,
        sortValue: (sale) => (sale.isReversed ? 0 : sale.outstandingAmount),
        render: (sale) => (
          <span
            className={`font-bold font-mono tabular-nums text-xs whitespace-nowrap ${
              sale.outstandingAmount > 0 && !sale.isReversed ? 'text-[#dc2626]' : 'text-[#6b7280]'
            }`}
          >
            {sale.outstandingAmount > 0 && !sale.isReversed
              ? `Rs. ${sale.outstandingAmount.toLocaleString()}`
              : 'Settled'}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        sortable: true,
        sortValue: (sale) => (sale.isReversed ? 'reversed' : sale.status),
        render: (sale) => <StatusBadge status={sale.isReversed ? 'reversed' : sale.status} />,
      },
      ...(invoicePrinting.enabled || salesReversals.enabled
        ? [
            {
              key: 'actions',
              header: 'Actions',
              align: 'right' as const,
              sortable: false,
              render: (sale: Sale) => (
                <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                  {invoicePrinting.enabled && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setSelectedSaleForReceipt(sale)}
                        title="Receipt"
                        aria-label="Print receipt"
                      >
                        <Receipt className="w-4 h-4 text-primary" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setSelectedSaleForReceipt(sale)}
                        title="Print Invoice"
                        aria-label="Print invoice"
                      >
                        <Printer className="w-4 h-4 text-[#1b1f1c]" />
                      </Button>
                    </>
                  )}

                  {!sale.isReversed &&
                    sale.amountPaid > 0 &&
                    (currentUser.role === 'owner' ||
                      (currentUser.role === 'manager' &&
                        currentUser.permissionOverrides?.canDeleteOrReverse !== false) ||
                      currentUser.permissionOverrides?.canDeleteOrReverse) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setEditModeTarget({
                            targetType: 'sale',
                            id: sale.id,
                            docNumber: sale.invoiceNumber,
                            partyName: sale.customerName || sale.dealerName,
                            amount: sale.amountPaid,
                            currentMethod: sale.paymentMethod,
                          })
                        }
                        title="Change payment mode"
                        aria-label={`Change payment mode for ${sale.invoiceNumber}`}
                      >
                        <Edit2 className="w-4 h-4 text-[#4b5563]" />
                      </Button>
                    )}

                  {salesReversals.enabled &&
                    !sale.isReversed &&
                    sale.items.length > 0 &&
                    (currentUser.role === 'owner' ||
                      (currentUser.role === 'manager' &&
                        currentUser.permissionOverrides?.canDeleteOrReverse !== false) ||
                      currentUser.permissionOverrides?.canDeleteOrReverse) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setSaleToReturnItems(sale)}
                        title="Return items / edit qty"
                        aria-label={`Return items from ${sale.invoiceNumber}`}
                      >
                        <Package className="w-4 h-4 text-[#0d9488]" />
                      </Button>
                    )}

                  {salesReversals.enabled &&
                    !sale.isReversed &&
                    (currentUser.role === 'owner' || currentUser.role === 'manager') && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setSaleToReverse(sale)}
                        title="Cancel bill"
                        aria-label="Cancel bill"
                      >
                        <RotateCcw className="w-4 h-4 text-[#d97706]" />
                      </Button>
                    )}

                  {(currentUser.role === 'owner' ||
                    (currentUser.role === 'manager' && currentUser.permissionOverrides?.canDeleteOrReverse !== false) ||
                    currentUser.permissionOverrides?.canDeleteOrReverse) && (
                    <ConfirmDeleteButton
                      ariaLabel={`Delete ${sale.invoiceNumber}`}
                      onConfirm={() => {
                        deleteSale(sale.id);
                      }}
                    />
                  )}
                </div>
              ),
            },
          ]
        : []),
    ],
    [currentUser.role, dealers, invoicePrinting.enabled, salesReversals.enabled]
  );

  const { visibleColumns, columnControl } = useTableColumns('sales', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales"
        actions={
          <FeatureGate feature="pos.checkout" lockedBehavior="lock-button" lockedLabel="New Bill">
            <Button
              size="sm"
              variant="primary"
              onClick={() => setActiveRoute('/sales/new')}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              New Bill
            </Button>
          </FeatureGate>
        }
      />

      <FilterBar
        searchPlaceholder="Search bill #, customer, item..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            options: [
              { label: 'All Status', value: 'all' },
              { label: 'Paid', value: 'paid' },
              { label: 'Partial', value: 'partial' },
              { label: 'Due', value: 'outstanding' },
              { label: 'Cancelled', value: 'reversed' },
            ],
            onChange: setStatusFilter,
          },
          {
            key: 'method',
            label: 'Payment Mode',
            value: methodFilter,
            options: SALE_PAYMENT_METHOD_FILTER_OPTIONS,
            onChange: setMethodFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={serverSales.serverMode ? serverSales.total : filteredSales.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerSales}
        serverMode={serverSales.serverMode}
        onToggleServerMode={serverSales.setServerMode}
        page={serverSales.page}
        totalPages={serverSales.totalPages}
        total={serverSales.total}
        isLoading={serverSales.isLoading}
        error={serverSales.error}
        onPageChange={serverSales.setPage}
        onRefresh={serverSales.refresh}
        label="Full Sales History"
      />

      <DataTable
        columns={visibleColumns}
        data={serverSales.serverMode ? serverSales.items : filteredSales}
        isLoading={serverSales.serverMode && serverSales.isLoading}
        pageSize={serverSales.serverMode ? 50 : 15}
        keyExtractor={(s) => s.id}
        emptyTitle="No bills found"
        emptyActionLabel={posCheckout.enabled ? 'New Bill' : undefined}
        onEmptyAction={posCheckout.enabled ? () => setActiveRoute('/sales/new') : undefined}
        onRowClick={invoicePrinting.enabled ? (sale) => setSelectedSaleForReceipt(sale) : undefined}
      />

      <ReceiptModal
        isOpen={!!selectedSaleForReceipt}
        onClose={() => setSelectedSaleForReceipt(null)}
        type="receipt"
        sale={selectedSaleForReceipt}
      />

      <EditPaymentModeModal
        isOpen={!!editModeTarget}
        onClose={() => setEditModeTarget(null)}
        target={editModeTarget}
      />

      <ReturnSaleItemsModal
        isOpen={!!saleToReturnItems}
        onClose={() => setSaleToReturnItems(null)}
        sale={saleToReturnItems}
      />

      <ConfirmDialog
        isOpen={!!saleToReverse}
        onClose={() => setSaleToReverse(null)}
        onConfirm={handleReverseConfirm}
        title="Cancel Bill"
        message={
          saleToReverse
            ? `Cancel ${saleToReverse.invoiceNumber}? Stock will be restored and Rs. ${(saleToReverse.total ?? 0).toLocaleString()} deducted from ${saleToReverse.customerName || saleToReverse.dealerName}.`
            : ''
        }
        confirmLabel="Cancel Bill"
        confirmVariant="destructive"
        requireReason={true}
        reasonPlaceholder="Reason..."
        isLoading={isReversing}
      />
    </div>
  );
};
