import React from 'react';
import {
  Banknote,
  CreditCard,
  ExternalLink,
  Plus,
  Receipt,
  RefreshCw,
  Smartphone,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from '../../icons';
import {
  Area,
  AreaChart,
  CartesianGrid,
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
  type PlatformOverviewResponse,
} from '../../../lib/apiAdapter';
import {
  PERIOD_OPTIONS,
  ShopAvatar,
  formatCompactPkr,
  formatPkr,
} from './adminPortalUtils';

type TopBranchRow = PlatformOverviewResponse['topShops'][number];

interface PlatformOverviewSectionProps {
  period: PlatformAnalyticsPeriod;
  onPeriodChange: (p: PlatformAnalyticsPeriod) => void;
  loading: boolean;
  overview: PlatformOverviewResponse | null;
  shopsCount: number;
  canManageBranches: boolean;
  revenueSparkline: number[];
  cashSparkline: number[];
  sparklineLabels: string[];
  openingPosShopId: string | null;
  onRefresh: () => void;
  onCreateShop: () => void;
  onEditShop: (shopId: string, tab: 'profile' | 'owner' | 'modules' | 'credit') => void;
  onOpenShopPos: (shop: {
    shopId: string;
    shopName: string;
    slug?: string;
    currency?: string;
  }) => void;
  onNavigate: (route: string) => void;
}

export const PlatformOverviewSection: React.FC<PlatformOverviewSectionProps> = ({
  period,
  onPeriodChange,
  loading,
  overview,
  shopsCount,
  canManageBranches,
  revenueSparkline,
  cashSparkline,
  sparklineLabels,
  openingPosShopId,
  onRefresh,
  onCreateShop,
  onEditShop,
  onOpenShopPos,
  onNavigate,
}) => {
  const branchColumns: ResponsiveTableColumn<TopBranchRow>[] = [
    {
      key: 'branch',
      header: 'Branch',
      render: (branch) => (
        <div className="flex items-center gap-3 min-w-0">
          <ShopAvatar name={branch.shopName} logoUrl={branch.logoUrl} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#1b1f1c] truncate">{branch.shopName}</span>
              <Badge variant={branch.status !== 'suspended' ? 'success' : 'danger'}>
                {branch.status !== 'suspended' ? 'Active' : 'Suspended'}
              </Badge>
            </div>
            <div className="text-[11px] text-[#6b7280] truncate mt-0.5">
              {branch.dealerCount ?? 0} dealers ·{' '}
              {branch.availableMobileCount ?? 0} phones in stock · Stock:{' '}
              {formatPkr(branch.totalStockCost ?? 0)}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'invoices',
      header: 'Bills',
      align: 'right',
      render: (branch) => (
        <span className="font-mono font-semibold text-[#1b1f1c] tabular-nums">
          {branch.periodInvoices.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'sales',
      header: 'Period Sales',
      align: 'right',
      render: (branch) => (
        <span className="font-bold font-mono text-[#1b1f1c] tabular-nums">
          {formatPkr(branch.periodSales)}
        </span>
      ),
    },
    {
      key: 'cash',
      header: 'Cash Collected',
      align: 'right',
      render: (branch) => (
        <span className="font-mono font-semibold text-primary tabular-nums">
          {formatPkr(branch.periodCashCollected ?? 0)}
        </span>
      ),
    },
    {
      key: 'allTime',
      header: 'All-Time Sales',
      align: 'right',
      render: (branch) => (
        <span className="font-mono font-semibold text-[#4b5563] tabular-nums">
          {formatPkr(branch.allTimeSales)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (branch) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            size="xs"
            variant="outline"
            onClick={() => onEditShop(branch.shopId, 'profile')}
          >
            Edit
          </Button>
          <Button
            size="xs"
            variant="secondary"
            disabled={openingPosShopId === branch.shopId}
            leftIcon={<ExternalLink className="w-3 h-3" />}
            onClick={() => onOpenShopPos(branch)}
          >
            {openingPosShopId === branch.shopId ? 'Opening...' : 'Open POS'}
          </Button>
        </div>
      ),
    },
  ];

  const periodExpenses = overview?.kpis.periodExpenses ?? 0;
  const periodNetCashFlow = overview?.kpis.periodNetCashFlow ?? 0;
  const collectionRate = overview?.kpis.collectionRate ?? 0;

  return (
    <>
      <PageHeader
        title="Owner Overview"
        actions={
          <>
            <select
              value={period}
              onChange={(e) => onPeriodChange(e.target.value as PlatformAnalyticsPeriod)}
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
              onClick={onRefresh}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            >
              Refresh
            </Button>
            {canManageBranches && (
              <Button
                size="sm"
                variant="primary"
                onClick={onCreateShop}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Create Branch
              </Button>
            )}
          </>
        }
      />

      {/* Primary Executive KPIs across all branches */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Active Branches"
          value={`${overview?.kpis.activeShops ?? 0} / ${overview?.kpis.totalShops ?? shopsCount}`}
          icon={Store}
          cardColor="teal"
          onClick={() => onNavigate('/admin/shops')}
        />
        <KpiCard
          label={`Combined Sales (${overview?.periodLabel || 'Period'})`}
          value={overview?.kpis.periodGrossSales ?? 0}
          isCurrency
          icon={TrendingUp}
          cardColor="blue"
          sparklineData={revenueSparkline}
          sparklineLabels={sparklineLabels}
          onClick={() => onNavigate('/admin/sales')}
        />
        <KpiCard
          label="Total Cash Collected"
          value={overview?.kpis.periodCashCollected ?? 0}
          isCurrency
          icon={Wallet}
          cardColor="violet"
          sparklineData={cashSparkline}
          sparklineLabels={sparklineLabels}
          onClick={() => onNavigate('/admin/sales')}
        />
        <KpiCard
          label="Credit Receivables"
          value={overview?.kpis.periodOutstanding ?? 0}
          isCurrency
          icon={CreditCard}
          cardColor="amber"
          onClick={() => onNavigate('/admin/sales')}
        />
      </div>

      {/* Secondary Combined Operations Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
              Branch Expenses
            </div>
            <div className="text-base font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5">
              {formatPkr(periodExpenses)}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Banknote className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
              Net Cash Flow
            </div>
            <div
              className={`text-base font-bold font-mono tabular-nums mt-0.5 ${periodNetCashFlow >= 0 ? 'text-primary' : 'text-rose-600'
                }`}
            >
              {formatPkr(periodNetCashFlow)}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-primary flex items-center justify-center shrink-0">
            <TrendingUp className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
              Bills · Recovery
            </div>
            <div className="text-base font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5">
              {(overview?.kpis.periodInvoiceCount ?? 0).toLocaleString()}{' '}
              <span className="text-xs font-semibold text-primary">({collectionRate}%)</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Receipt className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
              Invested Stock Cost
            </div>
            <div className="text-base font-bold font-mono text-[#1b1f1c] tabular-nums mt-0.5">
              {formatPkr(overview?.kpis.totalStockCost ?? 0)}
            </div>
            <div className="text-[10px] text-[#6b7280] truncate mt-0.5">
              Acc: {formatPkr(overview?.kpis.accessoriesCost ?? 0)} · Phones:{' '}
              {formatPkr(overview?.kpis.phonesCost ?? 0)}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-primary flex items-center justify-center shrink-0">
            <Banknote className="w-4.5 h-4.5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#dde5dc] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
              Dealers · Phones
            </div>
            <div className="text-sm font-bold text-[#1b1f1c] tabular-nums mt-1 flex items-center gap-2 flex-wrap">
              <span>{overview?.kpis.totalDealers ?? 0} dealers</span>
              <span className="text-[#9ca3af]">·</span>
              <span>{overview?.kpis.totalAvailableMobiles ?? 0} phones</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            {overview?.kpis.totalAvailableMobiles ? (
              <Smartphone className="w-4.5 h-4.5" />
            ) : (
              <Users className="w-4.5 h-4.5" />
            )}
          </div>
        </div>
      </div>

      <PageSection
        title="Combined Sales & Cash Collection Trend"
        actions={
          <Button size="xs" variant="outline" onClick={() => onNavigate('/admin/sales')}>
            Open Overall Report
          </Button>
        }
      >
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={overview?.monthlySeries || []}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="saGrossGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2f6b3b" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#2f6b3b" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="saCashGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0d9488" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#0d9488" stopOpacity={0.01} />
                </linearGradient>
              </defs>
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
                  name === 'grossSales' ? 'Gross Sales' : 'Cash Collected',
                ]}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #dde5dc',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="grossSales"
                stroke="#2f6b3b"
                strokeWidth={2.5}
                fill="url(#saGrossGrad)"
              />
              <Area
                type="monotone"
                dataKey="cashCollected"
                stroke="#0d9488"
                strokeWidth={2}
                fill="url(#saCashGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </PageSection>

      <PageSection
        title="Branches Performance Overview"
        actions={
          <Button size="xs" variant="outline" onClick={() => onNavigate('/admin/shops')}>
            View All Branches ({shopsCount})
          </Button>
        }
      >
        <ResponsiveTable
          data={overview?.topShops || []}
          columns={branchColumns}
          keyExtractor={(row) => row.shopId}
          emptyMessage={
            canManageBranches
              ? 'No branches created yet. Click Create Branch to add your first branch.'
              : 'No branches found.'
          }
        />
      </PageSection>
    </>
  );
};
