import React, { useMemo, useState, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  Banknote,
  CreditCard,
  PlusCircle,
  Receipt,
  RotateCcw,
  TrendingUp,
} from '../components/icons';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { PageHeader } from '../components/ui/PageSection';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
  resolveDateRangeBounds,
} from '../components/shared/DateRangeFilter';
import {
  AddExpenseDrawer,
  EXPENSE_CATEGORIES,
} from '../components/drawers/AddExpenseDrawer';
import { matchesSearch } from '../lib/hardening';
import { useDebouncedValue } from '../hooks/useHardening';
import { Expense } from '../types';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedExpensesApi } from '../lib/apiAdapter';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';
import {
  canUserViewBranchFinancials,
  isRestrictedBranchStaff,
} from '../config/ownerPortal';

const CATEGORY_BADGE_VARIANT: Record<
  Expense['category'],
  'default' | 'accent' | 'warning' | 'danger' | 'success'
> = {
  'Utility Bills': 'warning',
  'Wi-Fi & Internet': 'accent',
  'Food & Tea': 'success',
  'Shop Rent': 'danger',
  'Salaries & Wages': 'danger',
  'Courier & Rider': 'accent',
  'Repair & Maintenance': 'warning',
  Other: 'default',
};

export const ExpensesPage: React.FC = () => {
  const {
    expenses,
    reverseExpense,
    deleteExpense,
    currentUser,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();

  const isStaff = isRestrictedBranchStaff(currentUser.role);
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const canManageExpenses =
    !isStaff &&
    (currentUser.role === 'owner' ||
      (currentUser.role === 'manager' &&
        currentUser.permissionOverrides?.canDeleteOrReverse !== false) ||
      !!currentUser.permissionOverrides?.canDeleteOrReverse);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [expenseToReverse, setExpenseToReverse] = useState<Expense | null>(null);
  const [isReversing, setIsReversing] = useState(false);

  const debouncedQuery = useDebouncedValue(searchQuery, 150);
  const dateBounds = useMemo(() => resolveDateRangeBounds(dateFilter), [dateFilter]);

  const canUseServerExpenses =
    isCloudSession &&
    isOnline &&
    backendConfig.mode === 'hybrid' &&
    methodFilter === 'all' &&
    statusFilter !== 'reversed';

  const fetchServerExpenses = useCallback(
    (page: number) =>
      fetchPaginatedExpensesApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        dateFrom: dateBounds.dateFrom,
        dateTo: dateBounds.dateTo,
        includeReversed: statusFilter === 'all',
        shopId: activeShop?.shopId,
      }),
    [
      backendConfig.apiBaseUrl,
      debouncedQuery,
      categoryFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      statusFilter,
      activeShop?.shopId,
    ]
  );

  const filteredExpenses = useMemo(() => {
    return [...expenses]
      .filter((exp) => {
        const matchesQ = matchesSearch(
          debouncedQuery,
          exp.expenseNumber,
          exp.title,
          exp.category,
          exp.referenceNumber,
          exp.notes,
          exp.recordedByName
        );
        const matchesCat = categoryFilter === 'all' || exp.category === categoryFilter;
        const matchesMethod = methodFilter === 'all' || exp.paymentMethod === methodFilter;
        const matchesStatus =
          statusFilter === 'all'
            ? true
            : statusFilter === 'active'
            ? !exp.isReversed
            : Boolean(exp.isReversed);
        const matchesDate = isDateInRange(`${exp.expenseDate} 12:00`, dateFilter);
        return matchesQ && matchesCat && matchesMethod && matchesStatus && matchesDate;
      })
      .sort((a, b) => {
        const dateDiff = b.expenseDate.localeCompare(a.expenseDate);
        if (dateDiff !== 0) return dateDiff;
        return b.recordedAt.localeCompare(a.recordedAt);
      });
  }, [expenses, debouncedQuery, categoryFilter, methodFilter, statusFilter, dateFilter]);

  const serverExpenses = useServerPaginatedQuery<Expense>({
    canFetch: canUseServerExpenses,
    fetcher: fetchServerExpenses,
    cachePrefix: 'expenses',
    defaultServerMode: true,
    optimisticItems: filteredExpenses,
    getId: (e) => e.id,
    deps: [
      debouncedQuery,
      categoryFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      statusFilter,
      activeShop?.shopId,
    ],
  });

  const usingServerExpenses = canUseServerExpenses && serverExpenses.serverMode;

  const summary = useMemo(() => {
    const active = filteredExpenses.filter((e) => !e.isReversed);
    let total = 0;
    let cashTotal = 0;
    let nonCashTotal = 0;
    const byCat = new Map<string, number>();

    for (const exp of active) {
      total += exp.amount;
      if (exp.paymentMethod === 'Cash') cashTotal += exp.amount;
      else nonCashTotal += exp.amount;
      byCat.set(exp.category, (byCat.get(exp.category) || 0) + exp.amount);
    }

    let topCategory = 'None yet';
    let topCategoryTotal = 0;
    byCat.forEach((val, cat) => {
      if (val > topCategoryTotal) {
        topCategory = cat;
        topCategoryTotal = val;
      }
    });

    return {
      activeCount: active.length,
      total,
      cashTotal,
      nonCashTotal,
      topCategory,
      topCategoryTotal,
    };
  }, [filteredExpenses]);

  const handleReverseConfirm = (reason?: string) => {
    if (!expenseToReverse) return;
    setIsReversing(true);
    reverseExpense(expenseToReverse.id, reason || 'Incorrect expense entry');
    setIsReversing(false);
    setExpenseToReverse(null);
  };

  const columns: Column<Expense>[] = useMemo(
    () => [
      {
        key: 'expenseNumber',
        header: 'Voucher #',
        sortable: true,
        render: (exp) => (
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-bold text-xs text-[#1b1f1c]">
              {exp.expenseNumber}
            </span>
            {exp.isReversed && (
              <span className="text-[10px] font-bold text-[#dc2626] uppercase">Reversed</span>
            )}
          </div>
        ),
      },
      {
        key: 'expenseDate',
        header: 'Date',
        sortable: true,
        render: (exp) => (
          <span className="text-xs font-mono tabular-nums text-[#6b7280]">{exp.expenseDate}</span>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        sortable: true,
        render: (exp) => (
          <Badge variant={CATEGORY_BADGE_VARIANT[exp.category] || 'default'} size="sm">
            {exp.category}
          </Badge>
        ),
      },
      {
        key: 'title',
        header: 'Description & Ref',
        sortable: true,
        render: (exp) => (
          <div className="min-w-0 max-w-[320px]">
            <div
              className={`font-semibold text-xs truncate ${
                exp.isReversed ? 'line-through text-[#9ca3af]' : 'text-[#1b1f1c]'
              }`}
              title={exp.title}
            >
              {exp.title}
            </div>
            <div className="text-[11px] text-[#6b7280] truncate">
              {exp.isReversed && exp.reversalReason
                ? `Reversed: ${exp.reversalReason}`
                : [exp.referenceNumber ? `Ref: ${exp.referenceNumber}` : '', exp.notes || '']
                    .filter(Boolean)
                    .join(' · ') || '—'}
            </div>
          </div>
        ),
      },
      {
        key: 'paymentMethod',
        header: 'Paid Via',
        sortable: true,
        render: (exp) => (
          <Badge variant={exp.paymentMethod === 'Cash' ? 'warning' : 'default'} size="sm">
            {exp.paymentMethod}
          </Badge>
        ),
      },
      {
        key: 'recordedByName',
        header: 'Recorded By',
        sortable: true,
        render: (exp) => <span className="text-xs text-[#4b5563]">{exp.recordedByName}</span>,
      },
      {
        key: 'amount',
        header: 'Amount',
        align: 'right',
        sortable: true,
        render: (exp) => (
          <span
            className={`font-mono font-bold text-xs tabular-nums ${
              exp.isReversed ? 'line-through text-[#9ca3af]' : 'text-[#dc2626]'
            }`}
          >
            -Rs. {exp.amount.toLocaleString()}
          </span>
        ),
      },
      ...(canManageExpenses
        ? [
            {
              key: 'actions',
              header: 'Actions',
              align: 'right' as const,
              sortable: false,
              render: (exp: Expense) => (
                <div
                  className="flex items-center justify-end gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!exp.isReversed && (
                    <Button
                      size="xs"
                      variant="outline"
                      leftIcon={<RotateCcw className="w-3 h-3" />}
                      onClick={() => setExpenseToReverse(exp)}
                    >
                      Reverse
                    </Button>
                  )}
                  <ConfirmDeleteButton
                    ariaLabel={`Delete ${exp.expenseNumber}`}
                    onConfirm={() => {
                      deleteExpense(exp.id);
                    }}
                  />
                </div>
              ),
            },
          ]
        : []),
    ],
    [canManageExpenses, deleteExpense]
  );

  const { visibleColumns, columnControl } = useTableColumns('expenses_v1', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Shop Expenses"
        actions={
          <Button
            size="sm"
            variant="primary"
            onClick={() => setIsAddOpen(true)}
            leftIcon={<PlusCircle className="w-4 h-4" />}
          >
            Add Expense
          </Button>
        }
      />

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
              Total Expenses
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#dc2626] mt-1">
              Rs. {summary.total.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#6b7280] mt-0.5">
              {summary.activeCount} active voucher{summary.activeCount === 1 ? '' : 's'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#fef2f2] text-[#dc2626] flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
              Paid via Cash Drawer
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#b45309] mt-1">
              Rs. {summary.cashTotal.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#6b7280] mt-0.5">Deducts in Daily Closing</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#fffbeb] text-[#d97706] flex items-center justify-center shrink-0">
            <Banknote className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
              Bank / Digital / Cheque
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#1b1f1c] mt-1">
              Rs. {summary.nonCashTotal.toLocaleString()}
            </p>
            <p className="text-[11px] text-[#6b7280] mt-0.5">
              {canViewFinancials ? 'Deducts from Net Profit only' : 'Paid outside cash drawer'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#eff6ff] text-[#2563eb] flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
              Top Category
            </p>
            <p className="text-base font-bold text-[#1b1f1c] mt-1 truncate" title={summary.topCategory}>
              {summary.topCategory}
            </p>
            <p className="text-[11px] font-mono text-[#6b7280] mt-0.5">
              {summary.topCategoryTotal > 0
                ? `Rs. ${summary.topCategoryTotal.toLocaleString()}`
                : 'No spending recorded'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#f0fdf4] text-[#0d9488] flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      <FilterBar
        searchPlaceholder="Search voucher #, utility bill, Wi-Fi, tea..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'category',
            label: 'Category',
            value: categoryFilter,
            onChange: setCategoryFilter,
            options: [
              { label: 'All Categories', value: 'all' },
              ...EXPENSE_CATEGORIES.map((c) => ({ label: c, value: c })),
            ],
          },
          {
            key: 'method',
            label: 'Paid Via',
            value: methodFilter,
            onChange: setMethodFilter,
            options: [
              { label: 'All Modes', value: 'all' },
              { label: 'Cash', value: 'Cash' },
              { label: 'Bank Transfer', value: 'Bank Transfer' },
              { label: 'Easypaisa', value: 'Easypaisa' },
              { label: 'JazzCash', value: 'JazzCash' },
              { label: 'Cheque', value: 'Cheque' },
            ],
          },
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { label: 'All Vouchers', value: 'all' },
              { label: 'Active Only', value: 'active' },
              { label: 'Reversed Only', value: 'reversed' },
            ],
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={usingServerExpenses ? serverExpenses.total : filteredExpenses.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerExpenses}
        serverMode={serverExpenses.serverMode}
        onToggleServerMode={serverExpenses.setServerMode}
        page={serverExpenses.page}
        totalPages={serverExpenses.totalPages}
        total={serverExpenses.total}
        isLoading={serverExpenses.isLoading}
        error={serverExpenses.error}
        onPageChange={serverExpenses.setPage}
        onRefresh={serverExpenses.refresh}
        label="Expenses"
      />

      <DataTable
        columns={visibleColumns}
        data={usingServerExpenses ? serverExpenses.items : filteredExpenses}
        isLoading={usingServerExpenses && serverExpenses.isLoading}
        pageSize={20}
        keyExtractor={(exp) => exp.id}
        emptyTitle="No expense vouchers found"
        emptyDescription="Record utility bills, internet/Wi-Fi, shop tea, rent, or courier costs here."
        emptyActionLabel="Add Expense"
        onEmptyAction={() => setIsAddOpen(true)}
      />

      <AddExpenseDrawer isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} />

      <ConfirmDialog
        isOpen={!!expenseToReverse}
        onClose={() => setExpenseToReverse(null)}
        onConfirm={handleReverseConfirm}
        title="Reverse Expense Voucher"
        message={
          expenseToReverse
            ? `Reverse ${expenseToReverse.expenseNumber} ("${expenseToReverse.title}" — Rs. ${expenseToReverse.amount.toLocaleString()})? This removes its deduction from Profit and Daily Closing.`
            : ''
        }
        confirmLabel="Reverse Voucher"
        confirmVariant="destructive"
        requireReason={true}
        reasonPlaceholder="e.g. Entered duplicate bill or wrong amount..."
        isLoading={isReversing}
      />
    </div>
  );
};
