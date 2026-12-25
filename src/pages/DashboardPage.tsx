import React, { Suspense, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  TrendingUp,
  DollarSign,
  AlertTriangle,
  CreditCard,
  PlusCircle,
  Layers,
  ArrowRight,
  MapPin,
  CheckCircle,
  PackagePlus,
  Sparkles,
  QrCode,
  Smartphone,
  Package,
  Wallet,
  Banknote,
} from '../components/icons';
import {
  canUserViewBranchFinancials,
  isRestrictedBranchStaff,
} from '../config/ownerPortal';
import { formatLocalDate } from '../lib/dateUtils';
import {
  computeDailyProfitLoss,
  computeLiveDrawerCashSummary,
  computePeriodProfitLoss,
} from '../lib/financialEngine';
import { KpiCard } from '../components/dashboard/KpiCard';
import { Button } from '../components/ui/Button';
import { PageHeader, PageSection } from '../components/ui/PageSection';
import { KpiGridSkeleton, ChartSkeleton } from '../components/ui/Skeleton';
import { useCachedQuery } from '../hooks/useCachedQuery';
import { fetchDashboardSummaryApi } from '../lib/apiAdapter';
import { StatusBadge } from '../components/shared/StatusBadge';
import { ResponsiveTable, ResponsiveTableColumn } from '../components/shared/ResponsiveTable';

// Lazy-loaded heavy dashboard components (charts, modals, drawers)
const ShopAnalyticsCharts = React.lazy(() =>
  import('../components/dashboard/ShopAnalyticsCharts').then((m) => ({
    default: m.ShopAnalyticsCharts,
  }))
);
const PrintInvoiceModal = React.lazy(() =>
  import('../components/drawers/PrintInvoiceModal').then((m) => ({
    default: m.PrintInvoiceModal,
  }))
);
const RecordPaymentDrawer = React.lazy(() =>
  import('../components/drawers/RecordPaymentDrawer').then((m) => ({
    default: m.RecordPaymentDrawer,
  }))
);
const MoveStockDrawer = React.lazy(() =>
  import('../components/drawers/MoveStockDrawer').then((m) => ({
    default: m.MoveStockDrawer,
  }))
);
const MobileLotScanModal = React.lazy(() =>
  import('../components/drawers/MobileLotScanModal').then((m) => ({
    default: m.MobileLotScanModal,
  }))
);
const RestockProductModal = React.lazy(() =>
  import('../components/modals/RestockProductModal').then((m) => ({
    default: m.RestockProductModal,
  }))
);
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
  getRangeDisplayLabel,
  resolveDateRangeBounds,
} from '../components/shared/DateRangeFilter';
import { FeatureGate } from '../components/shared/FeatureGate';
import { useFeature } from '../hooks/useFeature';
import { Product, Sale } from '../types';

export const DashboardPage: React.FC = () => {
  const {
    sales,
    payments,
    dealers,
    products,
    mobileUnits,
    dailyRegisters,
    expenses,
    dealerLoans,
    supplierPayments,
    ownerCapitalEntries,
    currentUser,
    setActiveRoute,
    getProductStock,
    getProductShelves,
    getDealerBalance,
    getDealerPayableBalance,
    openLowStockDrawer,
    isZeroState,
    isCloudSession,
    isOnline,
    isHydratingWorkspace,
    backendConfig,
    activeShop,
    syncOutbox,
    seedDemoData,
  } = useApp();

  const analyticsChartsFeat = useFeature('dashboard.analytics_charts');
  const posCheckoutFeat = useFeature('pos.checkout');
  const invoicePrintingFeat = useFeature('pos.invoice_printing');
  const salesHistoryFeat = useFeature('sales.history');
  const paymentsFeat = useFeature('payments.receipts');
  const dealersDirFeat = useFeature('dealers.directory');
  const dealerCreditFeat = useFeature('dealers.credit_ledger');
  const lotIntakeFeat = useFeature('mobiles.lot_qr_intake');
  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const productsFeat = useFeature('inventory.products_catalog');
  const stockMoveFeat = useFeature('inventory.stock_movements');
  const lowStockFeat = useFeature('inventory.low_stock_alerts');
  const racksFeat = useFeature('inventory.racks_shelves');
  const expensesFeat = useFeature('expenses.management');
  const ownerDrawingsFeat = useFeature('cash.owner_drawings');
  const dataToolsFeat = useFeature('platform.data_tools');

  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'today' });
  const [selectedSaleForPrint, setSelectedSaleForPrint] = useState<Sale | null>(null);
  const [isRecordPaymentOpen, setIsRecordPaymentOpen] = useState(false);
  const [isMoveStockOpen, setIsMoveStockOpen] = useState(false);
  const [isScanLotOpen, setIsScanLotOpen] = useState(false);
  const [restockProductTarget, setRestockProductTarget] = useState<Product | null>(null);

  const isStaff = isRestrictedBranchStaff(currentUser.role);
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const effectiveDateFilter: DateRangeValue = isStaff ? { preset: 'today' } : dateFilter;

  const todayDateStr = formatLocalDate(new Date());

  const summaryDateBounds = useMemo(
    () => resolveDateRangeBounds(effectiveDateFilter),
    [effectiveDateFilter]
  );

  const serverSummary = useCachedQuery({
    key: `dashboard:${effectiveDateFilter.preset}:${summaryDateBounds.dateFrom || ''}:${summaryDateBounds.dateTo || ''}`,
    enabled: isCloudSession && isOnline && Boolean(activeShop?.shopId),
    staleTimeMs: 45_000,
    fetcher: () =>
      fetchDashboardSummaryApi(backendConfig.apiBaseUrl, {
        dateFrom: summaryDateBounds.dateFrom,
        dateTo: summaryDateBounds.dateTo,
        today: todayDateStr,
        shopId: activeShop?.shopId,
      }),
  });

  const hasPendingLocalSync = useMemo(
    () => syncOutbox.some((op) => op.status === 'pending'),
    [syncOutbox]
  );

  // Keep showing cached server truth during background revalidation (SWR) unless offline/pending local sync
  const useLiveServerSummary = Boolean(serverSummary.data) && !hasPendingLocalSync;

  const showDashboardSkeleton =
    isCloudSession && (serverSummary.isLoading || (isHydratingWorkspace && !serverSummary.data));

  const rangeSales = sales.filter((s) => !s.isReversed && isDateInRange(s.createdAt, effectiveDateFilter));
  const rangeSalesTotal = canViewFinancials
    ? useLiveServerSummary && serverSummary.data
      ? serverSummary.data.kpis.salesTotal
      : rangeSales.reduce((sum, s) => sum + s.total, 0)
    : 0;
  const rangeSalesCount =
    useLiveServerSummary && serverSummary.data ? serverSummary.data.kpis.salesCount : rangeSales.length;

  const availablePhonesCount = useMemo(
    () => mobileUnits.filter((u) => u.status === 'available').length,
    [mobileUnits]
  );
  const nonSerializedProducts = useMemo(
    () => products.filter((p) => p.trackingType !== 'serialized'),
    [products]
  );
  const totalStockPieces = useMemo(
    () => nonSerializedProducts.reduce((sum, p) => sum + getProductStock(p.id), 0),
    [nonSerializedProducts, getProductStock]
  );

  const totalReceivables =
    canViewFinancials && dealerCreditFeat.enabled
      ? useLiveServerSummary && serverSummary.data
        ? serverSummary.data.kpis.totalReceivables
        : dealers.reduce((sum, d) => sum + getDealerBalance(d.id), 0)
      : 0;

  const lowStockProducts = lowStockFeat.enabled
    ? products.filter((p) => {
      if (p.trackingType === 'serialized') return false;
      return getProductStock(p.id) <= p.minStockLevel;
    })
    : [];

  const rangePayments =
    canViewFinancials && paymentsFeat.enabled
      ? payments.filter((p) => isDateInRange(p.receivedAt, effectiveDateFilter))
      : [];
  const cashCollected =
    canViewFinancials && serverSummary.data && paymentsFeat.enabled
      ? serverSummary.data.kpis.cashCollected
      : rangePayments.reduce((sum, p) => sum + p.amount, 0);
  const todayDrawerSummary = computeLiveDrawerCashSummary({
    businessDate: todayDateStr,
    payments,
    dealerLoans,
    supplierPayments,
    expenses,
    ownerCapitalEntries,
    dailyRegisters,
    expensesEnabled: expensesFeat.enabled,
    ownerDrawingsEnabled: canViewFinancials && ownerDrawingsFeat.enabled,
  });
  const todayDrawerCash = todayDrawerSummary.drawerCash;
  const canViewProfit =
    canViewFinancials &&
    (currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canViewProfit);
  const rangeExpenses = expensesFeat.enabled
    ? expenses.filter((e) => !e.isReversed && isDateInRange(e.expenseDate, effectiveDateFilter))
    : [];
  const periodPnL = canViewProfit
    ? effectiveDateFilter.preset === 'today'
      ? computeDailyProfitLoss({
          businessDate: todayDateStr,
          sales,
          products,
          mobileUnits,
          dailyRegisters,
          expenses,
          expensesEnabled: expensesFeat.enabled,
        })
      : computePeriodProfitLoss({
          sales: rangeSales,
          products,
          mobileUnits,
          expenses: rangeExpenses,
          expensesEnabled: expensesFeat.enabled,
        })
    : null;

  const recentSales = [...sales]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  const topDebtors = dealerCreditFeat.enabled
    ? [...dealers]
      .map((d) => ({ ...d, balance: getDealerBalance(d.id) }))
      .filter((d) => d.balance > 0)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 4)
    : [];

  const topPayableShops = dealersDirFeat.enabled
    ? [...dealers]
      .map((d) => ({ ...d, payable: getDealerPayableBalance(d.id) }))
      .filter((d) => d.payable > 0)
      .sort((a, b) => b.payable - a.payable)
      .slice(0, 4)
    : [];
  const totalPayables = dealersDirFeat.enabled
    ? dealers.reduce((sum, d) => sum + getDealerPayableBalance(d.id), 0)
    : 0;

  const recentSalesColumns: ResponsiveTableColumn<Sale>[] = [
    {
      key: 'invoiceNumber',
      header: 'Bill #',
      render: (sale) => <span className="font-bold font-mono text-[#1b1f1c]">{sale.invoiceNumber}</span>,
    },
    {
      key: 'dealerName',
      header: 'Customer',
      render: (sale) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#1b1f1c] truncate">
            {sale.customerName || sale.dealerName}
          </div>
          {sale.customerPhone && (
            <div className="text-[10px] font-mono text-[#6b7280] truncate">
              {sale.customerPhone}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (sale) => (
        <span className="font-bold font-mono tabular-nums text-[#1b1f1c]">
          Rs. {sale.total.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (sale) => <StatusBadge status={sale.isReversed ? 'reversed' : sale.status} />,
    },
    ...(invoicePrintingFeat.enabled
      ? [
        {
          key: 'actions',
          header: 'Print',
          align: 'right' as const,
          render: (sale: Sale) => (
            <Button
              size="xs"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedSaleForPrint(sale);
              }}
            >
              Print
            </Button>
          ),
        },
      ]
      : []),
  ];

  const kpiCount =
    1 +
    (dealerCreditFeat.enabled ? 1 : 0) +
    (periodPnL ? 1 : 0) +
    (paymentsFeat.enabled ? 1 : 0) +
    (lowStockFeat.enabled ? 1 : 0);

  const kpiGridClass =
    kpiCount === 1
      ? 'grid-cols-1 sm:grid-cols-1 lg:grid-cols-1'
      : kpiCount === 2
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2'
        : kpiCount === 3
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : kpiCount === 5
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  const showRecentBills = salesHistoryFeat.enabled;
  const showPendingBaqi = canViewFinancials && dealerCreditFeat.enabled;

  const canShowPayments = !paymentsFeat.disabled;
  const canShowLotIntake = !lotIntakeFeat.disabled;
  const canShowStockMove = !stockMoveFeat.disabled;
  const canShowNewBill = !posCheckoutFeat.disabled;
  const canShowExpenses = !expensesFeat.disabled;

  const actionButtons = [
    canShowPayments && {
      key: 'collect-cash',
      feature: 'payments.receipts' as const,
      label: 'Collect Cash',
      variant: 'secondary' as const,
      icon: <CreditCard className="w-4 h-4 text-primary" />,
      onClick: () => setIsRecordPaymentOpen(true),
    },
    ...(isStaff && canShowExpenses
      ? [
          {
            key: 'expenses',
            feature: 'expenses.management' as const,
            label: 'Expenses',
            variant: 'outline' as const,
            icon: <Wallet className="w-4 h-4 text-primary" />,
            onClick: () => setActiveRoute('/expenses'),
          },
        ]
      : []),
    ...(isStaff
      ? [
          {
            key: 'daily-closing',
            feature: 'dashboard.overview' as const,
            label: 'Daily Closing',
            variant: 'outline' as const,
            icon: <Banknote className="w-4 h-4 text-primary" />,
            onClick: () => setActiveRoute('/cash-register'),
          },
        ]
      : []),
    canShowLotIntake && {
      key: 'scan-lot',
      feature: 'mobiles.lot_qr_intake' as const,
      label: 'Scan Phone Lot',
      variant: 'outline' as const,
      icon: <QrCode className="w-4 h-4 text-primary" />,
      onClick: () => setIsScanLotOpen(true),
    },
    canShowStockMove && {
      key: 'move-stock',
      feature: 'inventory.stock_movements' as const,
      label: 'Move Stock',
      variant: 'outline' as const,
      icon: <Layers className="w-4 h-4 text-primary" />,
      onClick: () => setIsMoveStockOpen(true),
    },
    canShowNewBill && {
      key: 'new-bill',
      feature: 'pos.checkout' as const,
      label: 'New Bill',
      variant: 'primary' as const,
      icon: <PlusCircle className="w-4 h-4" />,
      onClick: () => setActiveRoute('/sales/new'),
    },
  ].filter((btn): btn is NonNullable<typeof btn> => Boolean(btn));

  const isActionsOdd = actionButtons.length % 2 !== 0;

  return (
    <div className="space-y-5">
      {/* Minimal Header (Mobile 2/2/2 or 2/2/1 grid, Desktop single row) */}
      <PageHeader
        title={isStaff ? 'Branch Operations' : 'Overview'}
        autoSpanLastOdd={false}
        actions={
          <>
            {canViewFinancials && (
              <DateRangeFilter
                value={dateFilter}
                onChange={setDateFilter}
                align="right"
                className="col-span-2 sm:col-span-1"
              />
            )}

            {actionButtons.map((btn, index) => {
              const isLastAndOdd = isActionsOdd && index === actionButtons.length - 1;
              return (
                <FeatureGate
                  key={btn.key}
                  feature={btn.feature}
                  lockedBehavior="lock-button"
                  lockedLabel={btn.label}
                  lockedClassName={`w-full h-9 flex items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3 text-xs font-semibold text-amber-800 ${
                    isLastAndOdd ? 'col-span-2 sm:col-span-1' : 'col-span-1'
                  }`}
                >
                  <Button
                    size="sm"
                    variant={btn.variant}
                    onClick={btn.onClick}
                    leftIcon={btn.icon}
                    className={`w-full h-9 ${isLastAndOdd ? 'col-span-2 sm:col-span-1' : 'col-span-1'}`}
                  >
                    {btn.label}
                  </Button>
                </FeatureGate>
              );
            })}
          </>
        }
      />

      {!isCloudSession && isZeroState && dataToolsFeat.enabled && (
        <div className="p-4 bg-[#f0fdf4] border border-[#bbf7d0] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#15803d] font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>No records yet. Add your own or load sample data.</span>
          </div>
          <Button size="sm" variant="primary" onClick={() => seedDemoData()}>
            Load Demo Data
          </Button>
        </div>
      )}

      {/* Stat Cards (Exact Full Numbers or Targeted Dynamic Skeleton) */}
      {showDashboardSkeleton ? (
        <KpiGridSkeleton count={4} className={`grid ${isStaff ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' : kpiGridClass} gap-4`} />
      ) : isStaff ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Today's Bills"
            value={rangeSalesCount}
            isCurrency={false}
            subtitle="Invoices created today"
            icon={TrendingUp}
            cardColor="teal"
            onClick={salesHistoryFeat.enabled ? () => setActiveRoute('/sales') : undefined}
          />

          {mobilesFeat.enabled && (
            <KpiCard
              label="Available Phones"
              value={availablePhonesCount}
              isCurrency={false}
              subtitle="Ready to sell in stock"
              icon={Smartphone}
              cardColor="blue"
              onClick={() => setActiveRoute('/inventory/mobiles')}
            />
          )}

          {productsFeat.enabled && (
            <KpiCard
              label="Stock Pieces"
              value={totalStockPieces}
              isCurrency={false}
              subtitle={`${nonSerializedProducts.length} active items`}
              icon={Package}
              cardColor="teal"
              onClick={() => setActiveRoute('/products')}
            />
          )}

          {lowStockFeat.enabled && (
            <KpiCard
              label="Low Stock"
              value={lowStockProducts.length}
              isCurrency={false}
              subtitle={lowStockProducts.length === 0 ? 'All stock healthy' : 'Needs replenishment'}
              icon={AlertTriangle}
              cardColor="amber"
              onClick={openLowStockDrawer}
            />
          )}
        </div>
      ) : (
      <div className={`grid ${kpiGridClass} gap-4`}>
        <KpiCard
          label={dateFilter.preset === 'today' ? "Today's Bills" : `Bills (${getRangeDisplayLabel(dateFilter)})`}
          value={rangeSalesTotal}
          isCurrency={true}
          trend={isZeroState || rangeSalesTotal === 0 ? 0 : 12.4}
          trendLabel={`${rangeSalesCount} bills`}
          icon={TrendingUp}
          cardColor="teal"
          sparklineData={
            isZeroState || rangeSalesTotal === 0
              ? [0, 0, 0, 0, 0, 0, 0]
              : [42000, 58000, 51000, 72000, 68000, 89000, rangeSalesTotal]
          }
          onClick={salesHistoryFeat.enabled ? () => setActiveRoute('/sales') : undefined}
        />

        {dealerCreditFeat.enabled && (
          <KpiCard
            label="Total Baqi"
            value={totalReceivables}
            isCurrency={true}
            trend={isZeroState || totalReceivables === 0 ? 0 : -3.8}
            trendLabel={`${dealers.filter((d) => getDealerBalance(d.id) > 0).length} dealers`}
            icon={DollarSign}
            cardColor="coral"
            sparklineData={
              isZeroState || totalReceivables === 0
                ? [0, 0, 0, 0, 0, 0, 0]
                : [320000, 305000, 290000, 280000, 265000, totalReceivables]
            }
            onClick={dealersDirFeat.enabled ? () => setActiveRoute('/dealers') : undefined}
          />
        )}

        {periodPnL && (
          <KpiCard
            label={
              dateFilter.preset === 'today'
                ? "Today's Profit"
                : `Profit (${getRangeDisplayLabel(dateFilter)})`
            }
            value={periodPnL.netProfit}
            isCurrency={true}
            subtitle={
              expensesFeat.enabled && periodPnL.expenses > 0
                ? `Expenses: Rs. ${periodPnL.expenses.toLocaleString()}`
                : `${periodPnL.salesCount} bills`
            }
            icon={TrendingUp}
            cardColor={periodPnL.isLoss ? 'coral' : 'teal'}
            onClick={() => setActiveRoute('/cash-register')}
          />
        )}

        {paymentsFeat.enabled && (
          <KpiCard
            label={
              dateFilter.preset === 'today'
                ? 'Cash in Drawer (Today)'
                : `Cash In (${getRangeDisplayLabel(dateFilter)})`
            }
            value={dateFilter.preset === 'today' ? todayDrawerCash : cashCollected}
            isCurrency={true}
            trend={
              dateFilter.preset === 'today'
                ? undefined
                : isZeroState || cashCollected === 0
                  ? 0
                  : 8.2
            }
            trendLabel={
              dateFilter.preset === 'today' ? undefined : `${rangePayments.length} payments`
            }
            subtitle={
              dateFilter.preset === 'today'
                ? `Collected: Rs. ${cashCollected.toLocaleString()}${
                    todayDrawerSummary.ownerDrawingsCash > 0
                      ? ` · Drawings: -Rs. ${todayDrawerSummary.ownerDrawingsCash.toLocaleString()}`
                      : ''
                  }${
                    todayDrawerSummary.cashExpensesTotal > 0
                      ? ` · Exp: -Rs. ${todayDrawerSummary.cashExpensesTotal.toLocaleString()}`
                      : ''
                  }`
                : undefined
            }
            icon={CreditCard}
            cardColor="blue"
            sparklineData={
              dateFilter.preset === 'today'
                ? undefined
                : isZeroState || cashCollected === 0
                  ? [0, 0, 0, 0, 0, 0, 0]
                  : [15000, 22000, 18000, 31000, 29000, 34000, cashCollected]
            }
            onClick={() =>
              setActiveRoute(dateFilter.preset === 'today' ? '/cash-register' : '/payments')
            }
          />
        )}

        {lowStockFeat.enabled && (
          <KpiCard
            label="Low Stock"
            value={lowStockProducts.length}
            trend={isZeroState || lowStockProducts.length === 0 ? 0 : lowStockProducts.length > 5 ? 15.0 : -8.5}
            trendLabel={lowStockProducts.length === 0 ? 'All stocked' : 'Restock'}
            icon={AlertTriangle}
            cardColor="amber"
            sparklineData={
              isZeroState || lowStockProducts.length === 0
                ? [0, 0, 0, 0, 0, 0, 0]
                : [12, 10, 8, 9, 7, 6, lowStockProducts.length]
            }
            onClick={openLowStockDrawer}
          />
        )}
      </div>
      )}

      {/* 3 Minimal Real-Data Charts (Owner / Manager Financial View Only, lazy-loaded) */}
      {canViewFinancials && analyticsChartsFeat.enabled && (
        showDashboardSkeleton ? (
          <ChartSkeleton />
        ) : (
          <Suspense fallback={<ChartSkeleton />}>
            <ShopAnalyticsCharts
              sales={sales}
              payments={payments}
              mobileUnits={mobileUnits}
              products={products}
            />
          </Suspense>
        )
      )}

      {/* Recent Bills & Pending Baqi */}
      {(showRecentBills || showPendingBaqi) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {showRecentBills && (
            <PageSection
              title="Recent Bills"
              className={showPendingBaqi ? 'lg:col-span-2' : 'lg:col-span-3'}
              actions={
                <Button
                  size="xs"
                  variant="link"
                  onClick={() => setActiveRoute('/sales')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  View All
                </Button>
              }
            >
              <ResponsiveTable<Sale>
                columns={recentSalesColumns}
                data={recentSales}
                keyExtractor={(s) => s.id}
                minWidth="min-w-[460px]"
                emptyMessage="No bills yet."
                onRowClick={invoicePrintingFeat.enabled ? (s) => setSelectedSaleForPrint(s) : undefined}
              />
            </PageSection>
          )}

          {showPendingBaqi && (
            <PageSection
              title="Pending Baqi"
              className={showRecentBills ? '' : 'lg:col-span-3'}
              actions={
                dealersDirFeat.enabled ? (
                  <Button
                    size="xs"
                    variant="link"
                    onClick={() => setActiveRoute('/dealers')}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Dealers
                  </Button>
                ) : undefined
              }
            >
              {topDebtors.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6b7280]">All clear</div>
              ) : (
                <div className="divide-y divide-[#dde5dc]/60">
                  {topDebtors.map((dealer) => {
                    const limit = dealer.creditLimit || 0;
                    const bal = dealer.balance || 0;
                    const utilPercent = limit > 0 ? Math.min(100, Math.round((bal / limit) * 100)) : 0;
                    return (
                      <div
                        key={dealer.id}
                        onClick={() => setActiveRoute(`/dealers/${dealer.id}`)}
                        className="py-3 first:pt-0 last:pb-0 space-y-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-[#1b1f1c] truncate">{dealer.businessName}</div>
                            <div className="text-[11px] text-[#6b7280] font-mono tabular-nums">
                              Limit Rs. {limit.toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right font-bold font-mono tabular-nums text-xs text-[#dc2626] shrink-0">
                            Rs. {bal.toLocaleString()}
                          </div>
                        </div>
                        <div className="w-full bg-[#f2f5ef] h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${utilPercent > 90 ? 'bg-[#dc2626]' : utilPercent > 70 ? 'bg-[#d97706]' : 'bg-primary'
                              }`}
                            style={{ width: `${utilPercent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {topPayableShops.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-[#dde5dc] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-[#92400e]">
                      We Owe Shops
                    </span>
                    <span className="font-mono font-bold text-[#b45309]">
                      Rs. {totalPayables.toLocaleString()}
                    </span>
                  </div>
                  <div className="divide-y divide-[#dde5dc]/50">
                    {topPayableShops.map((shop) => (
                      <div
                        key={shop.id}
                        onClick={() => setActiveRoute(`/dealers/${shop.id}`)}
                        className="py-1.5 flex items-center justify-between gap-2 text-xs cursor-pointer hover:opacity-85 transition-opacity"
                      >
                        <span className="font-semibold text-[#1b1f1c] truncate">
                          {shop.businessName}
                        </span>
                        <span className="font-bold font-mono tabular-nums text-[#b45309] shrink-0">
                          Rs. {shop.payable.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </PageSection>
          )}
        </div>
      )}

      {/* Low Stock */}
      {lowStockFeat.enabled && (
        <PageSection
          title={`Low Stock (${lowStockProducts.length})`}
          actions={
            <>
              <Button
                size="xs"
                variant="outline"
                onClick={openLowStockDrawer}
                leftIcon={<AlertTriangle className="w-3.5 h-3.5 text-[#d97706]" />}
              >
                Reorder List
              </Button>
              {productsFeat.enabled && (
                <Button
                  size="xs"
                  variant="link"
                  onClick={() => setActiveRoute('/products')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Stock
                </Button>
              )}
            </>
          }
        >
          {lowStockProducts.length === 0 ? (
            <div className="p-5 text-center text-xs text-[#16a34a] font-medium bg-primary-light border border-primary-border rounded-xl flex items-center justify-center gap-2">
              <CheckCircle className="w-4 h-4" />
              <span>All stock healthy</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {lowStockProducts.map((p) => {
                const currentStock = getProductStock(p.id);
                const shelvesAlloc = getProductShelves(p.id);
                const shelfListStr = shelvesAlloc.map((s) => `${s.shelfNumber} (${s.quantity})`).join(', ') || 'Unassigned';

                return (
                  <div
                    key={p.id}
                    className="p-3.5 bg-[#fcfdfa] border border-[#dde5dc] rounded-xl space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-xs text-[#1b1f1c] truncate" title={p.name}>
                          {p.name}
                        </div>
                        <span className="text-[11px] font-mono tabular-nums font-bold text-[#dc2626] shrink-0">
                          {currentStock} / {p.minStockLevel}
                        </span>
                      </div>
                      {racksFeat.enabled && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#6b7280]">
                          <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="truncate">{shelfListStr}</span>
                        </div>
                      )}
                    </div>
                    {productsFeat.enabled && (
                      <div className="flex justify-end">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setRestockProductTarget(p)}
                          leftIcon={<PackagePlus className="w-3.5 h-3.5 text-primary" />}
                        >
                          Update Stock
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </PageSection>
      )}

      {invoicePrintingFeat.enabled && !!selectedSaleForPrint && (
        <Suspense fallback={null}>
          <PrintInvoiceModal
            isOpen={!!selectedSaleForPrint}
            onClose={() => setSelectedSaleForPrint(null)}
            sale={selectedSaleForPrint}
          />
        </Suspense>
      )}
      {paymentsFeat.enabled && isRecordPaymentOpen && (
        <Suspense fallback={null}>
          <RecordPaymentDrawer
            isOpen={isRecordPaymentOpen}
            onClose={() => setIsRecordPaymentOpen(false)}
          />
        </Suspense>
      )}
      {stockMoveFeat.enabled && isMoveStockOpen && (
        <Suspense fallback={null}>
          <MoveStockDrawer
            isOpen={isMoveStockOpen}
            onClose={() => setIsMoveStockOpen(false)}
          />
        </Suspense>
      )}
      {lotIntakeFeat.enabled && isScanLotOpen && (
        <Suspense fallback={null}>
          <MobileLotScanModal
            isOpen={isScanLotOpen}
            onClose={() => setIsScanLotOpen(false)}
          />
        </Suspense>
      )}
      {!!restockProductTarget && (
        <Suspense fallback={null}>
          <RestockProductModal
            isOpen={!!restockProductTarget}
            onClose={() => setRestockProductTarget(null)}
            product={restockProductTarget}
          />
        </Suspense>
      )}
    </div>
  );
};
