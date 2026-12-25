import React from 'react';
import {
  Award,
  Banknote,
  CreditCard,
  Download,
  ExternalLink,
  Package,
  Printer,
  Receipt,
  RefreshCw,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
} from '../../icons';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, PageHeader, PageSection } from '../../ui';
import { KpiCard } from '../../dashboard/KpiCard';
import { ResponsiveTable, type ResponsiveTableColumn } from '../../shared/ResponsiveTable';
import {
  type PlatformAnalyticsPeriod,
  type PlatformSalesAnalyticsResponse,
  type PlatformShopFeatureItem,
} from '../../../lib/apiAdapter';
import {
  PERIOD_OPTIONS,
  ShopAvatar,
  formatCompactPkr,
  formatPkr,
} from './adminPortalUtils';

type BranchPerfRow = PlatformSalesAnalyticsResponse['shopBreakdown'][number];

interface PlatformSalesSectionProps {
  shops: PlatformShopFeatureItem[];
  salesShopFilter: string;
  onSalesShopFilterChange: (val: string) => void;
  salesPeriod: PlatformAnalyticsPeriod;
  onSalesPeriodChange: (val: PlatformAnalyticsPeriod) => void;
  salesData: PlatformSalesAnalyticsResponse | null;
  onRefresh: () => void;
  onOpenShopPos: (shop: {
    shopId: string;
    shopName: string;
    slug?: string;
    currency?: string;
  }) => void;
}

export const PlatformSalesSection: React.FC<PlatformSalesSectionProps> = ({
  shops,
  salesShopFilter,
  onSalesShopFilterChange,
  salesPeriod,
  onSalesPeriodChange,
  salesData,
  onRefresh,
  onOpenShopPos,
}) => {
  const breakdown = salesData?.shopBreakdown || [];
  const totals = salesData?.totals;

  const handleExportCsv = () => {
    if (!breakdown.length) return;
    const headers = [
      'Branch',
      'Status',
      'Invoices',
      'Avg Bill (PKR)',
      'Gross Sales (PKR)',
      'Revenue Share (%)',
      'Cash Collected (PKR)',
      'Collection Rate (%)',
      'Expenses (PKR)',
      'Net Cash Flow (PKR)',
      'Outstanding Credit (PKR)',
      'Dealers',
      'Accessories',
      'Phones',
      'Accessories Cost (PKR)',
      'Phones Cost (PKR)',
      'Total Stock Cost (PKR)',
      'All-Time Sales (PKR)',
    ];
    const rows = breakdown.map((b) => [
      `"${b.shopName.replace(/"/g, '""')}"`,
      b.status,
      b.invoiceCount,
      b.avgInvoiceValue,
      b.grossSales,
      b.revenueSharePct ?? 0,
      b.cashCollected,
      b.collectionRate ?? 0,
      b.expenses ?? 0,
      b.netCashFlow ?? 0,
      b.outstanding,
      b.dealerCount ?? 0,
      b.productCount ?? 0,
      b.availableMobileCount ?? 0,
      b.accessoriesCost ?? 0,
      b.phonesCost ?? 0,
      b.totalStockCost ?? 0,
      b.allTimeSales ?? 0,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `afridi-communication-overall-report-${salesPeriod}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintReport = () => {
    window.print();
  };

  const branchComparisonChartData = breakdown.map((b) => ({
    name: b.shopName.length > 22 ? `${b.shopName.slice(0, 20)}…` : b.shopName,
    grossSales: b.grossSales,
    cashCollected: b.cashCollected,
    expenses: b.expenses ?? 0,
    outstanding: b.outstanding,
  }));

  const branchColumns: ResponsiveTableColumn<BranchPerfRow>[] = [
    {
      key: 'branch',
      header: 'Branch',
      render: (row) => (
        <div className="flex items-center gap-3 min-w-0">
          <ShopAvatar name={row.shopName} logoUrl={row.logoUrl} />
          <div className="min-w-0">
            <div className="font-bold text-[#1b1f1c] truncate">{row.shopName}</div>
            <div className="text-[11px] text-[#6b7280] capitalize">{row.status}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'invoices',
      header: 'Bills',
      align: 'right',
      render: (row) => (
        <div className="font-mono tabular-nums">
          <div className="font-semibold text-[#1b1f1c]">{row.invoiceCount.toLocaleString()}</div>
          <div className="text-[10px] text-[#6b7280]">Avg {formatPkr(row.avgInvoiceValue)}</div>
        </div>
      ),
    },
    {
      key: 'gross',
      header: 'Gross Sales',
      align: 'right',
      render: (row) => (
        <div className="font-mono tabular-nums">
          <div className="font-bold text-[#1b1f1c]">{formatPkr(row.grossSales)}</div>
          <div className="text-[10px] text-[#6b7280]">{row.revenueSharePct ?? 0}% share</div>
        </div>
      ),
    },
    {
      key: 'collected',
      header: 'Cash Collected',
      align: 'right',
      render: (row) => (
        <div className="font-mono tabular-nums">
          <div className="font-semibold text-primary">{formatPkr(row.cashCollected)}</div>
          <div className="text-[10px] text-[#6b7280]">{row.collectionRate ?? 0}% rate</div>
        </div>
      ),
    },
    {
      key: 'expenses',
      header: 'Expenses',
      align: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-rose-600 tabular-nums">
          {formatPkr(row.expenses ?? 0)}
        </span>
      ),
    },
    {
      key: 'netCash',
      header: 'Net Cash Flow',
      align: 'right',
      render: (row) => {
        const net = row.netCashFlow ?? row.cashCollected - (row.expenses ?? 0);
        return (
          <span
            className={`font-mono font-bold tabular-nums ${
              net >= 0 ? 'text-primary' : 'text-rose-600'
            }`}
          >
            {formatPkr(net)}
          </span>
        );
      },
    },
    {
      key: 'outstanding',
      header: 'Receivables',
      align: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-[#b45309] tabular-nums">
          {formatPkr(row.outstanding)}
        </span>
      ),
    },
    {
      key: 'pos',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          size="xs"
          variant="outline"
          leftIcon={<ExternalLink className="w-3 h-3" />}
          onClick={() => onOpenShopPos(row)}
        >
          Open POS
        </Button>
      ),
    },
  ];

  const leadingBranchId =
    breakdown.length > 1 && breakdown[0].grossSales > 0 ? breakdown[0].shopId : null;

  return (
    <>
      <PageHeader
        title="Overall Branch Performance Report"
        actions={
          <>
            <select
              value={salesShopFilter}
              onChange={(e) => onSalesShopFilterChange(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[#dde5dc] bg-white text-xs font-semibold text-[#1b1f1c] focus:outline-none focus:ring-2 focus:ring-primary max-w-[230px]"
            >
              <option value="">All Branches (Combined)</option>
              {shops.map((s) => (
                <option key={s.shopId} value={s.shopId}>
                  {s.shopName}
                </option>
              ))}
            </select>
            <select
              value={salesPeriod}
              onChange={(e) => onSalesPeriodChange(e.target.value as PlatformAnalyticsPeriod)}
              className="h-9 px-3 rounded-lg border border-[#dde5dc] bg-white text-xs font-semibold text-[#1b1f1c] focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              onClick={handlePrintReport}
              disabled={breakdown.length === 0}
              leftIcon={<Printer className="w-3.5 h-3.5" />}
            >
              Print / PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportCsv}
              disabled={breakdown.length === 0}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onRefresh}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {/* Combined Executive KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label={`Gross Sales (${salesData?.periodLabel || 'Period'})`}
          value={totals?.grossSales ?? 0}
          isCurrency
          icon={TrendingUp}
          cardColor="blue"
        />
        <KpiCard
          label={`Cash Collected (${totals?.collectionRate ?? 0}%)`}
          value={totals?.cashCollected ?? 0}
          isCurrency
          icon={Wallet}
          cardColor="teal"
        />
        <KpiCard
          label="Net Cash Flow (After Expenses)"
          value={totals?.netCashFlow ?? 0}
          isCurrency
          icon={Banknote}
          cardColor="violet"
        />
        <KpiCard
          label="Outstanding Receivables"
          value={totals?.outstanding ?? 0}
          isCurrency
          icon={CreditCard}
          cardColor="amber"
        />
      </div>

      {/* Quick Report Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3">
          <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
            Total Bills Issued
          </div>
          <div className="text-base font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5 flex items-center gap-1.5">
            <Receipt className="w-4 h-4 text-primary" />
            <span>{(totals?.invoiceCount ?? 0).toLocaleString()}</span>
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3">
          <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
            Average Bill Value
          </div>
          <div className="text-base font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5">
            {formatPkr(totals?.avgInvoiceValue ?? 0)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3">
          <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
            Total Branch Expenses
          </div>
          <div className="text-base font-bold font-mono text-rose-600 tabular-nums mt-0.5">
            {formatPkr(totals?.expenses ?? 0)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3">
          <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
            Reversed / Cancelled Bills
          </div>
          <div className="text-base font-bold font-mono text-[#4b5563] tabular-nums mt-0.5">
            {(totals?.reversedCount ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3">
          <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
            Invested Stock Cost
          </div>
          <div className="text-base font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5">
            {formatPkr(totals?.totalStockCost ?? 0)}
          </div>
          <div className="text-[10px] text-[#6b7280] mt-0.5 truncate">
            Acc: {formatPkr(totals?.accessoriesCost ?? 0)} · Phones:{' '}
            {formatPkr(totals?.phonesCost ?? 0)}
          </div>
        </div>
      </div>

      {/* Head-to-Head Branch Performance Cards */}
      {breakdown.length > 0 && (
        <PageSection
          title={`Branch-by-Branch Performance (${salesData?.periodLabel || 'Selected Period'})`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {breakdown.map((branch) => {
              const isLeader = branch.shopId === leadingBranchId;
              const sharePct = Math.min(100, Math.max(0, branch.revenueSharePct ?? 0));
              const netFlow = branch.netCashFlow ?? branch.cashCollected - (branch.expenses ?? 0);

              return (
                <div
                  key={branch.shopId}
                  className={`rounded-2xl border p-5 bg-white space-y-4 transition-all ${
                    isLeader
                      ? 'border-primary/40 ring-1 ring-primary/15 shadow-xs'
                      : 'border-[#dde5dc]'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ShopAvatar name={branch.shopName} logoUrl={branch.logoUrl} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-[#1b1f1c] truncate">
                            {branch.shopName}
                          </h3>
                          <Badge variant={branch.status !== 'suspended' ? 'success' : 'danger'}>
                            {branch.status !== 'suspended' ? 'Active' : 'Suspended'}
                          </Badge>
                          {isLeader && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-light text-primary text-[10px] font-bold">
                              <Award className="w-3 h-3" />
                              Top Performer
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#6b7280] mt-0.5">
                          All-Time Sales:{' '}
                          <span className="font-mono font-semibold text-[#1b1f1c]">
                            {formatPkr(branch.allTimeSales ?? 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <Button
                      size="xs"
                      variant="secondary"
                      leftIcon={<ExternalLink className="w-3 h-3" />}
                      onClick={() => onOpenShopPos(branch)}
                    >
                      Open POS
                    </Button>
                  </div>

                  {/* Revenue Share Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#4b5563]">Revenue Contribution</span>
                      <span className="font-mono font-bold text-primary tabular-nums">
                        {sharePct}% of total sales
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#eef2ed] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${sharePct}%` }}
                      />
                    </div>
                  </div>

                  {/* 6 Core Financial Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-[#f7f8f4] border border-[#e5ede6] p-3">
                      <div className="text-[10px] font-semibold text-[#6b7280] uppercase">
                        Gross Sales
                      </div>
                      <div className="text-sm font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5">
                        {formatPkr(branch.grossSales)}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#f7f8f4] border border-[#e5ede6] p-3">
                      <div className="text-[10px] font-semibold text-[#6b7280] uppercase">
                        Cash Collected
                      </div>
                      <div className="text-sm font-bold font-mono text-primary tabular-nums mt-0.5">
                        {formatPkr(branch.cashCollected)}
                      </div>
                      <div className="text-[10px] text-[#6b7280] mt-0.5">
                        {branch.collectionRate ?? 0}% recovery
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#f7f8f4] border border-[#e5ede6] p-3">
                      <div className="text-[10px] font-semibold text-[#6b7280] uppercase">
                        Expenses
                      </div>
                      <div className="text-sm font-bold font-mono text-rose-600 tabular-nums mt-0.5">
                        {formatPkr(branch.expenses ?? 0)}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#f7f8f4] border border-[#e5ede6] p-3">
                      <div className="text-[10px] font-semibold text-[#6b7280] uppercase">
                        Net Cash Flow
                      </div>
                      <div
                        className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
                          netFlow >= 0 ? 'text-primary' : 'text-rose-600'
                        }`}
                      >
                        {formatPkr(netFlow)}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#f7f8f4] border border-[#e5ede6] p-3">
                      <div className="text-[10px] font-semibold text-[#6b7280] uppercase">
                        Receivables
                      </div>
                      <div className="text-sm font-bold font-mono text-[#b45309] tabular-nums mt-0.5">
                        {formatPkr(branch.outstanding)}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#f7f8f4] border border-[#e5ede6] p-3">
                      <div className="text-[10px] font-semibold text-[#6b7280] uppercase">
                        Bills · Avg
                      </div>
                      <div className="text-sm font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5">
                        {branch.invoiceCount.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-[#6b7280] mt-0.5">
                        Avg {formatPkr(branch.avgInvoiceValue)}
                      </div>
                    </div>
                  </div>

                  {/* Branch Invested Stock Cost */}
                  <div className="rounded-xl bg-[#f7f9f5] border border-[#e5ede6] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[10px] font-semibold text-[#6b7280] uppercase tracking-wider block">
                        Stock Invested (Overall Cost)
                      </span>
                      <span className="text-sm font-bold font-mono text-[#1b1f1c] tabular-nums">
                        {formatPkr(branch.totalStockCost ?? 0)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#4b5563] font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>Accessories: {formatPkr(branch.accessoriesCost ?? 0)}</span>
                      <span>Phones: {formatPkr(branch.phonesCost ?? 0)}</span>
                    </div>
                  </div>

                  {/* Branch Operational Footprint Footer */}
                  <div className="pt-3 border-t border-[#eef2ed] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#4b5563]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#6b7280]" />
                      <strong>{branch.dealerCount ?? 0}</strong> Dealers
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Package className="w-3.5 h-3.5 text-[#6b7280]" />
                      <strong>{branch.productCount ?? 0}</strong> Accessories
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5 text-primary" />
                      <strong>{branch.availableMobileCount ?? 0}</strong> Phones
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </PageSection>
      )}

      {/* Charts Grid: Branch Comparison + 12-Month Trend */}
      <div
        className={`grid grid-cols-1 ${
          branchComparisonChartData.length > 1 ? 'xl:grid-cols-2' : ''
        } gap-6`}
      >
        {branchComparisonChartData.length > 1 && (
          <PageSection title="Branch-to-Branch Comparison">
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={branchComparisonChartData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ede6" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    tickFormatter={(v) => formatCompactPkr(Number(v))}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                  />
                  <Tooltip
                    formatter={(val: number, name: string) => [
                      formatPkr(val),
                      name === 'grossSales'
                        ? 'Gross Sales'
                        : name === 'cashCollected'
                          ? 'Cash Collected'
                          : name === 'expenses'
                            ? 'Expenses'
                            : 'Receivables',
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #dde5dc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="grossSales"
                    name="Gross Sales"
                    fill="#2f6b3b"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="cashCollected"
                    name="Cash Collected"
                    fill="#0d9488"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#e11d48"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </PageSection>
        )}

        <PageSection title="Monthly Overall Performance Trend">
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={salesData?.monthlySeries || []}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ede6" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#6b7280' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#6b7280' }}
                  tickFormatter={(v) => formatCompactPkr(Number(v))}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  formatter={(val: number, name: string) => [
                    formatPkr(val),
                    name === 'grossSales'
                      ? 'Gross Sales'
                      : name === 'cashCollected'
                        ? 'Cash Collected'
                        : 'Expenses',
                  ]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #dde5dc',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="grossSales"
                  name="Gross Sales"
                  fill="#2f6b3b"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="cashCollected"
                  name="Cash Collected"
                  fill="#0d9488"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="expenses"
                  name="Expenses"
                  fill="#e11d48"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </PageSection>
      </div>

      {/* Detailed Branch Breakdown Table */}
      <PageSection title="Detailed Branch Performance Table">
        <ResponsiveTable<BranchPerfRow>
          data={breakdown}
          columns={branchColumns}
          keyExtractor={(row) => row.shopId}
          emptyMessage="No branch activity recorded in the selected period."
        />
      </PageSection>
    </>
  );
};
