import React from 'react';
import { Printer, X } from '../icons';
import { Button } from '../ui/Button';
import { BusinessSettings, DailyRegister } from '../../types';
import { formatLocalTimestamp } from '../../lib/dateUtils';
import { computeDailyProfitLoss } from '../../lib/financialEngine';

type DailyPnLResult = ReturnType<typeof computeDailyProfitLoss>;

interface DailyRegisterPrintModalProps {
  currentRegister: DailyRegister;
  onClose: () => void;
  tenantLogoUrl: string;
  shopDisplayName: string;
  businessSettings: BusinessSettings;
  displayCashSales: number;
  displayCashCollections: number;
  displayOwnerCashAdded: number;
  displayCashLoans: number;
  displayCashSupplierPayments: number;
  displayExpenses: number;
  displayOwnerDrawingsCash: number;
  digitalAndBankTotal: number;
  billsCount: number;
  totalBilledVolume: number;
  creditAddedToday: number;
  expectedDrawerCash: number;
  parsedCountedCash: number;
  liveVariance: number;
  expensesEnabled: boolean;
  ownerDrawingsEnabled: boolean;
  canViewFinancials?: boolean;
  canViewProfit: boolean;
  dailyPnL: DailyPnLResult;
}

export const DailyRegisterPrintModal: React.FC<DailyRegisterPrintModalProps> = ({
  currentRegister,
  onClose,
  tenantLogoUrl,
  shopDisplayName,
  businessSettings,
  displayCashSales,
  displayCashCollections,
  displayOwnerCashAdded,
  displayCashLoans,
  displayCashSupplierPayments,
  displayExpenses,
  displayOwnerDrawingsCash,
  digitalAndBankTotal,
  billsCount,
  totalBilledVolume,
  creditAddedToday,
  expectedDrawerCash,
  parsedCountedCash,
  liveVariance,
  expensesEnabled,
  ownerDrawingsEnabled,
  canViewFinancials = true,
  canViewProfit,
  dailyPnL,
}) => {
  const drawerRows: Array<{
    label: string;
    detail: string;
    amountDisplay: string;
    toneClass?: string;
    visible: boolean;
  }> = [
    {
      label: 'Opening Float',
      detail: 'Cash in drawer at counter open',
      amountDisplay: `Rs. ${currentRegister.openingCash.toLocaleString()}`,
      visible: true,
    },
    {
      label: 'POS Cash Sales',
      detail: 'Upfront cash received on bills',
      amountDisplay: `+Rs. ${displayCashSales.toLocaleString()}`,
      toneClass: 'text-emerald-700',
      visible: true,
    },
    {
      label: 'Dealer Cash Collections',
      detail: 'Dealer credit collections',
      amountDisplay: `+Rs. ${displayCashCollections.toLocaleString()}`,
      toneClass: 'text-emerald-700',
      visible: true,
    },
    {
      label: 'Owner Cash Returned / Added',
      detail: 'Cash deposited back into drawer by owner',
      amountDisplay: `+Rs. ${displayOwnerCashAdded.toLocaleString()}`,
      toneClass: 'text-emerald-700',
      visible: ownerDrawingsEnabled && displayOwnerCashAdded > 0,
    },
    {
      label: 'Cash Loans Given',
      detail: 'Cash advanced to dealers',
      amountDisplay: `-Rs. ${displayCashLoans.toLocaleString()}`,
      toneClass: 'text-rose-600',
      visible: true,
    },
    {
      label: 'Supplier Cash Payments',
      detail: 'Cash paid to shops from drawer',
      amountDisplay: `-Rs. ${displayCashSupplierPayments.toLocaleString()}`,
      toneClass: 'text-rose-600',
      visible: true,
    },
    {
      label: 'Daily Cash Expenses',
      detail: currentRegister.closingNotes || 'Shop & miscellaneous expenses',
      amountDisplay: `-Rs. ${displayExpenses.toLocaleString()}`,
      toneClass: 'text-rose-600',
      visible: expensesEnabled,
    },
    {
      label: 'Owner Profit Drawings (Cash)',
      detail: 'Profit withdrawn by owner from drawer',
      amountDisplay: `-Rs. ${displayOwnerDrawingsCash.toLocaleString()}`,
      toneClass: 'text-amber-700',
      visible: ownerDrawingsEnabled && displayOwnerDrawingsCash > 0,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center p-4 sm:p-6 overflow-y-auto print:static print:bg-white print:p-0 print:block">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-none print:rounded-none">
        <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Daily Cash Closing Report — {currentRegister.businessDate}
            </h3>
            <p className="text-xs text-slate-500">A4 Print-ready Daily Cash Statement</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={() => window.print()}
            >
              Print A4
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="printable-invoice" className="p-8 sm:p-10 bg-white text-slate-900 space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-6 border-b border-slate-200 pb-6">
            <div className="flex items-start gap-3">
              <img
                src={tenantLogoUrl}
                alt={shopDisplayName}
                className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white p-0.5 shrink-0"
              />
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 uppercase">
                  {shopDisplayName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{businessSettings.address}</p>
                <p className="text-xs text-slate-500">
                  Phone: {businessSettings.phone}
                  {businessSettings.ntn || businessSettings.taxNumber
                    ? ` · NTN/STRN: ${businessSettings.ntn || businessSettings.taxNumber}`
                    : ''}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                DAILY CASH CLOSING REPORT
              </p>
              <p className="text-xl font-extrabold font-mono text-slate-900 mt-0.5">
                {currentRegister.businessDate}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Status:{' '}
                <span className="font-bold uppercase text-slate-800">{currentRegister.status}</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Printed: {formatLocalTimestamp(new Date())}
              </p>
            </div>
          </div>

          {/* Shift Metadata Box */}
          <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                OPENED BY
              </p>
              <p className="font-bold text-slate-900 mt-0.5">{currentRegister.openedByName}</p>
              <p className="font-mono text-slate-500">{currentRegister.openedAt}</p>
              {currentRegister.openingNotes && (
                <p className="text-slate-600 mt-1">Note: {currentRegister.openingNotes}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                CLOSED BY
              </p>
              <p className="font-bold text-slate-900 mt-0.5">
                {currentRegister.closedByName || 'Counter Still Open'}
              </p>
              <p className="font-mono text-slate-500">{currentRegister.closedAt || '—'}</p>
              {currentRegister.closingNotes && (
                <p className="text-slate-600 mt-1">Note: {currentRegister.closingNotes}</p>
              )}
            </div>
          </div>

          {/* A4 Reconciliation Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Register Component</th>
                  <th className="py-2.5 px-4">Details</th>
                  <th className="py-2.5 px-4 text-right">Amount (PKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drawerRows
                  .filter((row) => row.visible)
                  .map((row) => (
                    <tr key={row.label}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{row.label}</td>
                      <td className="py-2.5 px-4 text-slate-500">{row.detail}</td>
                      <td className={`py-2.5 px-4 text-right font-mono font-bold ${row.toneClass || ''}`}>
                        {row.amountDisplay}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Financial Summary & Non-Cash Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-slate-200">
            <div className="space-y-1.5 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                NON-CASH &amp; CREDIT ACTIVITY (EXCLUDED FROM DRAWER)
              </p>
              <div className="flex justify-between">
                <span className="text-slate-600">Bank Transfer / Digital Wallets:</span>
                <span className="font-mono font-semibold">
                  Rs. {digitalAndBankTotal.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  {canViewFinancials ? `Total Billed (${billsCount} invoices):` : 'Bills Created Today:'}
                </span>
                <span className="font-mono font-semibold">
                  {canViewFinancials
                    ? `Rs. ${totalBilledVolume.toLocaleString()}`
                    : `${billsCount} invoice${billsCount === 1 ? '' : 's'}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Credit Issued Today:</span>
                <span className="font-mono font-semibold">
                  Rs. {creditAddedToday.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Expected Cash in Drawer:</span>
                <span className="font-mono font-bold text-slate-900">
                  Rs. {expectedDrawerCash.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between py-1 border-t border-slate-200">
                <span className="font-bold text-slate-900 text-sm">Actual Counted Cash:</span>
                <span className="font-mono font-extrabold text-slate-900 text-base">
                  Rs.{' '}
                  {(currentRegister.status === 'closed'
                    ? Number(currentRegister.actualClosingCash ?? 0)
                    : parsedCountedCash
                  ).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Drawer Variance:</span>
                <span className="font-mono font-bold text-slate-900">
                  {liveVariance > 0 ? '+' : ''}Rs. {liveVariance.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {canViewProfit && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                DAILY PROFIT &amp; LOSS SUMMARY
              </p>
              <div className={`grid grid-cols-2 ${expensesEnabled ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3`}>
                <div>
                  <span className="text-slate-500 block">Net Sales</span>
                  <span className="font-mono font-bold text-slate-900">
                    Rs. {dailyPnL.netRevenue.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Cost (COGS)</span>
                  <span className="font-mono font-bold text-slate-700">
                    Rs. {dailyPnL.cogs.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Gross Profit</span>
                  <span className="font-mono font-bold text-slate-900">
                    {dailyPnL.grossProfit < 0 ? '-' : '+'}Rs.{' '}
                    {Math.abs(dailyPnL.grossProfit).toLocaleString()}
                  </span>
                </div>
                {expensesEnabled && (
                  <div>
                    <span className="text-slate-500 block">Expenses</span>
                    <span className="font-mono font-bold text-rose-600">
                      -Rs. {dailyPnL.expenses.toLocaleString()}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500 block">
                    {dailyPnL.netProfit < 0 ? 'Net Loss' : 'Net Profit'}
                  </span>
                  <span
                    className={`font-mono font-extrabold ${
                      dailyPnL.netProfit < 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {dailyPnL.netProfit < 0 ? '-' : '+'}Rs.{' '}
                    {Math.abs(dailyPnL.netProfit).toLocaleString()} ({dailyPnL.netMarginPct}%)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Signatures */}
          <div className="pt-8 mt-6 border-t border-slate-200 grid grid-cols-2 gap-10 text-xs">
            <div className="pt-8 border-t border-slate-300 text-center text-slate-500 font-semibold">
              Cashier Signature
            </div>
            <div className="pt-8 border-t border-slate-300 text-center text-slate-500 font-semibold">
              Owner / Manager Verification
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
