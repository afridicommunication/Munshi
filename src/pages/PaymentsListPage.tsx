import React, { useState, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { PlusCircle, Edit2 } from '../components/icons';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { RecordPaymentDrawer } from '../components/drawers/RecordPaymentDrawer';
import {
  EditPaymentModeModal,
  type EditPaymentModeTarget,
} from '../components/modals/EditPaymentModeModal';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
  resolveDateRangeBounds,
} from '../components/shared/DateRangeFilter';
import { Payment } from '../types';
import {
  matchesPaymentMethodFilter,
} from '../lib/financialEngine';
import { PaymentMethodBadge } from '../components/shared/PaymentMethodBadge';
import { PAYMENT_METHOD_FILTER_OPTIONS } from '../constants';
import { useFeature } from '../hooks/useFeature';
import { FeatureGate } from '../components/shared/FeatureGate';
import { useDebouncedValue } from '../hooks/useHardening';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedPaymentsApi } from '../lib/apiAdapter';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';

export const PaymentsListPage: React.FC = () => {
  const {
    payments,
    deletePayment,
    currentUser,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();
  const paymentsReceipts = useFeature('payments.receipts');
  const canDelete =
    currentUser.role === 'owner' ||
    (currentUser.role === 'manager' && currentUser.permissionOverrides?.canDeleteOrReverse !== false) ||
    !!currentUser.permissionOverrides?.canDeleteOrReverse;

  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [editModeTarget, setEditModeTarget] = useState<EditPaymentModeTarget | null>(null);

  const debouncedQuery = useDebouncedValue(searchQuery, 150);
  const dateBounds = useMemo(() => resolveDateRangeBounds(dateFilter), [dateFilter]);
  const canUseServerPayments =
    isCloudSession && isOnline && backendConfig.mode === 'hybrid';

  const fetchServerPayments = useCallback(
    (page: number) =>
      fetchPaginatedPaymentsApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        method: methodFilter !== 'all' ? methodFilter : undefined,
        dateFrom: dateBounds.dateFrom,
        dateTo: dateBounds.dateTo,
        shopId: activeShop?.shopId,
      }),
    [
      backendConfig.apiBaseUrl,
      debouncedQuery,
      methodFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      activeShop?.shopId,
    ]
  );

  const filteredPayments = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return payments.filter((p) => {
      const matchesSearch =
        !q ||
        p.paymentNumber.toLowerCase().includes(q) ||
        p.dealerName.toLowerCase().includes(q) ||
        (p.referenceNumber && p.referenceNumber.toLowerCase().includes(q));

      const matchesMethod = matchesPaymentMethodFilter(
        methodFilter === 'all' ? 'ALL' : methodFilter,
        p.paymentMethod,
        p.paymentBreakdown
      );
      const matchesDate = isDateInRange(p.receivedAt, dateFilter);

      return matchesSearch && matchesMethod && matchesDate;
    });
  }, [payments, searchQuery, methodFilter, dateFilter]);

  const serverPayments = useServerPaginatedQuery<Payment>({
    canFetch: canUseServerPayments,
    fetcher: fetchServerPayments,
    cachePrefix: 'payments',
    defaultServerMode: true,
    optimisticItems: filteredPayments,
    getId: (p) => p.id,
    deps: [
      debouncedQuery,
      methodFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      activeShop?.shopId,
    ],
  });

  const usingServerPayments = canUseServerPayments && serverPayments.serverMode;

  const columns: Column<Payment>[] = useMemo(
    () => [
      {
        key: 'paymentNumber',
        header: 'Receipt #',
        sortable: true,
        render: (p) => (
          <span className="font-mono font-bold text-xs text-[#1b1f1c]">{p.paymentNumber}</span>
        ),
      },
      {
        key: 'receivedAt',
        header: 'Date',
        sortable: true,
        render: (p) => (
          <span className="text-xs font-mono tabular-nums text-[#6b7280]">
            {p.receivedAt.split(' ')[0]}
          </span>
        ),
      },
      {
        key: 'dealerName',
        header: 'Dealer',
        sortable: true,
        render: (p) => (
          <span className="font-semibold text-xs text-[#1b1f1c]">{p.dealerName}</span>
        ),
      },
      {
        key: 'paymentMethod',
        header: 'Method',
        sortable: true,
        render: (p) => (
          <PaymentMethodBadge
            paymentMethod={p.paymentMethod}
            paymentBreakdown={p.paymentBreakdown}
          />
        ),
      },
      {
        key: 'referenceNumber',
        header: 'Ref',
        sortable: true,
        render: (p) => (
          <span className="font-mono text-xs text-[#6b7280]">{p.referenceNumber || '—'}</span>
        ),
      },
      {
        key: 'allocations',
        header: 'Bills',
        sortable: true,
        sortValue: (p) => p.allocations?.length || 0,
        render: (p) => (
          <span className="text-xs text-[#4b5563]">
            {p.allocations && p.allocations.length > 0
              ? `${p.allocations.length} bill${p.allocations.length > 1 ? 's' : ''}`
              : 'Account'}
          </span>
        ),
      },
      {
        key: 'amount',
        header: 'Amount',
        align: 'right',
        sortable: true,
        sortValue: (p) => p.amount,
        render: (p) => (
          <span className="font-bold font-mono tabular-nums text-xs text-[#16a34a] whitespace-nowrap">
            Rs. {p.amount.toLocaleString()}
          </span>
        ),
      },
      ...(canDelete
        ? [
            {
              key: 'actions',
              header: 'Actions',
              align: 'right' as const,
              sortable: false,
              render: (p: Payment) => (
                <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                  {!p.isReversed && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setEditModeTarget({
                          targetType: 'payment',
                          id: p.id,
                          docNumber: p.paymentNumber,
                          partyName: p.dealerName,
                          amount: p.amount,
                          currentMethod: p.paymentMethod,
                          currentReference: p.referenceNumber,
                        })
                      }
                      title="Change payment mode"
                      aria-label={`Change payment mode for ${p.paymentNumber}`}
                    >
                      <Edit2 className="w-4 h-4 text-[#4b5563]" />
                    </Button>
                  )}
                  <ConfirmDeleteButton
                    ariaLabel={`Delete ${p.paymentNumber}`}
                    onConfirm={() => {
                      deletePayment(p.id);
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

  const { visibleColumns, columnControl } = useTableColumns('payments', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payments"
        actions={
          <FeatureGate feature="payments.receipts" lockedBehavior="lock-button" lockedLabel="Collect Cash">
            <Button
              size="sm"
              variant="primary"
              onClick={() => setIsRecordOpen(true)}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Collect Cash
            </Button>
          </FeatureGate>
        }
      />

      <FilterBar
        searchPlaceholder="Search receipt #, dealer, ref..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'method',
            label: 'Method',
            value: methodFilter,
            options: PAYMENT_METHOD_FILTER_OPTIONS,
            onChange: setMethodFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={usingServerPayments ? serverPayments.total : filteredPayments.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerPayments}
        serverMode={serverPayments.serverMode}
        onToggleServerMode={serverPayments.setServerMode}
        page={serverPayments.page}
        totalPages={serverPayments.totalPages}
        total={serverPayments.total}
        isLoading={serverPayments.isLoading}
        error={serverPayments.error}
        onPageChange={serverPayments.setPage}
        onRefresh={serverPayments.refresh}
        label="Payments"
      />

      <DataTable
        columns={visibleColumns}
        data={usingServerPayments ? serverPayments.items : filteredPayments}
        isLoading={usingServerPayments && serverPayments.isLoading}
        pageSize={20}
        keyExtractor={(p) => p.id}
        emptyTitle="No payments found"
        emptyActionLabel={paymentsReceipts.enabled ? 'Collect Cash' : undefined}
        onEmptyAction={paymentsReceipts.enabled ? () => setIsRecordOpen(true) : undefined}
      />

      <RecordPaymentDrawer isOpen={isRecordOpen} onClose={() => setIsRecordOpen(false)} />

      <EditPaymentModeModal
        isOpen={!!editModeTarget}
        onClose={() => setEditModeTarget(null)}
        target={editModeTarget}
      />
    </div>
  );
};
