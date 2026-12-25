import React from 'react';
import { Banknote, CreditCard, Edit2, TrendingDown, TrendingUp } from '../icons';
import { DailyRegister } from '../../types';

interface DailyRegisterKpiStripProps {
  selectedDate: string;
  currentRegister: DailyRegister | null;
  suggestedCarryForward: number;
  isEditingOpening: boolean;
  onStartEditOpening: () => void;
  displayCashSales: number;
  displayCashCollections: number;
  displayOwnerCashAdded: number;
  displayCashLoans: number;
  displayCashSupplierPayments: number;
  displayExpenses: number;
  displayOwnerDrawingsCash: number;
  expectedDrawerCash: number;
  digitalAndBankTotal: number;
  expensesEnabled: boolean;
  ownerDrawingsEnabled: boolean;
}

export const DailyRegisterKpiStrip: React.FC<DailyRegisterKpiStripProps> = ({
  selectedDate,
  currentRegister,
  suggestedCarryForward,
  isEditingOpening,
  onStartEditOpening,
  displayCashSales,
  displayCashCollections,
  displayOwnerCashAdded,
  displayCashLoans,
  displayCashSupplierPayments,
  displayExpenses,
  displayOwnerDrawingsCash,
  expectedDrawerCash,
  expensesEnabled,
}) => {
  const totalCashInflow = displayCashSales + displayCashCollections + displayOwnerCashAdded;
  const totalCashOutflow =
    displayCashLoans + displayCashSupplierPayments + displayExpenses + displayOwnerDrawingsCash;

  const shortDate = (() => {
    const parsed = new Date(`${selectedDate}T12:00:00`);
    if (isNaN(parsed.getTime())) return selectedDate;
    return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  })();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
            Opening Cash ({shortDate})
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#1b1f1c] mt-1.5">
            Rs. {(currentRegister ? currentRegister.openingCash : suggestedCarryForward).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {currentRegister?.status === 'open' && !isEditingOpening && (
            <button
              type="button"
              onClick={onStartEditOpening}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0d9488] hover:underline cursor-pointer"
            >
              <Edit2 className="w-3 h-3" />
              Edit
            </button>
          )}
          <div className="w-10 h-10 rounded-xl bg-[#f0fdfa] text-[#0d9488] flex items-center justify-center">
            <Banknote className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
            Cash Inflow
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#16a34a] mt-1.5">
            +Rs. {totalCashInflow.toLocaleString()}
          </p>
        </div>
        <div className="w-10 h-10 rounded-xl bg-[#f0fdf4] text-[#16a34a] flex items-center justify-center shrink-0">
          <TrendingUp className="w-5 h-5" />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
            {expensesEnabled ? 'Cash Outflow & Expenses' : 'Cash Outflow'}
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#dc2626] mt-1.5">
            -Rs. {totalCashOutflow.toLocaleString()}
          </p>
        </div>
        <div className="w-10 h-10 rounded-xl bg-[#fef2f2] text-[#dc2626] flex items-center justify-center shrink-0">
          <TrendingDown className="w-5 h-5" />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#dde5dc] p-4 flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
            Expected Drawer Cash
          </p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#1b1f1c] mt-1.5">
            Rs. {expectedDrawerCash.toLocaleString()}
          </p>
        </div>
        <div className="w-10 h-10 rounded-xl bg-[#eef2ff] text-[#4f46e5] flex items-center justify-center shrink-0">
          <CreditCard className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
};
