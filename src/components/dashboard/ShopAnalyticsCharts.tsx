import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Sale, Payment, MobileUnit, Product } from '../../types';
import { Tabs } from '../ui/Tabs';
import { useFeature } from '../../hooks/useFeature';

interface ShopAnalyticsChartsProps {
  sales: Sale[];
  payments: Payment[];
  mobileUnits: MobileUnit[];
  products: Product[];
}

const parseDateKey = (raw: string): string => (raw ? raw.slice(0, 10) : '');

const formatShortDay = (isoDate: string): string => {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const ShopAnalyticsCharts: React.FC<ShopAnalyticsChartsProps> = ({
  sales,
  payments,
  mobileUnits,
  products,
}) => {
  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const productsFeat = useFeature('inventory.products_catalog');

  const [cashFlowDays, setCashFlowDays] = useState<'7' | '14'>('7');
  const [mixMode, setMixMode] = useState<'category' | 'payment'>('category');
  const [stockChartMode, setStockChartMode] = useState<'phones' | 'top_items'>(
    mobilesFeat.enabled ? 'phones' : 'top_items'
  );

  useEffect(() => {
    if (!mobilesFeat.enabled && stockChartMode === 'phones') {
      setStockChartMode('top_items');
    }
  }, [mobilesFeat.enabled, stockChartMode]);

  const activeSales = useMemo(() => sales.filter((s) => !s.isReversed), [sales]);

  // CHART 1: Billed vs Collected
  const cashFlowData = useMemo(() => {
    const billedByDay = new Map<string, number>();
    const cashByDay = new Map<string, number>();

    activeSales.forEach((s) => {
      const key = parseDateKey(s.createdAt);
      if (!key) return;
      billedByDay.set(key, (billedByDay.get(key) || 0) + s.total);
    });

    payments.forEach((p) => {
      const key = parseDateKey(p.receivedAt);
      if (!key) return;
      cashByDay.set(key, (cashByDay.get(key) || 0) + p.amount);
    });

    const dayCount = Number(cashFlowDays);
    const todayStr = new Date().toISOString().slice(0, 10);
    const buildWindow = (endStr: string, count: number) => {
      const [y, m, d] = endStr.split('-').map(Number);
      const endDate = new Date(y, m - 1, d);
      const rows = [];
      for (let i = count - 1; i >= 0; i--) {
        const dt = new Date(endDate);
        dt.setDate(endDate.getDate() - i);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
          dt.getDate()
        ).padStart(2, '0')}`;
        rows.push({
          date: key,
          label: formatShortDay(key),
          billed: billedByDay.get(key) || 0,
          cashIn: cashByDay.get(key) || 0,
        });
      }
      return rows;
    };

    let series = buildWindow(todayStr, dayCount);
    const hasActivity = series.some((r) => r.billed > 0 || r.cashIn > 0);
    if (!hasActivity && (billedByDay.size > 0 || cashByDay.size > 0)) {
      const allKeys = Array.from(new Set([...billedByDay.keys(), ...cashByDay.keys()])).sort();
      const mostRecentKey = allKeys[allKeys.length - 1];
      if (mostRecentKey) {
        series = buildWindow(mostRecentKey, dayCount);
      }
    }

    const hasData = series.some((r) => r.billed > 0 || r.cashIn > 0);
    return { series, hasData };
  }, [activeSales, payments, cashFlowDays]);

  // CHART 2: Revenue Split (Phones vs Accessories / Payments)
  const salesMixData = useMemo(() => {
    const serializedProductIds = new Set(
      products.filter((p) => p.trackingType === 'serialized').map((p) => p.id)
    );

    if (mixMode === 'category') {
      let phoneRev = 0;
      let phoneUnits = 0;
      let accRev = 0;
      let accUnits = 0;

      activeSales.forEach((sale) => {
        sale.items.forEach((item) => {
          const isPhone =
            (item.imeis && item.imeis.length > 0) ||
            (item.mobileUnitIds && item.mobileUnitIds.length > 0) ||
            serializedProductIds.has(item.productId);
          if (isPhone) {
            phoneRev += item.lineTotal;
            phoneUnits += item.quantity;
          } else {
            accRev += item.lineTotal;
            accUnits += item.quantity;
          }
        });
      });

      const slices = [
        ...(mobilesFeat.enabled
          ? [{ name: 'Phones', value: phoneRev, meta: `${phoneUnits} units`, color: '#20a386' }]
          : []),
        ...(productsFeat.enabled
          ? [{ name: 'Accessories', value: accRev, meta: `${accUnits} pcs`, color: '#2563eb' }]
          : []),
      ].filter((s) => s.value > 0);
      const total = slices.reduce((sum, s) => sum + s.value, 0);

      return { slices, total };
    }

    let cashTotal = 0;
    let digitalTotal = 0;
    let creditTotal = 0;

    activeSales.forEach((sale) => {
      if (sale.outstandingAmount > 0) creditTotal += sale.outstandingAmount;
      if (sale.amountPaid > 0) {
        if (sale.paymentMethod === 'Cash') cashTotal += sale.amountPaid;
        else digitalTotal += sale.amountPaid;
      }
    });

    const total = cashTotal + digitalTotal + creditTotal;
    const slices = [
      { name: 'Cash', value: cashTotal, meta: '', color: '#20a386' },
      { name: 'Bank / Digital', value: digitalTotal, meta: '', color: '#2563eb' },
      { name: 'Baqi / Due', value: creditTotal, meta: '', color: '#d97706' },
    ].filter((s) => s.value > 0);

    return { slices, total };
  }, [activeSales, products, mixMode, mobilesFeat.enabled, productsFeat.enabled]);

  // CHART 3: Phone Stock & Top Sellers
  const phoneModelStockData = useMemo(() => {
    const map = new Map<string, { model: string; available: number; sold: number }>();
    (mobileUnits || []).forEach((u) => {
      const shortName = u.modelName.replace(/^Apple\s+/i, '');
      const existing = map.get(shortName) || { model: shortName, available: 0, sold: 0 };
      if (u.status === 'available') existing.available += 1;
      else if (u.status === 'sold') existing.sold += 1;
      map.set(shortName, existing);
    });
    return Array.from(map.values())
      .sort((a, b) => b.available + b.sold - (a.available + a.sold))
      .slice(0, 7);
  }, [mobileUnits]);

  const topItemsData = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; qty: number }>();
    activeSales.forEach((sale) => {
      sale.items.forEach((item) => {
        const shortName =
          item.productName.length > 24 ? `${item.productName.slice(0, 24)}…` : item.productName;
        const existing = map.get(item.productId) || { name: shortName, revenue: 0, qty: 0 };
        existing.revenue += item.lineTotal;
        existing.qty += item.quantity;
        map.set(item.productId, existing);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [activeSales]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* CHART 1: Billed vs Collected */}
        <div className="xl:col-span-7 bg-white p-5 rounded-2xl border border-[#dde5dc] flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[#1b1f1c] font-heading">Billed vs Collected</h3>
            <Tabs
              size="sm"
              tone="surface"
              activeTab={cashFlowDays}
              onChange={(v) => setCashFlowDays(v as '7' | '14')}
              tabs={[
                { id: '7', label: '7 Days' },
                { id: '14', label: '14 Days' },
              ]}
            />
          </div>

          <div className="h-[240px] w-full">
            {!cashFlowData.hasData ? (
              <div className="h-full flex items-center justify-center text-xs text-[#6b7280] bg-[#fcfdfa] rounded-xl border border-dashed border-[#dde5dc]">
                No data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlowData.series} margin={{ top: 8, right: 8, left: 6, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2ec" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    axisLine={{ stroke: '#dde5dc' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={72}
                    tickFormatter={(v) => Number(v).toLocaleString()}
                    tick={{ fontSize: 10, fill: '#6b7280' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#f2f5ef', opacity: 0.7 }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#dde5dc',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    formatter={(value: any, name: any) => [
                      `Rs. ${Number(value || 0).toLocaleString()}`,
                      name === 'billed' ? 'Billed' : 'Collected',
                    ]}
                  />
                  <Bar dataKey="billed" name="billed" fill="#20a386" radius={[5, 5, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="cashIn" name="cashIn" fill="#1b1f1c" radius={[5, 5, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="flex items-center gap-5 text-xs text-[#4b5563]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-primary inline-block" />
              <span>Billed</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1b1f1c] inline-block" />
              <span>Collected</span>
            </span>
          </div>
        </div>

        {/* CHART 2: Revenue */}
        <div className="xl:col-span-5 bg-white p-5 rounded-2xl border border-[#dde5dc] flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[#1b1f1c] font-heading">Revenue</h3>
            <Tabs
              size="sm"
              tone="surface"
              activeTab={mixMode}
              onChange={(v) => setMixMode(v as 'category' | 'payment')}
              tabs={[
                { id: 'category', label: 'Items' },
                { id: 'payment', label: 'Payments' },
              ]}
            />
          </div>

          {salesMixData.slices.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-xs text-[#6b7280] bg-[#fcfdfa] rounded-xl border border-dashed border-[#dde5dc]">
              No data yet
            </div>
          ) : (
            <>
              <div className="relative h-[185px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={salesMixData.slices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={80}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {salesMixData.slices.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#dde5dc',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(value: any) => [`Rs. ${Number(value || 0).toLocaleString()}`, 'Amount']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="divide-y divide-[#dde5dc]/70 border-t border-[#dde5dc]/70">
                {salesMixData.slices.map((item) => {
                  const pct = salesMixData.total > 0 ? Math.round((item.value / salesMixData.total) * 100) : 0;
                  return (
                    <div key={item.name} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-semibold text-[#1b1f1c] truncate">{item.name}</span>
                        {item.meta && <span className="text-[#6b7280] shrink-0">· {item.meta}</span>}
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="font-bold text-[#1b1f1c]">Rs. {item.value.toLocaleString()}</span>
                        <span className="text-[#6b7280] ml-1.5">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* CHART 3: Phone Stock / Top Sellers */}
      <div className="bg-white p-5 rounded-2xl border border-[#dde5dc] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-[#1b1f1c] font-heading">
            {stockChartMode === 'phones' && mobilesFeat.enabled ? 'Phone Stock' : 'Top Sellers'}
          </h3>
          {mobilesFeat.enabled && (
            <Tabs
              size="sm"
              tone="surface"
              activeTab={stockChartMode}
              onChange={(v) => setStockChartMode(v as 'phones' | 'top_items')}
              tabs={[
                { id: 'phones', label: 'Phones' },
                { id: 'top_items', label: 'Top Sellers' },
              ]}
            />
          )}
        </div>

        {stockChartMode === 'phones' && mobilesFeat.enabled ? (
          phoneModelStockData.length === 0 ? (
            <div className="h-[210px] flex items-center justify-center text-xs text-[#6b7280] bg-[#fcfdfa] rounded-xl border border-dashed border-[#dde5dc]">
              No phones in stock
            </div>
          ) : (
            <>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={phoneModelStockData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef2ec" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#6b7280' }}
                      axisLine={{ stroke: '#dde5dc' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="model"
                      width={125}
                      tick={{ fontSize: 11, fill: '#1b1f1c', fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#f2f5ef', opacity: 0.7 }}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#dde5dc',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                      formatter={(value: any, name: any) => [
                        `${value}`,
                        name === 'available' ? 'Available' : 'Sold',
                      ]}
                    />
                    <Bar dataKey="available" stackId="a" fill="#20a386" barSize={18} />
                    <Bar dataKey="sold" stackId="a" fill="#94a3b8" radius={[0, 5, 5, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center gap-5 text-xs text-[#4b5563]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-primary inline-block" />
                  <span>Available</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#94a3b8] inline-block" />
                  <span>Sold</span>
                </span>
              </div>
            </>
          )
        ) : topItemsData.length === 0 ? (
          <div className="h-[210px] flex items-center justify-center text-xs text-[#6b7280] bg-[#fcfdfa] rounded-xl border border-dashed border-[#dde5dc]">
            No sales yet
          </div>
        ) : (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topItemsData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2ec" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => Number(v).toLocaleString()}
                  tick={{ fontSize: 10, fill: '#6b7280' }}
                  axisLine={{ stroke: '#dde5dc' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={155}
                  tick={{ fontSize: 11, fill: '#1b1f1c', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f2f5ef', opacity: 0.7 }}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#dde5dc',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(value: any, _name: any, props: any) => [
                    `Rs. ${Number(value || 0).toLocaleString()} (${props?.payload?.qty || 0})`,
                    'Revenue',
                  ]}
                />
                <Bar dataKey="revenue" fill="#20a386" radius={[0, 5, 5, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
