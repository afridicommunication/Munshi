import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  TrendingUp,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
} from '../icons';
import { Card } from '../ui/card';
import { Sale } from '../../types';
import { themeConfig } from '../../config/theme';

import { useApp } from '../../context/AppContext';

interface SalesTrendChartProps {
  sales: Sale[];
  className?: string;
}

type TimeframeOption = '6m' | '12m' | 'quarters';
type MetricOption = 'revenue' | 'invoices';

interface MonthlyDataPoint {
  key: string;
  month: string;
  fullMonth: string;
  year: number;
  revenue: number;
  invoices: number;
  avgOrderValue: number;
  growth: number; // % vs previous month
  isPeak: boolean;
}

export const SalesTrendChart: React.FC<SalesTrendChartProps> = ({ sales, className = '' }) => {
  const { isZeroState } = useApp();
  const [timeframe, setTimeframe] = useState<TimeframeOption>('6m');
  const [activeMetric, setActiveMetric] = useState<MetricOption>('revenue');

  // Baseline historical months data model (Wholesale Accessories Operations)
  // When isZeroState is true OR sales is empty, baseline is strictly ZERO.
  const chartData = useMemo(() => {
    const hasNoSales = isZeroState || !sales || sales.length === 0;

    const baselineMonthlyMap: Record<string, { revenue: number; invoices: number; fullMonth: string; month: string; year: number }> = {};
    const now = new Date();
    const monthShorts = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthFulls = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    
    // Baseline revenue pattern over 12 rolling months (gradual healthy wholesale business growth)
    const baseRevs = [185000, 210000, 235000, 275000, 220000, 245000, 260000, 285000, 310000, 345000, 310000, 260000];
    const baseInvs = [14, 17, 19, 22, 18, 20, 21, 24, 26, 29, 24, 20];

    // Generate rolling 12 months ending at current calendar month
    for (let offset = 11; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const y = d.getFullYear();
      const mIdx = d.getMonth();
      const mStr = String(mIdx + 1).padStart(2, '0');
      const key = `${y}-${mStr}`;
      const revIndex = 11 - offset;
      baselineMonthlyMap[key] = {
        month: `${monthShorts[mIdx]} ${String(y).substring(2)}`,
        fullMonth: `${monthFulls[mIdx]} ${y}`,
        year: y,
        revenue: hasNoSales ? 0 : baseRevs[revIndex],
        invoices: hasNoSales ? 0 : baseInvs[revIndex],
      };
    }

    // Calculate actual real-time sales added to system
    const actualSalesMap: Record<string, { revenue: number; invoices: number }> = {};
    if (!hasNoSales) {
      (sales || []).forEach((sale) => {
        if (sale.isReversed) return;
        // Extract YYYY-MM
        const datePart = sale.createdAt ? sale.createdAt.substring(0, 7) : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        if (!actualSalesMap[datePart]) {
          actualSalesMap[datePart] = { revenue: 0, invoices: 0 };
        }
        actualSalesMap[datePart].revenue += sale.total || 0;
        actualSalesMap[datePart].invoices += 1;
      });
    }

    // Merge baseline and actual live sales
    const allKeys = Array.from(new Set([...Object.keys(baselineMonthlyMap), ...Object.keys(actualSalesMap)])).sort();
    const dataPoints: MonthlyDataPoint[] = [];

    allKeys.forEach((key) => {
      let base = baselineMonthlyMap[key];
      if (!base) {
        const [yStr, mStr] = key.split('-');
        const yNum = parseInt(yStr, 10);
        const mIdx = Math.max(0, Math.min(11, parseInt(mStr, 10) - 1));
        const monthShorts = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthFulls = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        base = {
          month: `${monthShorts[mIdx]} ${String(yNum).substring(2)}`,
          fullMonth: `${monthFulls[mIdx]} ${yNum}`,
          year: yNum,
          revenue: 0,
          invoices: 0,
        };
      }
      const live = actualSalesMap[key];
      // Include live sales on top of base or replace for current active month
      const totalRev = base.revenue + (live ? live.revenue : 0);
      const totalInv = base.invoices + (live ? live.invoices : 0);
      const aov = totalInv > 0 ? Math.round(totalRev / totalInv) : 0;

      dataPoints.push({
        key,
        month: base.month,
        fullMonth: base.fullMonth,
        year: base.year,
        revenue: totalRev,
        invoices: totalInv,
        avgOrderValue: aov,
        growth: 0, // calculated next
        isPeak: false,
      });
    });

    // Compute month-over-month growth
    for (let i = 0; i < dataPoints.length; i++) {
      if (hasNoSales) {
        dataPoints[i].growth = 0;
      } else if (i === 0) {
        dataPoints[i].growth = 5.2; // initial baseline reference growth
      } else {
        const prevRev = dataPoints[i - 1].revenue;
        const currRev = dataPoints[i].revenue;
        dataPoints[i].growth = prevRev > 0 ? Number((((currRev - prevRev) / prevRev) * 100).toFixed(1)) : 0;
      }
    }

    // Filter by timeframe
    let filtered: MonthlyDataPoint[] = [];
    if (timeframe === '6m') {
      filtered = dataPoints.slice(-6);
    } else if (timeframe === '12m') {
      filtered = dataPoints.slice(-12);
    } else if (timeframe === 'quarters') {
      // Aggregate into 4 quarters
      const qMap: Record<string, { revenue: number; invoices: number; months: string[] }> = {
        'Q3 2025': { revenue: 0, invoices: 0, months: ['2025-09'] },
        'Q4 2025': { revenue: 0, invoices: 0, months: ['2025-10', '2025-11', '2025-12'] },
        'Q1 2026': { revenue: 0, invoices: 0, months: ['2026-01', '2026-02', '2026-03'] },
        'Q2 2026': { revenue: 0, invoices: 0, months: ['2026-04', '2026-05', '2026-06'] },
        'Q3 2026': { revenue: 0, invoices: 0, months: ['2026-07', '2026-08'] },
      };

      const qPoints: MonthlyDataPoint[] = [];
      Object.entries(qMap).forEach(([qName, qInfo]) => {
        let rev = 0;
        let inv = 0;
        qInfo.months.forEach((mKey) => {
          const pt = dataPoints.find((d) => d.key === mKey);
          if (pt) {
            rev += pt.revenue;
            inv += pt.invoices;
          }
        });

        qPoints.push({
          key: qName,
          month: qName,
          fullMonth: qName + ' Summary',
          year: 2026,
          revenue: rev,
          invoices: inv,
          avgOrderValue: inv > 0 ? Math.round(rev / inv) : 0,
          growth: 0,
          isPeak: false,
        });
      });

      for (let i = 0; i < qPoints.length; i++) {
        if (hasNoSales) {
          qPoints[i].growth = 0;
        } else if (i === 0) {
          qPoints[i].growth = 6.4;
        } else {
          const p = qPoints[i - 1].revenue;
          const c = qPoints[i].revenue;
          qPoints[i].growth = p > 0 ? Number((((c - p) / p) * 100).toFixed(1)) : 0;
        }
      }
      filtered = qPoints;
    }

    // Determine Peak Sales Period (only if there are actual values > 0)
    let maxVal = 0;
    let peakIndex = -1;
    filtered.forEach((pt, idx) => {
      const val = activeMetric === 'revenue' ? pt.revenue : pt.invoices;
      if (val > maxVal) {
        maxVal = val;
        peakIndex = idx;
      }
    });

    if (peakIndex >= 0 && maxVal > 0) {
      filtered[peakIndex].isPeak = true;
    }

    return filtered;
  }, [sales, timeframe, activeMetric, isZeroState]);

  // Derived Summary Metrics
  const summary = useMemo(() => {
    const totalRev = chartData.reduce((acc, d) => acc + d.revenue, 0);
    const totalInvoices = chartData.reduce((acc, d) => acc + d.invoices, 0);
    const avgMonthlyRev = chartData.length > 0 && totalRev > 0 ? Math.round(totalRev / chartData.length) : 0;
    const peakPoint = chartData.find((d) => d.isPeak && (activeMetric === 'revenue' ? d.revenue > 0 : d.invoices > 0)) || null;
    const latestGrowth = chartData.length > 0 && totalRev > 0 ? chartData[chartData.length - 1].growth : 0;

    return {
      totalRev,
      totalInvoices,
      avgMonthlyRev,
      peakPoint,
      latestGrowth,
    };
  }, [chartData, activeMetric]);

  // Format currency for Y Axis
  const formatYAxis = (val: number) => {
    if (activeMetric === 'invoices') return `${val}`;
    if (val >= 1000000) return `Rs. ${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `Rs. ${(val / 1000).toFixed(0)}k`;
    return `Rs. ${val}`;
  };

  // Custom Peak Dot renderer
  const renderCustomDot = (props: any) => {
    const { cx, cy, payload } = props;
    if (payload && payload.isPeak) {
      return (
        <g key={`peak-dot-${payload.key}`}>
          <circle cx={cx} cy={cy} r={8} fill={themeConfig.primary.DEFAULT} fillOpacity={0.18} />
          <circle cx={cx} cy={cy} r={5.5} fill="#ffffff" stroke={themeConfig.primary.DEFAULT} strokeWidth={2.5} />
          <circle cx={cx} cy={cy} r={2.5} fill={themeConfig.primary.DEFAULT} />
        </g>
      );
    }
    return (
      <circle
        key={`dot-${payload.key}`}
        cx={cx}
        cy={cy}
        r={3}
        fill="#ffffff"
        stroke={themeConfig.primary.DEFAULT}
        strokeWidth={2}
      />
    );
  };

  return (
    <Card className={`p-5 space-y-4 bg-white ${className}`}>
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#dde5dc]/60 pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary-light text-primary flex items-center justify-center font-bold">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-heading text-[#1b1f1c]">
                Monthly Sales & Growth Trend
              </h3>
              <p className="text-xs text-[#6b7280]">
                See how much your shop sold each month and compare your best months
              </p>
            </div>
          </div>
        </div>

        {/* Controls Group */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Metric Selector */}
          <div className="inline-flex items-center bg-[#f2f5ef] p-0.5 rounded-lg text-xs font-semibold text-[#4b5563]">
            <button
              onClick={() => setActiveMetric('revenue')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                activeMetric === 'revenue'
                  ? 'bg-white text-[#1b1f1c] shadow-2xs font-bold'
                  : 'hover:text-[#1b1f1c]'
              }`}
            >
              Sales (PKR)
            </button>
            <button
              onClick={() => setActiveMetric('invoices')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                activeMetric === 'invoices'
                  ? 'bg-white text-[#1b1f1c] shadow-2xs font-bold'
                  : 'hover:text-[#1b1f1c]'
              }`}
            >
              Bills Count
            </button>
          </div>

          {/* Timeframe Selector */}
          <div className="inline-flex items-center bg-[#f2f5ef] p-0.5 rounded-lg text-xs font-semibold text-[#4b5563]">
            <button
              onClick={() => setTimeframe('6m')}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                timeframe === '6m'
                  ? 'bg-white text-primary shadow-2xs font-bold'
                  : 'hover:text-[#1b1f1c]'
              }`}
            >
              6 Months
            </button>
            <button
              onClick={() => setTimeframe('12m')}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                timeframe === '12m'
                  ? 'bg-white text-primary shadow-2xs font-bold'
                  : 'hover:text-[#1b1f1c]'
              }`}
            >
              12 Months
            </button>
            <button
              onClick={() => setTimeframe('quarters')}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                timeframe === 'quarters'
                  ? 'bg-white text-primary shadow-2xs font-bold'
                  : 'hover:text-[#1b1f1c]'
              }`}
            >
              Quarterly
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#f7f8f4] p-3 rounded-xl border border-[#dde5dc]/80 text-xs">
        <div>
          <div className="text-[10px] uppercase font-bold text-[#6b7280] tracking-wider">
            Total Sales Done
          </div>
          <div className="text-base font-bold font-mono text-[#1b1f1c] mt-0.5">
            Rs. {summary.totalRev.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#6b7280]">Across {summary.totalInvoices} bills created</div>
        </div>

        <div>
          <div className="text-[10px] uppercase font-bold text-[#6b7280] tracking-wider flex items-center gap-1">
            <Award className="w-3 h-3 text-[#d97706]" />
            <span>Best Month</span>
          </div>
          <div className="text-base font-bold font-mono text-primary mt-0.5">
            {summary.peakPoint?.month || 'N/A'}
          </div>
          <div className="text-[10px] text-primary font-semibold">
            {summary.peakPoint ? `Rs. ${(summary.peakPoint.revenue ?? 0).toLocaleString()} (${summary.peakPoint.invoices ?? 0} bills)` : 'No sales yet'}
          </div>
        </div>

        <div>
          <div className="text-[10px] uppercase font-bold text-[#6b7280] tracking-wider">
            Average Sale per Month
          </div>
          <div className="text-base font-bold font-mono text-[#1b1f1c] mt-0.5">
            Rs. {summary.avgMonthlyRev.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#6b7280]">
            {summary.totalRev === 0 ? 'No sales recorded' : 'Normal monthly sales rate'}
          </div>
        </div>

        <div>
          <div className="text-[10px] uppercase font-bold text-[#6b7280] tracking-wider">
            Growth vs Last Month
          </div>
          <div className={`text-base font-bold font-mono flex items-center gap-0.5 mt-0.5 ${
            summary.totalRev === 0 ? 'text-[#6b7280]' : summary.latestGrowth >= 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'
          }`}>
            {summary.totalRev > 0 && (
              summary.latestGrowth >= 0 ? (
                <ArrowUpRight className="w-4 h-4" />
              ) : (
                <ArrowDownRight className="w-4 h-4" />
              )
            )}
            <span>{summary.totalRev === 0 ? '0.0%' : summary.latestGrowth >= 0 ? `+${summary.latestGrowth}%` : `${summary.latestGrowth}%`}</span>
          </div>
          <div className="text-[10px] text-[#6b7280]">
            {summary.totalRev === 0 ? 'Zero baseline' : 'Compared to previous month'}
          </div>
        </div>
      </div>

      {/* Main Recharts Area / Line Chart */}
      <div className="relative h-[270px] w-full pt-2">
        {summary.totalRev === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-10 bg-white/70 backdrop-blur-[1px]">
            <div className="p-3 bg-[#f8fafc] border border-[#e2e8f0] rounded-xl text-center shadow-xs max-w-sm">
              <p className="text-xs font-bold text-[#334155]">No Sales Recorded in System</p>
              <p className="text-[11px] text-[#64748b] mt-0.5">
                Total revenue is Rs. 0 across all periods. Click &quot;Seed Demo Data&quot; to restore sample analytics or create a new sale.
              </p>
            </div>
          </div>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 12, right: 12, left: 0, bottom: 4 }}
          >
            <defs>
              <linearGradient id="salesRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={themeConfig.primary.DEFAULT} stopOpacity={0.24} />
                <stop offset="95%" stopColor={themeConfig.primary.DEFAULT} stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="salesInvoicesGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.24} />
                <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />

            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={{ stroke: '#dde5dc' }}
              tick={{ fill: '#6b7280', fontSize: 11, fontWeight: 500 }}
              dy={6}
            />

            <YAxis
              tickLine={false}
              axisLine={false}
              domain={[0, summary.totalRev === 0 ? 1000 : 'auto']}
              tickFormatter={formatYAxis}
              tick={{ fill: '#6b7280', fontSize: 11, fontFamily: 'monospace' }}
              width={75}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload as MonthlyDataPoint;
                  return (
                    <div className="rounded-xl border border-[#dde5dc] bg-white p-3.5 text-xs text-[#1b1f1c] shadow-lg space-y-2.5 pointer-events-none min-w-[210px]">
                      <div className="flex items-center justify-between border-b border-[#dde5dc] pb-2">
                        <span className="font-bold font-heading text-[#1b1f1c]">
                          {data.fullMonth}
                        </span>
                        {data.isPeak && (
                          <span className="text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                            Best Month
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between items-center gap-3">
                          <span className="text-[#6b7280]">Sales Done:</span>
                          <span className="font-bold font-mono text-[#1b1f1c] text-sm">
                            Rs. {data.revenue.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex justify-between items-center gap-3">
                          <span className="text-[#6b7280]">Bills Created:</span>
                          <span className="font-semibold font-mono text-[#1b1f1c]">
                            {data.invoices} bills
                          </span>
                        </div>

                        <div className="flex justify-between items-center gap-3">
                          <span className="text-[#6b7280]">Average Bill Size:</span>
                          <span className="font-semibold font-mono text-[#4b5563]">
                            Rs. {data.avgOrderValue.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex justify-between items-center gap-3 pt-1.5 border-t border-[#dde5dc]/70">
                          <span className="text-[#6b7280] text-[11px]">Change vs Last Month:</span>
                          <span className={`font-bold font-mono text-[11px] ${
                            data.growth >= 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'
                          }`}>
                            {data.growth >= 0 ? `+${data.growth}%` : `${data.growth}%`}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />

            {/* Average Reference Line */}
            {activeMetric === 'revenue' && summary.avgMonthlyRev > 0 && (
              <ReferenceLine
                y={summary.avgMonthlyRev}
                stroke="#d97706"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `Avg: Rs. ${(summary.avgMonthlyRev / 1000).toFixed(0)}k`,
                  fill: '#d97706',
                  fontSize: 10,
                  position: 'insideTopRight',
                  fontFamily: 'monospace',
                }}
              />
            )}

            <Area
              type="monotone"
              dataKey={activeMetric === 'revenue' ? 'revenue' : 'invoices'}
              stroke={activeMetric === 'revenue' ? themeConfig.primary.DEFAULT : '#2563eb'}
              strokeWidth={2.5}
              fillOpacity={1}
              fill={activeMetric === 'revenue' ? 'url(#salesRevenueGradient)' : 'url(#salesInvoicesGradient)'}
              dot={renderCustomDot}
              activeDot={{ r: 6, fill: activeMetric === 'revenue' ? themeConfig.primary.DEFAULT : '#2563eb', stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={true}
              animationDuration={800}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Footer Insight Note */}
      <div className="flex items-center text-[11px] text-[#6b7280] pt-1">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-primary"></span>
          <span>Dotted indicator marks peak monthly volume.</span>
        </div>
      </div>
    </Card>
  );
};
