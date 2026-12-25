import React from 'react';
import { Button, Input, PageSection } from '../ui';
import { blockInvalidNumericKeys, MAX_SAFE_PKR } from '../../lib/hardening';
import { DailyRegister } from '../../types';

interface OpenCounterSectionProps {
  selectedDate: string;
  openingCashInput: string;
  onOpeningCashChange: (val: string) => void;
  openingNotesInput: string;
  onOpeningNotesChange: (val: string) => void;
  priorClosedRegister: DailyRegister | null;
  suggestedCarryForward: number;
  onOpenCounter: (e: React.FormEvent) => void;
  liveDayMetrics: {
    billsCount: number;
    totalBilledVolume: number;
    cashSalesTotal: number;
    cashPaymentsReceived: number;
    cashLoansGiven: number;
    cashSupplierPayments: number;
    digitalAndBankTotal: number;
    methodBreakdown: {
      bankTransfer: number;
      jazzCash: number;
      easyPaisa: number;
      cheque: number;
    };
    creditAddedToday: number;
  };
  expensesEnabled: boolean;
  ownerDrawingsEnabled: boolean;
  canViewFinancials?: boolean;
  dayCashExpensesTotal: number;
  dayOwnerCash: { ownerCashAdded: number; ownerDrawingsCash: number };
}

export const OpenCounterSection: React.FC<OpenCounterSectionProps> = ({
  selectedDate,
  openingCashInput,
  onOpeningCashChange,
  openingNotesInput,
  onOpeningNotesChange,
  priorClosedRegister,
  suggestedCarryForward,
  onOpenCounter,
  liveDayMetrics,
  expensesEnabled,
  ownerDrawingsEnabled,
  canViewFinancials = true,
  dayCashExpensesTotal,
  dayOwnerCash,
}) => {
  const previewRows = [
    {
      label: 'Total Bills Created',
      value: canViewFinancials
        ? `${liveDayMetrics.billsCount} (Rs. ${liveDayMetrics.totalBilledVolume.toLocaleString()})`
        : `${liveDayMetrics.billsCount} bill${liveDayMetrics.billsCount === 1 ? '' : 's'}`,
      tone: 'text-[#1b1f1c]',
      visible: true,
    },
    {
      label: 'Cash Received Today',
      value: `+Rs. ${(liveDayMetrics.cashSalesTotal + liveDayMetrics.cashPaymentsReceived).toLocaleString()}`,
      tone: 'text-[#16a34a]',
      visible: true,
    },
    {
      label: 'Cash Paid to Shops / Loans',
      value: `-Rs. ${(liveDayMetrics.cashLoansGiven + liveDayMetrics.cashSupplierPayments).toLocaleString()}`,
      tone: 'text-[#dc2626]',
      visible: true,
    },
    {
      label: 'Bank Transfer',
      value: `Rs. ${liveDayMetrics.methodBreakdown.bankTransfer.toLocaleString()}`,
      tone: 'text-[#1b1f1c]',
      visible: true,
    },
    {
      label: 'Easypaisa',
      value: `Rs. ${liveDayMetrics.methodBreakdown.easyPaisa.toLocaleString()}`,
      tone: 'text-[#1b1f1c]',
      visible: true,
    },
    {
      label: 'JazzCash',
      value: `Rs. ${liveDayMetrics.methodBreakdown.jazzCash.toLocaleString()}`,
      tone: 'text-[#1b1f1c]',
      visible: true,
    },
    {
      label: 'Cheque',
      value: `Rs. ${liveDayMetrics.methodBreakdown.cheque.toLocaleString()}`,
      tone: 'text-[#1b1f1c]',
      visible: true,
    },
    {
      label: 'Credit Issued',
      value: `Rs. ${liveDayMetrics.creditAddedToday.toLocaleString()}`,
      tone: 'text-[#d97706]',
      visible: true,
    },
    {
      label: 'Cash Expenses Logged',
      value: `-Rs. ${dayCashExpensesTotal.toLocaleString()}`,
      tone: 'text-[#dc2626]',
      visible: expensesEnabled && dayCashExpensesTotal > 0,
    },
    {
      label: 'Owner Net Cash (In - Draw)',
      value: `${dayOwnerCash.ownerCashAdded - dayOwnerCash.ownerDrawingsCash >= 0 ? '+' : '-'}Rs. ${Math.abs(dayOwnerCash.ownerCashAdded - dayOwnerCash.ownerDrawingsCash).toLocaleString()}`,
      tone: 'text-[#1b1f1c]',
      visible: ownerDrawingsEnabled && (dayOwnerCash.ownerCashAdded > 0 || dayOwnerCash.ownerDrawingsCash > 0),
    },
  ].filter((r) => r.visible);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <PageSection title={`Open Counter for ${selectedDate}`} className="lg:col-span-2">
        <form onSubmit={onOpenCounter} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Opening Cash in Drawer (PKR)"
              type="number"
              min="0"
              max={MAX_SAFE_PKR}
              step="1"
              required
              placeholder="0"
              onKeyDown={blockInvalidNumericKeys}
              value={openingCashInput}
              onChange={(e) => onOpeningCashChange(e.target.value)}
              className="rounded-xl font-mono font-bold"
              helperText={
                priorClosedRegister
                  ? `Pre-filled from ${priorClosedRegister.businessDate} actual counted closing cash (Rs. ${suggestedCarryForward.toLocaleString()}).`
                  : undefined
              }
            />
            <Input
              label="Opening Notes (Optional)"
              type="text"
              value={openingNotesInput}
              onChange={(e) => onOpeningNotesChange(e.target.value)}
              placeholder="e.g. Morning float verified by cashier"
              className="rounded-xl"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="submit" variant="primary" size="md">
              Open Daily Counter
            </Button>
          </div>
        </form>
      </PageSection>

      <PageSection title="Day Activity Preview">
        <div className="space-y-2.5 text-xs">
          {previewRows.map((row, idx) => (
            <div
              key={row.label}
              className={`flex justify-between py-1.5 ${idx < previewRows.length - 1 ? 'border-b border-[#edf2ec]' : ''
                }`}
            >
              <span className="text-[#6b7280]">{row.label}</span>
              <span className={`font-mono font-bold ${row.tone}`}>{row.value}</span>
            </div>
          ))}
        </div>
      </PageSection>
    </div>
  );
};
