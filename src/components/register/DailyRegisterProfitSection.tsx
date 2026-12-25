import React from 'react';
import { Badge, MetricTile, PageSection } from '../ui';
import { computeDailyProfitLoss } from '../../lib/financialEngine';

type DailyPnLResult = ReturnType<typeof computeDailyProfitLoss>;

interface DailyRegisterProfitSectionProps {
  selectedDate: string;
  dailyPnL: DailyPnLResult;
  expensesEnabled: boolean;
}

export const DailyRegisterProfitSection: React.FC<DailyRegisterProfitSectionProps> = ({
  selectedDate,
  dailyPnL,
  expensesEnabled,
}) => {
  return (
    <PageSection
      title={`Daily Profit & Loss (${selectedDate})`}
      actions={
        <Badge
          variant={
            dailyPnL.netProfit < 0
              ? 'danger'
              : dailyPnL.netProfit > 0
              ? 'success'
              : 'default'
          }
          size="sm"
        >
          {dailyPnL.netProfit < 0
            ? `Net Loss: Rs. ${Math.abs(dailyPnL.netProfit).toLocaleString()}`
            : `Net Profit: Rs. ${dailyPnL.netProfit.toLocaleString()}`}
        </Badge>
      }
    >
      <div className="space-y-4">
        <div className={`grid grid-cols-2 ${expensesEnabled ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3`}>
          <MetricTile
            label="Net Sales"
            value={`Rs. ${dailyPnL.netRevenue.toLocaleString()}`}
          />

          <MetricTile
            label="Cost of Goods"
            value={`Rs. ${dailyPnL.cogs.toLocaleString()}`}
            valueClassName="text-[#4b5563]"
          />

          <MetricTile
            label="Gross Profit"
            tone={dailyPnL.grossProfit < 0 ? 'danger' : 'primary'}
            className="bg-[#f8faf7] border-[#edf2ec]"
            value={`${dailyPnL.grossProfit < 0 ? '-' : '+'}Rs. ${Math.abs(dailyPnL.grossProfit).toLocaleString()}`}
          />

          {expensesEnabled && (
            <MetricTile
              label="Expenses"
              tone="danger"
              className="bg-[#f8faf7] border-[#edf2ec]"
              value={`-Rs. ${dailyPnL.expenses.toLocaleString()}`}
            />
          )}

          <MetricTile
            label={dailyPnL.netProfit < 0 ? 'Net Loss' : 'Net Profit'}
            tone={dailyPnL.netProfit < 0 ? 'danger' : 'success'}
            className="col-span-2 sm:col-span-1"
            valueClassName="font-extrabold"
            value={`${dailyPnL.netProfit < 0 ? '-' : '+'}Rs. ${Math.abs(dailyPnL.netProfit).toLocaleString()}`}
          />
        </div>

        {dailyPnL.billBreakdown.length > 0 ? (
          <div className="border border-[#edf2ec] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f8faf7] border-b border-[#edf2ec] text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">
                    <th className="py-2 px-3">Invoice #</th>
                    <th className="py-2 px-3">Customer / Dealer</th>
                    <th className="py-2 px-3 text-right">Revenue</th>
                    <th className="py-2 px-3 text-right">Cost</th>
                    <th className="py-2 px-3 text-right">Profit / Loss</th>
                    <th className="py-2 px-3 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ec]">
                  {dailyPnL.billBreakdown.map((row) => (
                    <tr key={row.saleId} className="hover:bg-[#f8faf7]/70">
                      <td className="py-2 px-3 font-mono font-bold text-[#1b1f1c]">
                        {row.invoiceNumber}
                      </td>
                      <td className="py-2 px-3 text-[#4b5563]">{row.customerName}</td>
                      <td className="py-2 px-3 text-right font-mono text-[#1b1f1c]">
                        Rs. {row.revenue.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[#6b7280]">
                        Rs. {row.cogs.toLocaleString()}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono font-bold ${
                          row.profit < 0 ? 'text-[#dc2626]' : 'text-[#16a34a]'
                        }`}
                      >
                        {row.profit < 0 ? '-' : '+'}Rs. {Math.abs(row.profit).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[#6b7280]">
                        {row.marginPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#6b7280]">No sales recorded on {selectedDate} yet.</p>
        )}
      </div>
    </PageSection>
  );
};
