import React, { useEffect, useState } from 'react';
import { Sale } from '../../types';
import { Button } from '../ui/Button';
import { Banknote, Printer, AlertTriangle, CheckCircle2 } from '../icons';
import {
  blockInvalidNumericKeys,
  clampDiscount,
  MAX_SAFE_PKR,
  sanitizeMoneyInput,
} from '../../lib/hardening';
import { sumPaymentBreakdown } from '../../lib/financialEngine';
import {
  buildDefaultSplitRows,
  SplitPaymentFields,
  SplitPaymentRowDraft,
  splitRowsToBreakdownParts,
} from '../shared/SplitPaymentFields';
import { useFeature } from '../../hooks/useFeature';

interface QuickTenderPanelProps {
  subtotal: number;
  discountAmount: number;
  onDiscountChange: (discount: number) => void;
  finalTotal: number;
  initialCashPaid: number;
  onCashPaidChange: (amount: number) => void;
  paymentMethod: Sale['paymentMethod'];
  onPaymentMethodChange: (method: Sale['paymentMethod']) => void;
  splitRows: SplitPaymentRowDraft[];
  onSplitRowsChange: (rows: SplitPaymentRowDraft[]) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
  isCreditExceeded: boolean;
  requiresManagerOverride: boolean;
  isSubmitting: boolean;
  onCompleteSale: () => void;
  onInstantCashSale?: () => void;
  isOnline: boolean;
  cashInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const QuickTenderPanel: React.FC<QuickTenderPanelProps> = ({
  subtotal,
  discountAmount,
  onDiscountChange,
  finalTotal,
  initialCashPaid,
  onCashPaidChange,
  paymentMethod,
  onPaymentMethodChange,
  splitRows,
  onSplitRowsChange,
  notes,
  onNotesChange,
  isCreditExceeded,
  requiresManagerOverride,
  isSubmitting,
  onCompleteSale,
  onInstantCashSale,
  cashInputRef,
}) => {
  const discountsFeat = useFeature('pos.invoice_discounts');
  const creditFeat = useFeature('dealers.credit_ledger');
  const printingFeat = useFeature('pos.invoice_printing');

  const [showNotesInput, setShowNotesInput] = useState(Boolean(notes));

  useEffect(() => {
    if (!creditFeat.enabled && paymentMethod === 'Credit') {
      onPaymentMethodChange('Cash');
    }
  }, [creditFeat.enabled, paymentMethod, onPaymentMethodChange]);

  const changeDue = initialCashPaid > finalTotal ? initialCashPaid - finalTotal : 0;
  const balanceDue = Math.max(0, finalTotal - initialCashPaid);

  const paymentMethods: Sale['paymentMethod'][] = creditFeat.enabled
    ? ['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque', 'Credit']
    : ['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque'];

  const isCreditMode = creditFeat.enabled && paymentMethod === 'Credit';
  const isSplitMode = paymentMethod === 'Split';

  const handleSplitRowsUpdate = (nextRows: SplitPaymentRowDraft[]) => {
    onSplitRowsChange(nextRows);
    const totalSplit = sumPaymentBreakdown(splitRowsToBreakdownParts(nextRows));
    onCashPaidChange(totalSplit);
  };

  const handleSelectSplitMode = () => {
    if (!isSplitMode) {
      if (initialCashPaid > 0 && initialCashPaid < finalTotal) {
        const rem = Math.max(0, finalTotal - initialCashPaid);
        const seeded = buildDefaultSplitRows(initialCashPaid, 'Bank Transfer', rem);
        onSplitRowsChange(seeded);
        onCashPaidChange(initialCashPaid + rem);
      } else {
        const existingSum = sumPaymentBreakdown(splitRowsToBreakdownParts(splitRows));
        onCashPaidChange(existingSum);
      }
    }
    onPaymentMethodChange('Split');
  };

  const handleInstantCash = () => {
    if (isCreditMode) {
      onCompleteSale();
      return;
    }
    onCashPaidChange(finalTotal);
    onPaymentMethodChange('Cash');
    if (onInstantCashSale) {
      onInstantCashSale();
    } else {
      onCompleteSale();
    }
  };

  const handleExactCash = () => {
    onCashPaidChange(finalTotal);
    if (paymentMethod === 'Credit') {
      onPaymentMethodChange('Cash');
    }
  };

  const handleAllCredit = () => {
    if (!creditFeat.enabled) return;
    onCashPaidChange(0);
    onPaymentMethodChange('Credit');
  };

  const handleAddCash = (increment: number) => {
    const current = initialCashPaid > 0 ? initialCashPaid : 0;
    onCashPaidChange(current + increment);
    if (paymentMethod === 'Credit') {
      onPaymentMethodChange('Cash');
    }
  };

  return (
    <div className="bg-white p-4 rounded-xl border border-[#dde5dc] shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-[#dde5dc]">
        <h3 className="text-sm font-bold text-[#1b1f1c] font-heading flex items-center gap-1.5">
          <Banknote className="w-4 h-4 text-primary" />
          <span>Bill Total &amp; Payment</span>
        </h3>
        <span className="text-[11px] text-[#6b7280] font-mono">F4</span>
      </div>

      {/* Financial Summary */}
      <div className="space-y-2 text-xs">
        <div className="flex justify-between text-[#6b7280]">
          <span>Subtotal</span>
          <span className="font-bold font-mono tabular-nums text-[#1b1f1c]">
            Rs. {subtotal.toLocaleString()}
          </span>
        </div>

        {/* Global Discount */}
        {discountsFeat.enabled && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#6b7280]">Discount</span>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[#6b7280]">Rs.</span>
              <input
                type="number"
                min={0}
                max={subtotal}
                value={discountAmount || ''}
                onKeyDown={blockInvalidNumericKeys}
                onChange={(e) => onDiscountChange(clampDiscount(sanitizeMoneyInput(e.target.value, subtotal), subtotal))}
                placeholder="0"
                className="w-28 h-9 text-right text-base sm:text-sm font-bold font-mono tabular-nums text-[#dc2626] bg-[#fdfdfc] border border-[#dde5dc] rounded-lg px-2.5 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>
        )}

        {/* Net Bill */}
        <div className="flex justify-between items-baseline gap-2 pt-2 border-t border-[#dde5dc]">
          <span className="text-sm font-bold text-[#1b1f1c] shrink-0">Net Bill</span>
          <span
            className="text-xl sm:text-2xl font-extrabold text-primary font-mono tabular-nums truncate min-w-0 text-right"
            title={`Rs. ${finalTotal.toLocaleString()}`}
          >
            Rs. {finalTotal.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Payment Mode */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-bold text-[#4b5563] uppercase tracking-wide">
          Payment Mode
        </label>
        <div className="grid grid-cols-3 gap-2">
          {paymentMethods.map((method) => {
            const isSelected = paymentMethod === method;
            const isCreditPill = method === 'Credit';
            return (
              <button
                key={method}
                type="button"
                onClick={() => {
                  if (isCreditPill) {
                    handleAllCredit();
                  } else {
                    onPaymentMethodChange(method);
                  }
                }}
                className={`min-h-[40px] px-2.5 py-2 text-xs font-bold rounded-lg border transition-colors cursor-pointer truncate ${
                  isSelected
                    ? isCreditPill
                      ? 'bg-[#d97706] text-white border-[#d97706]'
                      : 'bg-primary text-white border-primary'
                    : 'bg-[#f7f8f4] text-[#374151] border-[#dde5dc] hover:bg-[#e7eee6]'
                }`}
              >
                {isCreditPill ? 'Baqi / Credit' : method}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={handleSelectSplitMode}
          className={`w-full min-h-[38px] px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
            isSplitMode
              ? 'bg-[#15803d] text-white border-[#15803d] shadow-xs'
              : 'bg-[#f4fbf7] text-[#15803d] border-[#b7e4c7] hover:bg-[#ecfdf5]'
          }`}
        >
          <Banknote className="w-3.5 h-3.5 shrink-0" />
          <span>Split Payment (Cash + Online)</span>
        </button>
      </div>

      {isSplitMode ? (
        <div className="space-y-2">
          <SplitPaymentFields
            rows={splitRows}
            onChange={handleSplitRowsUpdate}
            targetTotal={finalTotal}
            allowPartialCredit={creditFeat.enabled}
            compact
          />
          {finalTotal > 0 && (balanceDue > 0 || changeDue > 0) && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-between ${
                changeDue > 0
                  ? 'text-[#15803d] bg-[#f0fdf4] border-[#bbf7d0]'
                  : 'text-[#dc2626] bg-[#fef2f2] border-[#fecaca]'
              }`}
            >
              <span>
                {changeDue > 0
                  ? 'Cash Return Change'
                  : creditFeat.enabled
                  ? 'Remaining Baqi Added'
                  : 'Remaining Due'}
              </span>
              <span className="font-mono tabular-nums">
                Rs. {(changeDue > 0 ? changeDue : balanceDue).toLocaleString()}
              </span>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Wholesale Quick Cash Presets */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[#4b5563] uppercase tracking-wide">
              Quick Cash Presets
            </label>

            <div className={`grid grid-cols-2 ${creditFeat.enabled ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-1.5`}>
              <button
                type="button"
                onClick={handleExactCash}
                className="min-h-[40px] px-2 py-2 text-xs font-bold bg-primary-light text-primary border border-primary-border rounded-lg hover:bg-primary/15 transition-colors cursor-pointer"
              >
                Exact
              </button>
              <button
                type="button"
                onClick={() => handleAddCash(5000)}
                className="min-h-[40px] px-2 py-2 text-xs font-bold font-mono tabular-nums bg-white text-[#1b1f1c] border border-[#dde5dc] rounded-lg hover:bg-[#f2f5ef] transition-colors cursor-pointer"
              >
                +5k
              </button>
              <button
                type="button"
                onClick={() => handleAddCash(10000)}
                className="min-h-[40px] px-2 py-2 text-xs font-bold font-mono tabular-nums bg-white text-[#1b1f1c] border border-[#dde5dc] rounded-lg hover:bg-[#f2f5ef] transition-colors cursor-pointer"
              >
                +10k
              </button>
              <button
                type="button"
                onClick={() => handleAddCash(50000)}
                className="min-h-[40px] px-2 py-2 text-xs font-bold font-mono tabular-nums bg-white text-[#1b1f1c] border border-[#dde5dc] rounded-lg hover:bg-[#f2f5ef] transition-colors cursor-pointer"
              >
                +50k
              </button>
              {creditFeat.enabled && (
                <button
                  type="button"
                  onClick={handleAllCredit}
                  className="min-h-[40px] px-2 py-2 text-xs font-bold bg-[#fff8e8] text-[#92400e] border border-[#fde68a] rounded-lg hover:bg-[#fef3c7] transition-colors cursor-pointer col-span-2 sm:col-span-1"
                >
                  Full Baqi
                </button>
              )}
            </div>
          </div>

          {/* Cash Received Input & Baqi / Return Display */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#4b5563] uppercase tracking-wide">
                Cash Received
              </label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6b7280]">
                  Rs.
                </span>
                <input
                  ref={cashInputRef}
                  type="number"
                  min={0}
                  max={MAX_SAFE_PKR}
                  value={initialCashPaid || ''}
                  onKeyDown={blockInvalidNumericKeys}
                  onChange={(e) => onCashPaidChange(sanitizeMoneyInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-11 pl-9 pr-3 text-base font-extrabold font-mono tabular-nums text-[#1b1f1c] bg-white border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] font-bold text-[#4b5563] uppercase tracking-wide">
                {changeDue > 0 ? 'Return Change' : creditFeat.enabled ? 'Baqi Added' : 'Remaining Due'}
              </label>
              <div
                title={
                  changeDue > 0
                    ? `Rs. ${changeDue.toLocaleString()}`
                    : `Rs. ${balanceDue.toLocaleString()}`
                }
                className={`mt-1 h-11 px-2.5 flex items-center justify-center text-xs sm:text-sm font-extrabold rounded-lg border font-mono tabular-nums truncate ${
                  changeDue > 0
                    ? 'text-[#15803d] bg-[#f0fdf4] border-[#bbf7d0]'
                    : balanceDue > 0
                    ? 'text-[#dc2626] bg-[#fef2f2] border-[#fecaca]'
                    : 'text-[#4b5563] bg-[#f7f8f4] border-[#dde5dc]'
                }`}
              >
                {changeDue > 0
                  ? `Rs. ${changeDue.toLocaleString()}`
                  : `Rs. ${balanceDue.toLocaleString()}`}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Optional Cargo / Note */}
      <div>
        {!showNotesInput && !notes ? (
          <button
            type="button"
            onClick={() => setShowNotesInput(true)}
            className="text-xs text-[#6b7280] hover:text-primary transition-colors cursor-pointer font-semibold py-1"
          >
            + Add Bilti / Cargo Note
          </button>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-[#6b7280]">
                Bilti / Cargo Note
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowNotesInput(false);
                  onNotesChange('');
                }}
                className="text-[11px] text-[#9ca3af] hover:text-[#dc2626] cursor-pointer"
              >
                Clear
              </button>
            </div>
            <input
              type="text"
              dir="auto"
              maxLength={200}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="e.g., Leopard Bilti #49102 / اردو نوٹ"
              className="w-full h-10 text-base sm:text-xs px-3 bg-[#fdfdfc] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        )}
      </div>

      {/* Credit Warning */}
      {creditFeat.enabled && isCreditExceeded && (
        <div className="p-3 bg-[#fff8e8] border border-[#fde68a] rounded-lg flex items-start gap-2 text-xs text-[#92400e]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#d97706]" />
          <div>
            <span className="font-bold">Credit Limit Crossed:</span>
            <span className="ml-1">
              {requiresManagerOverride
                ? 'Manager approval is needed to save this bill.'
                : 'Dealer Baqi will go above limit (Manager override active).'}
            </span>
          </div>
        </div>
      )}

      {/* Large Touch-Friendly Checkout Buttons */}
      <div className="space-y-2 pt-1">
        {isCreditMode && finalTotal > 0 && (
          <div className="px-3 py-1.5 rounded-lg bg-[#fffbeb] border border-[#fde68a] text-[11px] font-bold text-[#92400e] flex items-center justify-between gap-2">
            <span>{balanceDue >= finalTotal ? 'Full Baqi / Credit Sale' : 'Credit + Advance Sale'}</span>
            <span className="font-mono tabular-nums">Baqi: Rs. {balanceDue.toLocaleString()}</span>
          </div>
        )}

        {isCreditMode ? (
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={onCompleteSale}
            isLoading={isSubmitting}
            disabled={finalTotal <= 0 && subtotal <= 0}
            leftIcon={
              printingFeat.enabled ? (
                <Printer className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )
            }
            className="w-full min-h-[48px] text-sm font-extrabold bg-[#d97706] hover:bg-[#b45309] text-white cursor-pointer"
          >
            {balanceDue >= finalTotal
              ? printingFeat.enabled
                ? 'Save Full Baqi & Print (Ctrl+Enter)'
                : 'Save Full Baqi Bill (Ctrl+Enter)'
              : balanceDue > 0
              ? 'Save Bill with Baqi (Ctrl+Enter)'
              : printingFeat.enabled
              ? 'Save Bill & Print (Ctrl+Enter)'
              : 'Save Bill (Ctrl+Enter)'}
          </Button>
        ) : (creditFeat.enabled && initialCashPaid > 0 && balanceDue > 0) ||
          (paymentMethod !== 'Cash' && initialCashPaid > 0) ? (
          <>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={onCompleteSale}
              isLoading={isSubmitting}
              disabled={finalTotal <= 0 && subtotal <= 0}
              leftIcon={
                printingFeat.enabled ? (
                  <Printer className="w-5 h-5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )
              }
              className="w-full min-h-[48px] text-sm font-extrabold bg-primary hover:bg-primary-hover text-white cursor-pointer"
            >
              {creditFeat.enabled && balanceDue > 0
                ? 'Save Bill with Baqi (Ctrl+Enter)'
                : printingFeat.enabled
                ? 'Save Bill & Print (Ctrl+Enter)'
                : 'Save Bill (Ctrl+Enter)'}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleInstantCash}
              isLoading={isSubmitting}
              disabled={finalTotal <= 0 && subtotal <= 0}
              leftIcon={<Banknote className="w-4 h-4 text-primary" />}
              className="w-full min-h-[44px] text-xs font-bold text-[#1b1f1c] border-[#dde5dc] hover:bg-[#f2f5ef] cursor-pointer"
            >
              {printingFeat.enabled ? 'Pay Full Cash & Print (F10)' : 'Pay Full Cash Sale (F10)'}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleInstantCash}
              isLoading={isSubmitting}
              disabled={finalTotal <= 0 && subtotal <= 0}
              leftIcon={<Banknote className="w-5 h-5" />}
              className="w-full min-h-[48px] text-sm font-extrabold bg-primary hover:bg-primary-hover text-white cursor-pointer"
            >
              {printingFeat.enabled ? 'Cash & Print (F10)' : 'Complete Cash Sale (F10)'}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={onCompleteSale}
              isLoading={isSubmitting}
              disabled={finalTotal <= 0 && subtotal <= 0}
              leftIcon={
                printingFeat.enabled ? (
                  <Printer className="w-4 h-4 text-primary" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                )
              }
              className="w-full min-h-[44px] text-xs font-bold text-[#1b1f1c] border-[#dde5dc] hover:bg-[#f2f5ef] cursor-pointer"
            >
              {creditFeat.enabled && balanceDue > 0
                ? 'Save Bill with Baqi (Ctrl+Enter)'
                : printingFeat.enabled
                ? 'Save Bill & Print (Ctrl+Enter)'
                : 'Save Bill (Ctrl+Enter)'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};
