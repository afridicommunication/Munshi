import React from 'react';
import { AlertTriangle, Lock } from '../icons';
import { AlertBanner, Badge, Button, Input, PageSection } from '../ui';
import { blockInvalidNumericKeys, MAX_SAFE_PKR } from '../../lib/hardening';
import { DailyRegister } from '../../types';
import { buildRegisterCashLines } from './registerCashLines';

interface ActiveShiftClosingSectionProps {
  selectedDate: string;
  currentRegister: DailyRegister;
  priorClosedRegister: DailyRegister | null;
  suggestedCarryForward: number;
  isEditingOpening: boolean;
  onToggleEditOpening: () => void;
  editOpeningInput: string;
  onEditOpeningInputChange: (val: string) => void;
  editOpeningNotes: string;
  onEditOpeningNotesChange: (val: string) => void;
  onUpdateOpening: (params: { openingCash: number; openingNotes?: string }) => { success: boolean };
  expensesEnabled: boolean;
  ownerDrawingsEnabled: boolean;
  canViewFinancials?: boolean;
  standaloneCashExpenses: number;
  registerExtraCashExpenses: number;
  cashExpensesInput: string;
  onCashExpensesChange: (val: string) => void;
  actualClosingInput: string;
  onActualClosingChange: (val: string) => void;
  closingNotesInput: string;
  onClosingNotesChange: (val: string) => void;
  expectedDrawerCash: number;
  liveVariance: number;
  displayCashSales: number;
  displayCashCollections: number;
  displayOwnerCashAdded: number;
  displayCashLoans: number;
  displayCashSupplierPayments: number;
  displayExpenses: number;
  displayOwnerDrawingsCash: number;
  digitalAndBankTotal: number;
  methodBreakdown: {
    bankTransfer: number;
    jazzCash: number;
    easyPaisa: number;
    cheque: number;
  };
  externalCashSupplierPayments: number;
  billsCount: number;
  totalBilledVolume: number;
  onNavigateExpenses: () => void;
  onCloseCounter: (e: React.FormEvent) => void;
}

export const ActiveShiftClosingSection: React.FC<ActiveShiftClosingSectionProps> = ({
  selectedDate,
  currentRegister,
  priorClosedRegister,
  suggestedCarryForward,
  isEditingOpening,
  onToggleEditOpening,
  editOpeningInput,
  onEditOpeningInputChange,
  editOpeningNotes,
  onEditOpeningNotesChange,
  onUpdateOpening,
  expensesEnabled,
  ownerDrawingsEnabled,
  canViewFinancials = true,
  standaloneCashExpenses,
  registerExtraCashExpenses,
  cashExpensesInput,
  onCashExpensesChange,
  actualClosingInput,
  onActualClosingChange,
  closingNotesInput,
  onClosingNotesChange,
  expectedDrawerCash,
  liveVariance,
  displayCashSales,
  displayCashCollections,
  displayOwnerCashAdded,
  displayCashLoans,
  displayCashSupplierPayments,
  displayExpenses,
  displayOwnerDrawingsCash,
  methodBreakdown,
  externalCashSupplierPayments,
  billsCount,
  totalBilledVolume,
  onNavigateExpenses,
  onCloseCounter,
}) => {
  const cashLines = buildRegisterCashLines({
    openingCash: currentRegister.openingCash,
    cashSales: displayCashSales,
    cashCollections: displayCashCollections,
    ownerCashAdded: displayOwnerCashAdded,
    cashLoans: displayCashLoans,
    cashSupplierPayments: displayCashSupplierPayments,
    cashExpenses: displayExpenses,
    ownerDrawingsCash: displayOwnerDrawingsCash,
    expensesEnabled,
    ownerDrawingsEnabled,
    expenseLabelSuffix:
      standaloneCashExpenses > 0 && registerExtraCashExpenses > 0 ? ' (Vouchers + Petty)' : '',
  });

  const varianceTextClass =
    liveVariance === 0
      ? 'text-[#15803d]'
      : liveVariance > 0
        ? 'text-[#0d9488]'
        : 'text-[#dc2626]';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <PageSection
        title={`Close Register (${currentRegister.businessDate})`}
        className="lg:col-span-2"
        actions={
          <Badge variant="warning" size="sm">
            Counter Open
          </Badge>
        }
      >
        {priorClosedRegister && currentRegister.openingCash !== suggestedCarryForward && (
          <AlertBanner
            variant="warning"
            className="mb-4"
            icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
            actions={
              <Button
                type="button"
                size="xs"
                variant="primary"
                onClick={() => onUpdateOpening({ openingCash: suggestedCarryForward })}
              >
                Sync Opening to Rs. {suggestedCarryForward.toLocaleString()}
              </Button>
            }
          >
            Current opening is <strong>Rs. {currentRegister.openingCash.toLocaleString()}</strong>, while{' '}
            <strong>{priorClosedRegister.businessDate}</strong> actual counted closing cash was{' '}
            <strong>Rs. {suggestedCarryForward.toLocaleString()}</strong>.
          </AlertBanner>
        )}

        {isEditingOpening && (
          <div className="mb-4 rounded-xl border border-[#dde5dc] bg-[#f8faf7] p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Updated Opening Cash (PKR)"
                inputSize="sm"
                type="number"
                min="0"
                step="1"
                value={editOpeningInput}
                onChange={(e) => onEditOpeningInputChange(e.target.value)}
                className="font-mono font-bold"
              />
              <Input
                label="Opening Notes"
                inputSize="sm"
                type="text"
                value={editOpeningNotes}
                onChange={(e) => onEditOpeningNotesChange(e.target.value)}
                placeholder="Reason or note for opening float"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" size="xs" variant="outline" onClick={onToggleEditOpening}>
                Cancel
              </Button>
              <Button
                type="button"
                size="xs"
                variant="primary"
                onClick={() => {
                  const nextVal = Math.max(0, Number(editOpeningInput) || 0);
                  const res = onUpdateOpening({
                    openingCash: nextVal,
                    openingNotes: editOpeningNotes,
                  });
                  if (res.success) {
                    onToggleEditOpening();
                  }
                }}
              >
                Save Opening Cash
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={onCloseCounter} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <Input
              label="Counted Cash in Drawer (PKR)"
              type="number"
              min="0"
              max={MAX_SAFE_PKR}
              step="1"
              required
              onKeyDown={blockInvalidNumericKeys}
              value={actualClosingInput}
              onChange={(e) => onActualClosingChange(e.target.value)}
              placeholder="Enter physical drawer cash"
              className="rounded-xl bg-white font-mono font-bold"
              labelAction={
                <button
                  type="button"
                  onClick={() => onActualClosingChange(String(Math.max(0, expectedDrawerCash)))}
                  className="text-[11px] font-semibold text-[#0d9488] hover:underline cursor-pointer"
                >
                  Match Expected
                </button>
              }
            />

            <div className="w-full">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
                  Closing Variance
                </span>
                <span className="text-[11px] text-[#6b7280]">Counted vs Expected</span>
              </div>
              <div className="w-full h-10 px-3.5 rounded-xl border border-[#dde5dc] bg-white flex items-center justify-between">
                <span className={`text-sm font-bold font-mono tabular-nums ${varianceTextClass}`}>
                  {liveVariance > 0 ? '+' : ''}Rs. {liveVariance.toLocaleString()}
                </span>
                <span className="text-[11px] font-medium text-[#6b7280]">
                  {liveVariance === 0 ? 'Matched' : liveVariance > 0 ? 'Excess' : 'Short'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
            <div className="flex-1">
              <Input
                label="Closing Notes (Optional)"
                type="text"
                value={closingNotesInput}
                onChange={(e) => onClosingNotesChange(e.target.value)}
                placeholder="Optional handover note"
                className="rounded-xl bg-white"
              />
            </div>
            <Button type="submit" variant="primary" size="md" leftIcon={<Lock className="w-4 h-4" />}>
              Close Day &amp; Lock Totals
            </Button>
          </div>
        </form>
      </PageSection>

      <PageSection title="Live Cash Drawer Breakdown">
        <div className="space-y-2 text-xs">
          {cashLines.map((line) => (
            <div key={line.label} className="flex justify-between py-1.5 border-b border-[#edf2ec]">
              <span className="text-[#6b7280]">
                {line.sign ? `${line.sign} ` : ''}
                {line.label}
              </span>
              <span className={`font-mono font-semibold ${line.toneClass}`}>
                Rs. {line.amount.toLocaleString()}
              </span>
            </div>
          ))}
          <div className="flex justify-between pt-2 text-sm font-bold text-[#1b1f1c]">
            <span>Expected in Drawer</span>
            <span className="font-mono">Rs. {expectedDrawerCash.toLocaleString()}</span>
          </div>
          <div className="pt-3 mt-2 border-t border-dashed border-[#dde5dc] space-y-1.5 text-[11px] text-[#6b7280]">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#4b5563]">
              Received by Payment Method
            </div>
            <div className="flex justify-between">
              <span>Cash</span>
              <span className="font-mono font-semibold text-[#1b1f1c]">
                Rs. {(displayCashSales + displayCashCollections).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Bank Transfer</span>
              <span className="font-mono font-semibold text-[#1b1f1c]">
                Rs. {methodBreakdown.bankTransfer.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Easypaisa</span>
              <span className="font-mono font-semibold text-[#1b1f1c]">
                Rs. {methodBreakdown.easyPaisa.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>JazzCash</span>
              <span className="font-mono font-semibold text-[#1b1f1c]">
                Rs. {methodBreakdown.jazzCash.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Cheque</span>
              <span className="font-mono font-semibold text-[#1b1f1c]">
                Rs. {methodBreakdown.cheque.toLocaleString()}
              </span>
            </div>
            {externalCashSupplierPayments > 0 && (
              <div className="flex justify-between pt-1 border-t border-[#edf2ec]">
                <span>Supplier Paid (Safe / Personal)</span>
                <span className="font-mono font-semibold text-[#1b1f1c]">
                  Rs. {externalCashSupplierPayments.toLocaleString()}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-1 border-t border-[#edf2ec]">
              <span>{canViewFinancials ? `Total Billed (${billsCount} bills)` : 'Bills Today'}</span>
              <span className="font-mono font-semibold text-[#1b1f1c]">
                {canViewFinancials
                  ? `Rs. ${totalBilledVolume.toLocaleString()}`
                  : `${billsCount} bill${billsCount === 1 ? '' : 's'}`}
              </span>
            </div>
          </div>
        </div>
      </PageSection>
    </div>
  );
};
