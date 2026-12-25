import React, { useState, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  PlusCircle,
  Eye,
  CreditCard,
  ArrowRight,
  MapPin,
  ShoppingCart,
  Store,
  Banknote,
} from '../components/icons';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { StatCard } from '../components/ui/StatCard';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { AddEditDealerDrawer } from '../components/drawers/AddEditDealerDrawer';
import { DealerQuickPreviewDrawer } from '../components/drawers/DealerQuickPreviewDrawer';
import { RecordPaymentDrawer } from '../components/drawers/RecordPaymentDrawer';
import { RecordSupplierPurchaseDrawer } from '../components/drawers/RecordSupplierPurchaseDrawer';
import { RecordSupplierPaymentDrawer } from '../components/drawers/RecordSupplierPaymentDrawer';
import { Dealer } from '../types';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
} from '../components/shared/DateRangeFilter';
import { useDebouncedValue } from '../hooks/useHardening';
import { matchesSearch } from '../lib/hardening';
import { useFeature } from '../hooks/useFeature';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedDealersApi, PaginatedDealerItem } from '../lib/apiAdapter';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';
import { canUserViewBranchFinancials } from '../config/ownerPortal';

export const DealersPage: React.FC = () => {
  const {
    dealers,
    sales,
    payments,
    dealerLoans,
    supplierPurchases,
    supplierPayments,
    getDealerBalance,
    getDealerTotalSales,
    getDealerPayableBalance,
    getDealerTotalTaken,
    getDealerTotalPaidToShop,
    deleteDealer,
    currentUser,
    setActiveRoute,
    setSelectedDealerId,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const canDelete =
    canViewFinancials &&
    (currentUser.role === 'owner' ||
      (currentUser.role === 'manager' && currentUser.permissionOverrides?.canDeleteOrReverse !== false) ||
      !!currentUser.permissionOverrides?.canDeleteOrReverse);
  const posCheckout = useFeature('pos.checkout');
  const paymentsReceipts = useFeature('payments.receipts');
  const creditLedger = useFeature('dealers.credit_ledger');

  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [accountTypeFilter, setAccountTypeFilter] = useState<
    'all' | 'customer' | 'supplier' | 'both'
  >('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [creditFilter, setCreditFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });

  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [defaultNewAccountType, setDefaultNewAccountType] =
    useState<Dealer['accountType']>('customer');
  const [dealerToEdit, setDealerToEdit] = useState<Dealer | null>(null);
  const [previewDealer, setPreviewDealer] = useState<Dealer | null>(null);
  const [paymentDealer, setPaymentDealer] = useState<Dealer | null>(null);
  const [purchaseTargetDealer, setPurchaseTargetDealer] = useState<Dealer | null>(null);
  const [isPurchaseDrawerOpen, setIsPurchaseDrawerOpen] = useState(false);
  const [supplierPayTargetDealer, setSupplierPayTargetDealer] = useState<Dealer | null>(null);
  const [isSupplierPayDrawerOpen, setIsSupplierPayDrawerOpen] = useState(false);

  const cities = useMemo(
    () => Array.from(new Set(dealers.map((d) => d.city))).filter(Boolean),
    [dealers]
  );

  const debouncedQuery = useDebouncedValue(searchQuery, 150);

  const canUseServerDealers =
    isCloudSession &&
    isOnline &&
    backendConfig.mode === 'hybrid' &&
    creditFilter === 'all' &&
    dateFilter.preset === 'all';

  const fetchServerDealers = useCallback(
    (page: number) =>
      fetchPaginatedDealersApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        accountType: accountTypeFilter !== 'all' ? accountTypeFilter : undefined,
        city: cityFilter !== 'all' ? cityFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        shopId: activeShop?.shopId,
      }),
    [
      backendConfig.apiBaseUrl,
      debouncedQuery,
      accountTypeFilter,
      cityFilter,
      statusFilter,
      activeShop?.shopId,
    ]
  );

  const activeDealerIdsInDateRange = useMemo(() => {
    if (dateFilter.preset === 'all') return null;
    const ids = new Set<string>();
    sales.forEach((s) => {
      if (isDateInRange(s.createdAt, dateFilter)) ids.add(s.dealerId);
    });
    payments.forEach((p) => {
      if (isDateInRange(p.receivedAt, dateFilter)) ids.add(p.dealerId);
    });
    dealerLoans.forEach((l) => {
      if (isDateInRange(l.givenAt, dateFilter)) ids.add(l.dealerId);
    });
    supplierPurchases.forEach((p) => {
      if (isDateInRange(p.purchasedAt, dateFilter)) ids.add(p.dealerId);
    });
    supplierPayments.forEach((p) => {
      if (isDateInRange(p.paidAt, dateFilter)) ids.add(p.dealerId);
    });
    return ids;
  }, [sales, payments, dealerLoans, supplierPurchases, supplierPayments, dateFilter]);

  const dateScopedDealers = useMemo(() => {
    if (dateFilter.preset === 'all') return dealers;
    return dealers.filter(
      (d) =>
        isDateInRange(d.createdAt, dateFilter) ||
        (activeDealerIdsInDateRange?.has(d.id) ?? false)
    );
  }, [dealers, dateFilter, activeDealerIdsInDateRange]);

  const isOverLimit = (balance: number, creditLimit: number) =>
    (creditLimit ?? 0) > 0 && balance > creditLimit;

  const filteredDealers = useMemo(() => {
    return dateScopedDealers.filter((d) => {
      const balance = getDealerBalance(d.id);
      const payableBal = getDealerPayableBalance(d.id);
      const acct = d.accountType || 'customer';
      const isMatch = matchesSearch(
        debouncedQuery,
        d.businessName,
        d.contactPerson,
        d.phone,
        d.city,
        d.address,
        d.notes
      );

      const matchesCity = cityFilter === 'all' || d.city === cityFilter;
      const matchesStatus = statusFilter === 'all' || d.status === statusFilter;
      const matchesAcct =
        accountTypeFilter === 'all' ||
        (accountTypeFilter === 'supplier'
          ? acct === 'supplier' || acct === 'both' || getDealerTotalTaken(d.id) > 0
          : accountTypeFilter === 'customer'
            ? acct === 'customer' || acct === 'both'
            : acct === 'both');

      let matchesCredit = true;
      if (creditFilter === 'has_balance') matchesCredit = balance > 0;
      if (creditFilter === 'we_owe') matchesCredit = payableBal > 0;
      if (creditFilter === 'zero_balance') matchesCredit = balance === 0 && payableBal === 0;
      if (creditFilter === 'over_limit') matchesCredit = isOverLimit(balance, d.creditLimit);

      return isMatch && matchesCity && matchesStatus && matchesCredit && matchesAcct;
    });
  }, [
    dateScopedDealers,
    debouncedQuery,
    cityFilter,
    statusFilter,
    creditFilter,
    accountTypeFilter,
    getDealerBalance,
    getDealerPayableBalance,
    getDealerTotalTaken,
  ]);

  const optimisticDealers = useMemo<PaginatedDealerItem[]>(
    () =>
      filteredDealers.map((d) => ({
        ...d,
        balance: getDealerBalance(d.id),
        totalSales: getDealerTotalSales(d.id),
        totalLoans: 0,
        totalPaid: 0,
        totalTaken: getDealerTotalTaken(d.id),
        totalPaidToShop: getDealerTotalPaidToShop(d.id),
        payableBalance: getDealerPayableBalance(d.id),
      })),
    [
      filteredDealers,
      getDealerBalance,
      getDealerTotalSales,
      getDealerTotalTaken,
      getDealerTotalPaidToShop,
      getDealerPayableBalance,
    ]
  );

  const serverDealers = useServerPaginatedQuery<PaginatedDealerItem>({
    canFetch: canUseServerDealers,
    fetcher: fetchServerDealers,
    cachePrefix: 'dealers',
    defaultServerMode: true,
    optimisticItems: optimisticDealers,
    getId: (d) => d.id,
    deps: [
      debouncedQuery,
      accountTypeFilter,
      cityFilter,
      statusFilter,
      activeShop?.shopId,
    ],
  });

  const usingServerDealers = canUseServerDealers && serverDealers.serverMode;

  const totalReceivables = useMemo(
    () => dateScopedDealers.reduce((sum, d) => sum + getDealerBalance(d.id), 0),
    [dateScopedDealers, getDealerBalance]
  );
  const totalPayables = useMemo(
    () => dateScopedDealers.reduce((sum, d) => sum + getDealerPayableBalance(d.id), 0),
    [dateScopedDealers, getDealerPayableBalance]
  );
  const payableShopsCount = useMemo(
    () => dateScopedDealers.filter((d) => getDealerPayableBalance(d.id) > 0).length,
    [dateScopedDealers, getDealerPayableBalance]
  );
  const dueDealersCount = useMemo(
    () => dateScopedDealers.filter((d) => getDealerBalance(d.id) > 0).length,
    [dateScopedDealers, getDealerBalance]
  );
  const activeDealersCount = useMemo(
    () => dateScopedDealers.filter((d) => d.status === 'active').length,
    [dateScopedDealers]
  );
  const overLimitCount = useMemo(
    () =>
      dateScopedDealers.filter((d) => isOverLimit(getDealerBalance(d.id), d.creditLimit)).length,
    [dateScopedDealers, getDealerBalance]
  );

  const columns: Column<Dealer>[] = useMemo(
    () => [
      {
        key: 'businessName',
        header: 'Dealer / Shop',
        sortable: true,
        render: (d) => {
          const acct = d.accountType || 'customer';
          return (
            <div className="min-w-0 max-w-[240px]">
              <div
                dir="auto"
                title={d.businessName}
                className="font-bold text-xs sm:text-sm text-[#1b1f1c] truncate"
              >
                {d.businessName}
              </div>
              {acct !== 'customer' && (
                <span
                  className={`inline-flex items-center mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                    acct === 'supplier'
                      ? 'bg-[#fffbeb] text-[#b45309] border border-[#fde68a]'
                      : 'bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]'
                  }`}
                >
                  {acct === 'supplier' ? 'Supplier Shop' : 'Customer & Supplier'}
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'contactPerson',
        header: 'Owner Name',
        sortable: true,
        render: (d) => (
          <span
            dir="auto"
            title={d.contactPerson || undefined}
            className="block font-medium text-xs sm:text-sm text-[#1b1f1c] truncate max-w-[180px]"
          >
            {d.contactPerson || '—'}
          </span>
        ),
      },
      {
        key: 'location',
        header: 'Location',
        sortable: true,
        sortValue: (d) => `${d.city || ''} ${d.address || ''}`.trim(),
        render: (d) => (
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#1b1f1c] flex items-center gap-1">
              <MapPin className="w-3 h-3 text-primary shrink-0" />
              <span>{d.city || '—'}</span>
            </div>
            {d.address && (
              <div className="text-[11px] text-[#6b7280] truncate max-w-[200px]">{d.address}</div>
            )}
          </div>
        ),
      },
      {
        key: 'phone',
        header: 'Mobile Number',
        sortable: true,
        render: (d) => (
          <span className="font-mono tabular-nums text-xs text-[#1b1f1c] whitespace-nowrap">
            {d.phone || '—'}
          </span>
        ),
      },
      ...(canViewFinancials
        ? [
            {
              key: 'totalPrice',
              header: 'Total Price',
              align: 'right' as const,
              sortable: true,
              sortValue: (d: Dealer) => getDealerTotalSales(d.id),
              render: (d: Dealer) => (
                <span className="font-mono tabular-nums font-semibold text-xs sm:text-sm text-[#1b1f1c] whitespace-nowrap">
                  Rs. {getDealerTotalSales(d.id).toLocaleString()}
                </span>
              ),
            },
          ]
        : []),
      ...(creditLedger.enabled
        ? [
            {
              key: 'balance',
              header: 'Due (From Them)',
              align: 'right' as const,
              sortable: true,
              sortValue: (d: Dealer) => getDealerBalance(d.id) ?? 0,
              render: (d: Dealer) => {
                const bal = getDealerBalance(d.id) ?? 0;
                return (
                  <span
                    className={`font-bold font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap ${
                      bal > (d.creditLimit ?? 0) && (d.creditLimit ?? 0) > 0
                        ? 'text-[#dc2626]'
                        : bal > 0
                        ? 'text-[#d97706]'
                        : 'text-[#16a34a]'
                    }`}
                  >
                    Rs. {bal.toLocaleString()}
                  </span>
                );
              },
            },
          ]
        : []),
      ...(canViewFinancials
        ? [
            {
              key: 'payableBalance',
              header: 'We Owe (To Shop)',
              align: 'right' as const,
              sortable: true,
              sortValue: (d: Dealer) => getDealerPayableBalance(d.id) ?? 0,
              render: (d: Dealer) => {
                const owed = getDealerPayableBalance(d.id) ?? 0;
                const taken = getDealerTotalTaken(d.id) ?? 0;
                const paidToShop = getDealerTotalPaidToShop(d.id) ?? 0;
                if (owed === 0 && taken === 0 && paidToShop === 0) {
                  return <span className="text-xs text-[#9ca3af] font-mono">—</span>;
                }
                return (
                  <div className="text-right whitespace-nowrap">
                    <span
                      className={`font-bold font-mono tabular-nums text-xs sm:text-sm ${
                        owed > 0 ? 'text-[#b45309]' : 'text-[#16a34a]'
                      }`}
                    >
                      Rs. {owed.toLocaleString()}
                    </span>
                    {taken > 0 && (
                      <div className="text-[10px] font-mono text-[#6b7280]">
                        Taken {taken.toLocaleString()} · Paid {paidToShop.toLocaleString()}
                      </div>
                    )}
                  </div>
                );
              },
            },
          ]
        : []),
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        sortable: false,
        render: (d) => (
          <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
            {canViewFinancials && !d.isWalkIn && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setPurchaseTargetDealer(d);
                    setIsPurchaseDrawerOpen(true);
                  }}
                  title="Take Stock from Shop (+Payable)"
                  aria-label="Take Stock from Shop"
                >
                  <Store className="w-4 h-4 text-[#b45309]" />
                </Button>
                {getDealerPayableBalance(d.id) > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setSupplierPayTargetDealer(d);
                      setIsSupplierPayDrawerOpen(true);
                    }}
                    title="Pay Shop Balance"
                    aria-label="Pay Shop Balance"
                  >
                    <Banknote className="w-4 h-4 text-[#047857]" />
                  </Button>
                )}
              </>
            )}
            {posCheckout.enabled && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setSelectedDealerId(d.id);
                  setActiveRoute('/sales/new');
                }}
                title="New Bill"
                aria-label="New Bill"
              >
                <ShoppingCart className="w-4 h-4 text-primary" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setPreviewDealer(d)}
              title="Preview"
              aria-label="Preview"
            >
              <Eye className="w-4 h-4 text-[#1b1f1c]" />
            </Button>
            {paymentsReceipts.enabled && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPaymentDealer(d)}
                title="Collect Cash"
                aria-label="Collect Cash"
              >
                <CreditCard className="w-4 h-4 text-primary" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setActiveRoute(`/dealers/${d.id}`)}
              title="Open Profile"
              aria-label="Open Profile"
            >
              <ArrowRight className="w-4 h-4 text-[#1b1f1c]" />
            </Button>
            {canDelete && !d.isWalkIn && (
              <ConfirmDeleteButton
                ariaLabel={`Delete ${d.businessName}`}
                onConfirm={() => {
                  deleteDealer(d.id);
                }}
              />
            )}
          </div>
        ),
      },
    ],
    [
      canViewFinancials,
      canDelete,
      creditLedger.enabled,
      posCheckout.enabled,
      paymentsReceipts.enabled,
      getDealerBalance,
      getDealerPayableBalance,
      getDealerTotalTaken,
      getDealerTotalPaidToShop,
      getDealerTotalSales,
      setActiveRoute,
      setSelectedDealerId,
    ]
  );

  const { visibleColumns, columnControl } = useTableColumns('dealers_v4', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dealers & Shop Accounts"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {canViewFinancials && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPurchaseTargetDealer(null);
                    setIsPurchaseDrawerOpen(true);
                  }}
                  leftIcon={<Store className="w-4 h-4 text-[#b45309]" />}
                >
                  Take Stock
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSupplierPayTargetDealer(null);
                    setIsSupplierPayDrawerOpen(true);
                  }}
                  leftIcon={<Banknote className="w-4 h-4 text-[#047857]" />}
                >
                  Pay Shop
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setDealerToEdit(null);
                setDefaultNewAccountType('customer');
                setIsAddEditOpen(true);
              }}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Add Dealer / Shop
            </Button>
          </div>
        }
      />

      <div
        className={`grid grid-cols-1 ${
          canViewFinancials
            ? creditLedger.enabled
              ? 'sm:grid-cols-2 lg:grid-cols-4'
              : 'sm:grid-cols-2 max-w-2xl'
            : creditLedger.enabled
              ? 'sm:grid-cols-3'
              : 'sm:grid-cols-1 max-w-sm'
        } gap-3 sm:gap-4`}
      >
        <StatCard
          label="Total Accounts"
          value={dateScopedDealers.length}
          hint={`${activeDealersCount} active`}
          active={creditFilter === 'all' && accountTypeFilter === 'all' && statusFilter === 'all'}
          onClick={() => {
            setCreditFilter('all');
            setAccountTypeFilter('all');
            setStatusFilter('all');
          }}
        />
        {canViewFinancials && (
          <StatCard
            label="We Owe Shops (Payable)"
            value={totalPayables}
            isCurrency
            hint={`${payableShopsCount} shop${payableShopsCount === 1 ? '' : 's'} owed`}
            tone={totalPayables > 0 ? 'warning' : 'success'}
            active={creditFilter === 'we_owe'}
            onClick={() => setCreditFilter((prev) => (prev === 'we_owe' ? 'all' : 'we_owe'))}
          />
        )}
        {creditLedger.enabled && (
          <>
            {canViewFinancials ? (
              <StatCard
                label="Total Due (Receivable)"
                value={totalReceivables}
                isCurrency
                hint={`${dueDealersCount} owe us`}
                tone={totalReceivables > 0 ? 'danger' : 'success'}
                active={creditFilter === 'has_balance'}
                onClick={() =>
                  setCreditFilter((prev) => (prev === 'has_balance' ? 'all' : 'has_balance'))
                }
              />
            ) : (
              <StatCard
                label="Accounts with Due"
                value={dueDealersCount}
                hint="Pending customer balances"
                tone={dueDealersCount > 0 ? 'warning' : 'success'}
                active={creditFilter === 'has_balance'}
                onClick={() =>
                  setCreditFilter((prev) => (prev === 'has_balance' ? 'all' : 'has_balance'))
                }
              />
            )}
            <StatCard
              label="Over Limit"
              value={overLimitCount}
              tone={overLimitCount > 0 ? 'warning' : 'default'}
              active={creditFilter === 'over_limit'}
              onClick={() =>
                setCreditFilter((prev) => (prev === 'over_limit' ? 'all' : 'over_limit'))
              }
            />
          </>
        )}
      </div>

      <FilterBar
        searchPlaceholder="Search dealer, shop, owner, location, mobile..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'accountType',
            label: 'Account Type',
            value: accountTypeFilter,
            searchable: false,
            options: [
              { label: 'All Accounts', value: 'all' },
              { label: 'Customers (Buys from Us)', value: 'customer' },
              { label: 'Suppliers / Shops (We Buy From)', value: 'supplier' },
              { label: 'Both (Customer & Supplier)', value: 'both' },
            ],
            onChange: (val) => setAccountTypeFilter(val as typeof accountTypeFilter),
          },
          {
            key: 'city',
            label: 'Locations',
            value: cityFilter,
            searchable: true,
            searchPlaceholder: 'Search cities...',
            options: [
              { label: 'All Locations', value: 'all' },
              ...cities.map((c) => ({ label: c, value: c })),
            ],
            onChange: setCityFilter,
          },
          ...(creditLedger.enabled
            ? [
                {
                  key: 'credit',
                  label: 'Balance',
                  value: creditFilter,
                  searchable: false,
                  options: [
                    { label: 'All Balances', value: 'all' },
                    { label: 'Due From Them (> 0)', value: 'has_balance' },
                    { label: 'We Owe To Shop (> 0)', value: 'we_owe' },
                    { label: 'Cleared (0)', value: 'zero_balance' },
                    { label: 'Over Limit', value: 'over_limit' },
                  ],
                  onChange: setCreditFilter,
                },
              ]
            : []),
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            searchable: false,
            options: [
              { label: 'All Status', value: 'all' },
              { label: 'Active', value: 'active' },
              { label: 'Inactive', value: 'inactive' },
            ],
            onChange: setStatusFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={usingServerDealers ? serverDealers.total : filteredDealers.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerDealers}
        serverMode={serverDealers.serverMode}
        onToggleServerMode={serverDealers.setServerMode}
        page={serverDealers.page}
        totalPages={serverDealers.totalPages}
        total={serverDealers.total}
        isLoading={serverDealers.isLoading}
        error={serverDealers.error}
        onPageChange={serverDealers.setPage}
        onRefresh={serverDealers.refresh}
        label="Dealers & Suppliers"
      />

      <DataTable
        columns={visibleColumns}
        data={usingServerDealers ? serverDealers.items : filteredDealers}
        isLoading={usingServerDealers && serverDealers.isLoading}
        pageSize={20}
        keyExtractor={(d) => d.id}
        emptyTitle="No dealers found"
        emptyActionLabel="Add Dealer"
        onEmptyAction={() => {
          setDealerToEdit(null);
          setIsAddEditOpen(true);
        }}
        onRowClick={(d) => setActiveRoute(`/dealers/${d.id}`)}
      />

      <AddEditDealerDrawer
        isOpen={isAddEditOpen}
        onClose={() => {
          setIsAddEditOpen(false);
          setDealerToEdit(null);
        }}
        dealer={dealerToEdit}
        defaultAccountType={defaultNewAccountType}
      />

      <DealerQuickPreviewDrawer
        isOpen={!!previewDealer}
        onClose={() => setPreviewDealer(null)}
        dealer={previewDealer}
        onOpenFullProfile={(id) => {
          setPreviewDealer(null);
          setActiveRoute(`/dealers/${id}`);
        }}
        onRecordPayment={(d) => {
          setPreviewDealer(null);
          setPaymentDealer(d);
        }}
        onNewSale={(id) => {
          setPreviewDealer(null);
          setSelectedDealerId(id);
          setActiveRoute('/sales/new');
        }}
        onTakeStock={(d) => {
          setPreviewDealer(null);
          setPurchaseTargetDealer(d);
          setIsPurchaseDrawerOpen(true);
        }}
        onPaySupplier={(d) => {
          setPreviewDealer(null);
          setSupplierPayTargetDealer(d);
          setIsSupplierPayDrawerOpen(true);
        }}
      />

      <RecordPaymentDrawer
        isOpen={!!paymentDealer}
        onClose={() => setPaymentDealer(null)}
        dealer={paymentDealer}
      />

      <RecordSupplierPurchaseDrawer
        isOpen={isPurchaseDrawerOpen}
        onClose={() => {
          setIsPurchaseDrawerOpen(false);
          setPurchaseTargetDealer(null);
        }}
        dealer={purchaseTargetDealer}
      />

      <RecordSupplierPaymentDrawer
        isOpen={isSupplierPayDrawerOpen}
        onClose={() => {
          setIsSupplierPayDrawerOpen(false);
          setSupplierPayTargetDealer(null);
        }}
        dealer={supplierPayTargetDealer}
      />
    </div>
  );
};
