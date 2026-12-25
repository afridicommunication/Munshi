import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Download, User } from '../components/icons';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/Button';
import { Tabs, type TabItem } from '../components/ui/Tabs';
import { PageHeader, PageSection } from '../components/ui/PageSection';
import { StatCard } from '../components/ui/StatCard';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns, ColumnViewPopover } from '../components/shared/ColumnViewControl';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
  getRangeDisplayLabel,
  resolveDateRangeBounds,
} from '../components/shared/DateRangeFilter';
import { fetchReportsSummaryApi, type ServerReportsSummary } from '../lib/apiAdapter';
import { useFeature } from '../hooks/useFeature';
import { LockBadge } from '../components/shared/FeatureGate';
import {
  computeLiveDrawerCashSummary,
  computeStockValuation,
} from '../lib/financialEngine';
import { formatLocalDate } from '../lib/dateUtils';

interface TopProductRow {
  name: string;
  sku: string;
  units: number;
  revenue: number;
}

export const ReportsHubPage: React.FC = () => {
  const {
    sales = [],
    payments = [],
    dealerLoans = [],
    supplierPayments = [],
    expenses = [],
    ownerCapitalEntries = [],
    dailyRegisters = [],
    dealers = [],
    products = [],
    mobileUnits = [],
    getDealerBalance,
    getProductStock,
    currentUser,
    allUsers = [],
    setActiveRoute,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();

  const salesReport = useFeature('reports.sales_summary');
  const receivablesReport = useFeature('reports.receivables_aging');
  const inventoryReport = useFeature('reports.stock_valuation');
  const staffReport = useFeature('reports.staff_performance');
  const dealersDir = useFeature('dealers.directory');
  const racksFeat = useFeature('inventory.racks_shelves');
  const productsFeat = useFeature('inventory.products_catalog');
  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const expensesFeat = useFeature('expenses.management');
  const ownerDrawingsFeat = useFeature('cash.owner_drawings');
  const canViewCost =
    currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canViewProfit;

  const [activeTab, setActiveTab] = useState<'sales' | 'receivables' | 'inventory' | 'employee'>('sales');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'this_month' });
  const [receivableBucket, setReceivableBucket] = useState<'all' | 'recent' | 'overdue'>('all');
  const [serverSummary, setServerSummary] = useState<ServerReportsSummary | null>(null);
  const dateBounds = useMemo(() => resolveDateRangeBounds(dateFilter), [dateFilter]);

  useEffect(() => {
    setServerSummary(null);
    if (!isCloudSession || !isOnline || backendConfig.mode !== 'hybrid' || activeTab !== 'sales') {
      return;
    }
    let cancelled = false;
    fetchReportsSummaryApi(backendConfig.apiBaseUrl, {
      dateFrom: dateBounds.dateFrom,
      dateTo: dateBounds.dateTo,
      shopId: activeShop?.shopId,
    })
      .then((res) => {
        if (!cancelled && res.ok && res.data) {
          setServerSummary(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    isCloudSession,
    isOnline,
    backendConfig.apiBaseUrl,
    backendConfig.mode,
    activeTab,
    dateBounds.dateFrom,
    dateBounds.dateTo,
    activeShop?.shopId,
  ]);

  const reportTabs = useMemo(
    () =>
      [
        { id: 'sales' as const, label: 'Sales', feature: salesReport },
        { id: 'receivables' as const, label: 'Due Balances', feature: receivablesReport },
        { id: 'inventory' as const, label: 'Stock Value', feature: inventoryReport },
        { id: 'employee' as const, label: 'Staff', feature: staffReport },
      ].filter((t) => !t.feature.disabled),
    [salesReport, receivablesReport, inventoryReport, staffReport]
  );

  useEffect(() => {
    const current = reportTabs.find((t) => t.id === activeTab);
    if (!current || !current.feature.enabled) {
      const firstEnabled = reportTabs.find((t) => t.feature.enabled);
      if (firstEnabled && firstEnabled.id !== activeTab) {
        setActiveTab(firstEnabled.id);
      }
    }
  }, [activeTab, reportTabs]);

  const validSales = useMemo(
    () => (sales || []).filter((s) => !s?.isReversed && isDateInRange(s.createdAt, dateFilter)),
    [sales, dateFilter]
  );
  const totalGrossSales = validSales.reduce((sum, s) => sum + (s.subtotal || 0), 0);
  const totalDiscounts = validSales.reduce((sum, s) => sum + (s.discount || 0), 0);
  const totalNetSales = validSales.reduce((sum, s) => sum + (s.total || 0), 0);

  const validPayments = useMemo(
    () => (payments || []).filter((p) => isDateInRange(p.receivedAt, dateFilter)),
    [payments, dateFilter]
  );

  const topProducts: TopProductRow[] = useMemo(() => {
    const productSalesMap: Record<string, TopProductRow> = {};
    validSales.forEach((s) => {
      (s.items || []).forEach((it) => {
        if (!productSalesMap[it.productId]) {
          productSalesMap[it.productId] = { name: it.productName, sku: it.sku, units: 0, revenue: 0 };
        }
        productSalesMap[it.productId].units += it.quantity || 0;
        productSalesMap[it.productId].revenue += it.lineTotal || (it as any).subtotal || 0;
      });
    });
    return Object.values(productSalesMap).sort((a, b) => b.revenue - a.revenue);
  }, [validSales]);

  const totalReceivables = (dealers || []).reduce((sum, d) => sum + getDealerBalance(d.id), 0);
  const debtorDealers = useMemo(() => {
    const nowMs = Date.now();
    const dayMs = 86_400_000;
    return (dealers || [])
      .map((d) => {
        const balance = getDealerBalance(d.id);
        const oldestUnpaid = (sales || [])
          .filter((s) => s.dealerId === d.id && !s.isReversed && s.outstandingAmount > 0)
          .map((s) => new Date(s.createdAt).getTime())
          .filter((t) => Number.isFinite(t))
          .sort((a, b) => a - b)[0];
        const ageDays = oldestUnpaid ? Math.max(0, Math.floor((nowMs - oldestUnpaid) / dayMs)) : 0;
        return { ...d, balance, ageDays };
      })
      .filter((d) => d.balance > 0)
      .sort((a, b) => b.balance - a.balance);
  }, [dealers, sales, getDealerBalance]);

  const recentReceivablesTotal = useMemo(
    () => debtorDealers.filter((d) => d.ageDays <= 30).reduce((sum, d) => sum + d.balance, 0),
    [debtorDealers]
  );
  const overdueReceivablesTotal = useMemo(
    () => debtorDealers.filter((d) => d.ageDays > 30).reduce((sum, d) => sum + d.balance, 0),
    [debtorDealers]
  );
  const filteredDebtors = useMemo(() => {
    if (receivableBucket === 'recent') return debtorDealers.filter((d) => d.ageDays <= 30);
    if (receivableBucket === 'overdue') return debtorDealers.filter((d) => d.ageDays > 30);
    return debtorDealers;
  }, [debtorDealers, receivableBucket]);

  const topProductColumns: Column<TopProductRow>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Product',
        sortable: true,
        render: (p) => <span className="font-bold text-xs text-[#1b1f1c]">{p.name}</span>,
      },
      {
        key: 'sku',
        header: 'SKU',
        sortable: true,
        render: (p) => <span className="font-mono text-xs text-[#6b7280]">{p.sku}</span>,
      },
      {
        key: 'units',
        header: 'Sold',
        align: 'right',
        sortable: true,
        sortValue: (p) => p.units,
        render: (p) => (
          <span className="font-mono tabular-nums font-semibold text-xs whitespace-nowrap">
            {p.units.toLocaleString()} pcs
          </span>
        ),
      },
      {
        key: 'revenue',
        header: 'Total',
        align: 'right',
        sortable: true,
        sortValue: (p) => p.revenue,
        render: (p) => (
          <span className="font-mono tabular-nums font-bold text-xs text-primary whitespace-nowrap">
            Rs. {p.revenue.toLocaleString()}
          </span>
        ),
      },
    ],
    []
  );

  const debtorColumns: Column<(typeof debtorDealers)[0]>[] = useMemo(
    () => [
      {
        key: 'businessName',
        header: 'Dealer',
        sortable: true,
        render: (d) => <span className="font-bold text-xs text-[#1b1f1c]">{d.businessName}</span>,
      },
      {
        key: 'contactPerson',
        header: 'Contact',
        sortable: true,
        render: (d) => (
          <span className="text-xs text-[#6b7280]">
            {d.contactPerson} · <span className="font-mono">{d.phone}</span>
          </span>
        ),
      },
      {
        key: 'creditLimit',
        header: 'Limit',
        align: 'right',
        sortable: true,
        sortValue: (d) => d.creditLimit,
        render: (d) => (
          <span className="font-mono tabular-nums text-xs whitespace-nowrap">
            Rs. {d.creditLimit.toLocaleString()}
          </span>
        ),
      },
      {
        key: 'balance',
        header: 'Due',
        align: 'right',
        sortable: true,
        sortValue: (d) => d.balance,
        render: (d) => (
          <span className="font-bold text-[#dc2626] font-mono tabular-nums text-xs whitespace-nowrap">
            Rs. {d.balance.toLocaleString()}
          </span>
        ),
      },
    ],
    []
  );

  const topProdCols = useTableColumns('reports_top_products', topProductColumns);
  const debtorCols = useTableColumns('reports_receivables', debtorColumns);

  const stockValuation = useMemo(
    () =>
      computeStockValuation({
        products,
        getProductStock,
        mobileUnits,
        includeAccessories: productsFeat.enabled || !mobilesFeat.enabled,
        includeSerialized: mobilesFeat.enabled,
      }),
    [products, getProductStock, mobileUnits, productsFeat.enabled, mobilesFeat.enabled]
  );

  const employeePerformance = (allUsers || []).map((u) => {
    const userSales = validSales.filter((s) => s.employeeId === u.id || (s as any).createdBy === u.id);
    const userSalesTotal = userSales.reduce((sum, s) => sum + (s.total || 0), 0);
    const userPayments = validPayments.filter(
      (p) => p.receivedById === u.id || (p as any).receivedBy === u.id
    );
    const userPaymentsTotal = userPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    return {
      user: u,
      salesCount: userSales.length,
      salesTotal: userSalesTotal,
      paymentsCount: userPayments.length,
      paymentsTotal: userPaymentsTotal,
    };
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        actions={
          <>
            <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              leftIcon={<Download className="w-4 h-4" />}
            >
              Print
            </Button>
          </>
        }
      />

      <div>
        <Tabs
          autoSelectAbove={10}
          selectOnMobile
          tabs={reportTabs.map(
            (t): TabItem => ({
              id: t.id,
              label: t.label,
              locked: t.feature.locked,
              badge: t.feature.locked ? <LockBadge compact /> : undefined,
            })
          )}
          activeTab={activeTab}
          onChange={(nextId) => {
            const target = reportTabs.find((t) => t.id === nextId);
            if (target?.feature.locked) {
              target.feature.openUpgrade();
              return;
            }
            setActiveTab(nextId as any);
          }}
          ariaLabel="Report Section"
        />
      </div>

      {activeTab === 'sales' && salesReport.enabled && (
        <div className="space-y-5">
          {serverSummary && isCloudSession && isOnline && (
            <div className="text-[11px] font-mono text-[#4b5563] px-3 py-1.5 rounded-lg bg-[#f2f5ef] border border-[#dde5dc] flex flex-wrap items-center justify-between gap-2">
              <span>
                SQL Server Verified ({getRangeDisplayLabel(dateFilter)}):{' '}
                <strong>{serverSummary.salesSummary.billsCount.toLocaleString()}</strong> bills · Net{' '}
                <strong>Rs. {serverSummary.salesSummary.netSales.toLocaleString()}</strong>
              </span>
              <span>
                Available Phones: <strong>{serverSummary.mobilesSummary.availableCount.toLocaleString()}</strong> · Payable Owed:{' '}
                <strong>Rs. {serverSummary.payablesSummary.totalOwed.toLocaleString()}</strong>
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <StatCard label="Gross Sales" value={totalGrossSales} isCurrency />
            <StatCard label="Discounts" value={totalDiscounts} isCurrency tone="warning" />
            <StatCard
              label={`Net Sales (${getRangeDisplayLabel(dateFilter)})`}
              value={totalNetSales}
              isCurrency
              tone="primary"
              hint={`${validSales.length} bills`}
            />
          </div>

          {(expensesFeat.enabled || ownerDrawingsFeat.enabled) && (() => {
            const rangeExpenses = expensesFeat.enabled
              ? expenses
                  .filter((e) => !e.isReversed && isDateInRange(e.expenseDate, dateFilter))
                  .reduce((s, e) => s + Number(e.amount || 0), 0)
              : 0;
            const rangeDrawings = ownerDrawingsFeat.enabled
              ? ownerCapitalEntries
                  .filter((o) => !o.isReversed && o.entryType === 'withdrawal' && isDateInRange(o.entryDate, dateFilter))
                  .reduce((s, o) => s + Number(o.amount || 0), 0)
              : 0;
            const rangeDeposits = ownerDrawingsFeat.enabled
              ? ownerCapitalEntries
                  .filter((o) => !o.isReversed && o.entryType === 'deposit' && isDateInRange(o.entryDate, dateFilter))
                  .reduce((s, o) => s + Number(o.amount || 0), 0)
              : 0;
            const todayStr = formatLocalDate(new Date());
            const todayDrawerSummary = computeLiveDrawerCashSummary({
              businessDate: todayStr,
              payments,
              dealerLoans,
              supplierPayments,
              expenses,
              ownerCapitalEntries,
              dailyRegisters,
              expensesEnabled: expensesFeat.enabled,
              ownerDrawingsEnabled: ownerDrawingsFeat.enabled,
            });
            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                {expensesFeat.enabled && (
                  <StatCard
                    label={`Expenses (${getRangeDisplayLabel(dateFilter)})`}
                    value={rangeExpenses}
                    isCurrency
                    tone="warning"
                  />
                )}
                {ownerDrawingsFeat.enabled && (
                  <StatCard
                    label={`Owner Drawings (${getRangeDisplayLabel(dateFilter)})`}
                    value={rangeDrawings}
                    isCurrency
                    tone="warning"
                    hint={rangeDeposits > 0 ? `Returned: Rs. ${rangeDeposits.toLocaleString()}` : undefined}
                  />
                )}
                <StatCard
                  label="Cash in Drawer (Today)"
                  value={todayDrawerSummary.drawerCash}
                  isCurrency
                  tone={todayDrawerSummary.drawerCash >= 0 ? 'success' : 'danger'}
                  hint={
                    todayDrawerSummary.ownerDrawingsCash > 0
                      ? `Drawings today: -Rs. ${todayDrawerSummary.ownerDrawingsCash.toLocaleString()}`
                      : 'Live expected drawer cash'
                  }
                />
              </div>
            );
          })()}

          <PageSection
            title={`Top Products (${getRangeDisplayLabel(dateFilter)})`}
            actions={<ColumnViewPopover control={topProdCols.columnControl} align="right" />}
          >
            <DataTable
              columns={topProdCols.visibleColumns}
              data={topProducts}
              keyExtractor={(p) => `${p.sku}-${p.name}`}
              emptyTitle="No sales in this range"
            />
          </PageSection>
        </div>
      )}

      {activeTab === 'receivables' && receivablesReport.enabled && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <StatCard
              label="Total Due"
              value={totalReceivables}
              isCurrency
              tone="danger"
              hint={`${debtorDealers.length} dealers`}
              active={receivableBucket === 'all'}
              onClick={() => setReceivableBucket('all')}
            />
            <StatCard
              label="0 - 30 Days"
              value={recentReceivablesTotal}
              isCurrency
              tone="success"
              hint={`${debtorDealers.filter((d) => d.ageDays <= 30).length} dealers`}
              active={receivableBucket === 'recent'}
              onClick={() =>
                setReceivableBucket((prev) => (prev === 'recent' ? 'all' : 'recent'))
              }
            />
            <StatCard
              label="30+ Days"
              value={overdueReceivablesTotal}
              isCurrency
              tone="warning"
              hint={`${debtorDealers.filter((d) => d.ageDays > 30).length} dealers`}
              active={receivableBucket === 'overdue'}
              onClick={() =>
                setReceivableBucket((prev) => (prev === 'overdue' ? 'all' : 'overdue'))
              }
            />
          </div>

          <PageSection
            title="Pending Balances"
            actions={<ColumnViewPopover control={debtorCols.columnControl} align="right" />}
          >
            <DataTable
              columns={debtorCols.visibleColumns}
              data={filteredDebtors}
              keyExtractor={(d) => d.id}
              emptyTitle="No pending balances"
              onRowClick={dealersDir.enabled ? (d) => setActiveRoute(`/dealers/${d.id}`) : undefined}
            />
          </PageSection>
        </div>
      )}

      {activeTab === 'inventory' && inventoryReport.enabled && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <StatCard
              label="Total Stock at Hand"
              value={`${stockValuation.total.totalUnits.toLocaleString()} units`}
              hint={`${stockValuation.accessories.totalPieces.toLocaleString()} pcs · ${stockValuation.mobiles.unitCount.toLocaleString()} phones`}
              onClick={racksFeat.enabled ? () => setActiveRoute('/inventory') : undefined}
            />
            {canViewCost && (
              <StatCard
                label="Total Stock Cost (Buy)"
                value={stockValuation.total.costValue}
                isCurrency
                tone="primary"
                hint={`Phones: Rs. ${stockValuation.mobiles.costValue.toLocaleString()} · Acc: Rs. ${stockValuation.accessories.costValue.toLocaleString()}`}
                onClick={productsFeat.enabled ? () => setActiveRoute('/products') : undefined}
              />
            )}
            <StatCard
              label="Total Selling Value"
              value={stockValuation.total.sellingValue}
              isCurrency
              tone="success"
              hint={
                canViewCost
                  ? `Projected Margin: Rs. ${stockValuation.total.projectedProfit.toLocaleString()}${
                      stockValuation.total.unpricedMobileCount > 0
                        ? ` (${stockValuation.total.unpricedMobileCount} phones unpriced)`
                        : ''
                    }`
                  : undefined
              }
              onClick={productsFeat.enabled ? () => setActiveRoute('/products') : undefined}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mobilesFeat.enabled && (
              <Card className="p-4 space-y-3 border border-[#dde5dc]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-[#1b1f1c]">Phones (IMEI Stock)</h3>
                    <p className="text-xs text-[#6b7280]">
                      {stockValuation.mobiles.unitCount.toLocaleString()} available unit(s)
                      {stockValuation.mobiles.unpricedCount > 0
                        ? ` · ${stockValuation.mobiles.unpricedCount} price pending`
                        : ''}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => setActiveRoute('/inventory/mobiles')}
                  >
                    View Phones
                  </Button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[#dde5dc]/60 text-xs font-mono tabular-nums">
                  {canViewCost && (
                    <div>
                      <div className="font-sans text-[#6b7280]">Cost Value</div>
                      <div className="font-bold text-[#1b1f1c] mt-0.5">
                        Rs. {stockValuation.mobiles.costValue.toLocaleString()}
                      </div>
                    </div>
                  )}
                  <div>
                    <div className="font-sans text-[#6b7280]">Selling Value</div>
                    <div className="font-bold text-primary mt-0.5">
                      Rs. {stockValuation.mobiles.sellingValue.toLocaleString()}
                    </div>
                  </div>
                  {canViewCost && (
                    <div>
                      <div className="font-sans text-[#6b7280]">Expected Profit</div>
                      <div className="font-bold text-[#15803d] mt-0.5">
                        Rs. {stockValuation.mobiles.projectedProfit.toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            )}

            {productsFeat.enabled && (
              <Card className="p-4 space-y-3 border border-[#dde5dc]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-[#1b1f1c]">Accessories &amp; Parts</h3>
                    <p className="text-xs text-[#6b7280]">
                      {stockValuation.accessories.totalPieces.toLocaleString()} pcs across{' '}
                      {stockValuation.accessories.inStockSkuCount} stocked SKUs
                    </p>
                  </div>
                  <Button variant="outline" size="xs" onClick={() => setActiveRoute('/products')}>
                    View Accessories
                  </Button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[#dde5dc]/60 text-xs font-mono tabular-nums">
                  {canViewCost && (
                    <div>
                      <div className="font-sans text-[#6b7280]">Cost Value</div>
                      <div className="font-bold text-[#1b1f1c] mt-0.5">
                        Rs. {stockValuation.accessories.costValue.toLocaleString()}
                      </div>
                    </div>
                  )}
                  <div>
                    <div className="font-sans text-[#6b7280]">Selling Value</div>
                    <div className="font-bold text-primary mt-0.5">
                      Rs. {stockValuation.accessories.sellingValue.toLocaleString()}
                    </div>
                  </div>
                  {canViewCost && (
                    <div>
                      <div className="font-sans text-[#6b7280]">Expected Profit</div>
                      <div className="font-bold text-[#15803d] mt-0.5">
                        Rs. {stockValuation.accessories.projectedProfit.toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {activeTab === 'employee' && staffReport.enabled && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {employeePerformance.map(
            ({ user, salesCount, salesTotal, paymentsCount, paymentsTotal }) => (
              <Card key={user.id} className="p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                    <User className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-[#1b1f1c]">{user.name}</h3>
                    <p className="text-[11px] font-medium text-primary capitalize">
                      {user.role.replace('_', ' ')}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#dde5dc]/60 text-xs font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="font-sans text-[#6b7280]">Bills</span>
                    <span className="font-bold text-[#1b1f1c]">
                      {salesCount} · Rs. {salesTotal.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-[#6b7280]">Collected</span>
                    <span className="font-bold text-[#16a34a]">
                      {paymentsCount} · Rs. {paymentsTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              </Card>
            )
          )}
        </div>
      )}
    </div>
  );
};
