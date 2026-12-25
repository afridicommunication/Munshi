import React, { useState, useEffect, useRef } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';
import { ClosedShiftPostingMode, Dealer, Payment } from '../../types';
import { Receipt, ArrowRight } from '../icons';
import { useSubmitLock } from '../../hooks/useHardening';
import { blockInvalidNumericKeys, MAX_SAFE_PKR, sanitizeMoneyInput } from '../../lib/hardening';
import {
  getCashPortionFromPayment,
  sumPaymentBreakdown,
} from '../../lib/financialEngine';
import { formatLocalDate } from '../../lib/dateUtils';
import {
  ClosedShiftGuardBanner,
  canUserReopenClosedShift,
} from '../shared/ClosedShiftGuardBanner';
import {
  buildDefaultSplitRows,
  SplitPaymentFields,
  SplitPaymentRowDraft,
  splitRowsToBreakdownParts,
} from '../shared/SplitPaymentFields';

export interface RecordPaymentDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dealer?: Dealer | null;
  saleId?: string | null;
}

export const RecordPaymentDrawer: React.FC<RecordPaymentDrawerProps> = ({
  isOpen,
  onClose,
  dealer,
  saleId,
}) => {
  const {
    dealers,
    sales,
    currentUser,
    getDealerBalance,
    getClosedRegisterForDate,
    recordPayment,
  } = useApp();

  const [selectedDealerId, setSelectedDealerId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Payment['paymentMethod']>('Cash');
  const [splitRows, setSplitRows] = useState<SplitPaymentRowDraft[]>(() => buildDefaultSplitRows());
  const prevSplitSumRef = useRef(0);
  const [closedShiftMode, setClosedShiftMode] = useState<ClosedShiftPostingMode | null>(null);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [allocations, setAllocations] = useState<{ saleId: string; invoiceNumber: string; amount: number }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { isLocked: isLoading, runLocked } = useSubmitLock(550);

  useEffect(() => {
    if (isOpen) {
      setSelectedDealerId(dealer?.id || '');
      setAmount('');
      setPaymentMethod('Cash');
      setSplitRows(buildDefaultSplitRows());
      prevSplitSumRef.current = 0;
      setClosedShiftMode(null);
      setReferenceNumber('');
      setNotes('');
      setErrors({});
    }
  }, [dealer?.id, isOpen]);

  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));

  const activeDealer = dealers.find((d) => d.id === selectedDealerId);
  const currentBalance = activeDealer ? getDealerBalance(activeDealer.id) : 0;
  const paymentAmountNum = sanitizeMoneyInput(amount);
  const splitParts = splitRowsToBreakdownParts(splitRows);
  const splitSum = sumPaymentBreakdown(splitParts);
  const cashPortion = getCashPortionFromPayment(
    paymentMethod,
    paymentAmountNum,
    paymentMethod === 'Split' ? splitParts : undefined
  );
  const affectsDrawerCash = cashPortion > 0;
  const projectedBalance = Math.max(0, currentBalance - paymentAmountNum);

  const handleSplitRowsChange = (nextRows: SplitPaymentRowDraft[]) => {
    setSplitRows(nextRows);
    const nextSum = sumPaymentBreakdown(splitRowsToBreakdownParts(nextRows));
    const currentNum = sanitizeMoneyInput(amount);
    if (currentNum <= 0 || currentNum === prevSplitSumRef.current) {
      setAmount(nextSum > 0 ? String(nextSum) : '');
    }
    prevSplitSumRef.current = nextSum;
    if (errors.amount || errors.submit) {
      setErrors((prev) => ({ ...prev, amount: '', submit: '' }));
    }
  };

  // Open / outstanding invoices for this dealer (sorted oldest first for FIFO)
  const openInvoices = React.useMemo(() => {
    if (!selectedDealerId) return [];
    return sales
      .filter((s) => s.dealerId === selectedDealerId && !s.isReversed && s.outstandingAmount > 0)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [selectedDealerId, sales]);

  // FIFO auto allocation helper (BRD §27)
  useEffect(() => {
    if (!openInvoices || openInvoices.length === 0) {
      setAllocations([]);
      return;
    }

    let remaining = paymentAmountNum;
    const newAlloc = openInvoices.map((inv) => {
      const allocate = Math.min(remaining, inv.outstandingAmount);
      remaining = Math.max(0, remaining - allocate);
      return {
        saleId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        amount: allocate,
      };
    });

    setAllocations(newAlloc);
  }, [paymentAmountNum, openInvoices]);

  const handleAllocationChange = (sId: string, valStr: string) => {
    const val = sanitizeMoneyInput(valStr);
    setAllocations((prev) =>
      prev.map((a) => (a.saleId === sId ? { ...a, amount: val } : a))
    );
  };

  const totalAllocated = allocations.reduce((sum, a) => sum + (a.amount || 0), 0);
  const remainingToAllocate = paymentAmountNum - totalAllocated;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLocked(() => {
      if (!activeDealer) {
        setErrors({ dealer: 'Please select a customer/dealer.' });
        return;
      }
      if (paymentAmountNum <= 0) {
        setErrors({ amount: 'Payment amount must be greater than 0.' });
        return;
      }
      if (paymentMethod === 'Split') {
        if (splitParts.length === 0) {
          setErrors({ submit: 'Please enter Cash and/or Online amounts in Split Payment breakdown.' });
          return;
        }
        if (splitSum !== paymentAmountNum) {
          setErrors({
            submit: `Split breakdown total (Rs. ${splitSum.toLocaleString()}) must equal Payment Amount (Rs. ${paymentAmountNum.toLocaleString()}).`,
          });
          return;
        }
      }
      if (affectsDrawerCash && closedTodayRegister && !closedShiftMode) {
        setErrors({
          submit:
            'Today’s register is closed. Please choose Next Business Day or Reopen Today below before collecting counter cash.',
        });
        return;
      }

      const validAllocations = allocations.filter((a) => a.amount > 0);

      const res = recordPayment({
        dealerId: activeDealer.id,
        amount: paymentAmountNum,
        paymentMethod,
        paymentBreakdown: paymentMethod === 'Split' ? splitParts : undefined,
        referenceNumber:
          paymentMethod === 'Split'
            ? referenceNumber.trim()
            : referenceNumber.trim() ||
              `${paymentMethod.substring(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`,
        notes: notes.trim(),
        allocations: validAllocations,
        closedShiftMode:
          affectsDrawerCash && closedTodayRegister
            ? closedShiftMode || undefined
            : undefined,
      });

      if (res.success) {
        onClose();
      } else {
        setErrors({ submit: res.error || 'Failed to record payment' });
      }
    });
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Record Customer Payment"
      subtitle="Accept cash or digital settlement and apply against open dealer invoices"
      size="lg"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          {/* Previous → New Balance Preview (BRD §26) */}
          <div className="text-xs space-y-0.5 bg-[#f7f8f4] sm:bg-transparent p-2 sm:p-0 rounded-lg border border-[#dde5dc] sm:border-0">
            <div className="text-[#6b7280] flex items-center justify-between sm:justify-start gap-1.5">
              <span>Prev Balance:</span>
              <strong className="text-[#1b1f1c]">Rs. {currentBalance.toLocaleString()}</strong>
            </div>
            <div className="flex items-center justify-between sm:justify-start gap-1.5 font-bold text-xs sm:text-sm">
              <span className="text-[#16a34a] whitespace-nowrap">-Rs. {paymentAmountNum.toLocaleString()}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
              <span className={`whitespace-nowrap ${projectedBalance > 0 ? 'text-[#dc2626]' : 'text-[#16a34a]'}`}>
                New: Rs. {projectedBalance.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <Button variant="outline" onClick={onClose} disabled={isLoading} className="flex-1 sm:flex-none">
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSubmit} isLoading={isLoading} className="flex-1 sm:flex-none">
              Confirm Payment
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {errors.submit && (
          <div className="p-3 bg-[#fef2f2] border border-[#fecaca] rounded-lg text-xs font-semibold text-[#dc2626]">
            {errors.submit}
          </div>
        )}

        {/* Dealer Selector */}
        <Select
          label="Wholesale Dealer / Customer"
          requiredIndicator
          searchable
          searchPlaceholder="Search dealer, owner, city..."
          value={selectedDealerId}
          onChange={(e) => setSelectedDealerId(e.target.value)}
          disabled={!!dealer}
          options={dealers.map((d) => {
            const bal = getDealerBalance(d.id);
            const isOverLimit = d.creditLimit > 0 && bal > d.creditLimit;
            return {
              value: d.id,
              label: d.businessName,
              description: d.phone || undefined,
              keywords: `${d.businessName} ${d.contactPerson} ${d.city} ${d.phone}`,
              trailing: (
                <span
                  className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${isOverLimit ? 'text-[#dc2626]' : bal > 0 ? 'text-[#d97706]' : 'text-[#16a34a]'
                    }`}
                >
                  Rs. {bal.toLocaleString()}
                </span>
              ),
            };
          })}
        />

        {/* Amount & Method */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Payment Amount Received (PKR)"
            requiredIndicator
            type="number"
            min={1}
            max={MAX_SAFE_PKR}
            onKeyDown={blockInvalidNumericKeys}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
            }}
            placeholder="e.g. 25000"
            error={errors.amount}
          />
          <Select
            label="Payment Method"
            searchable={false}
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as any)}
          >
            <option value="Cash">Cash at Store Counter</option>
            <option value="Bank Transfer">Bank Transfer (Meezan / HBL / MCB)</option>
            <option value="JazzCash">JazzCash Wallet</option>
            <option value="Easypaisa">Easypaisa Wallet</option>
            <option value="Cheque">Bank Cheque</option>
            <option value="Split">Split Payment (Cash + Online)</option>
            <option value="Other">Other Electronic Method</option>
          </Select>
        </div>

        {paymentMethod === 'Split' ? (
          <SplitPaymentFields
            rows={splitRows}
            onChange={handleSplitRowsChange}
            targetTotal={paymentAmountNum}
            allowPartialCredit={false}
          />
        ) : (
          <div>
            <Input
              label="Reference / Transaction ID"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. MEEZAN-98124, JC-88123"
              helperText="Receipt or bank reference number"
            />
          </div>
        )}

        {affectsDrawerCash && closedTodayRegister && (
          <ClosedShiftGuardBanner
            closedRegister={closedTodayRegister}
            selectedMode={closedShiftMode}
            onSelectMode={setClosedShiftMode}
            canReopen={canUserReopenClosedShift(currentUser)}
            entryLabel="cash receipt"
          />
        )}

        {/* Invoice Allocation Section (BRD §27) */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h4 className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-primary shrink-0" />
              <span>Invoice Allocation (Oldest First)</span>
            </h4>
            <span className={`text-xs font-semibold ${remainingToAllocate === 0 ? 'text-[#16a34a]' : 'text-[#d97706]'}`}>
              {remainingToAllocate === 0
                ? 'Fully allocated'
                : remainingToAllocate > 0
                  ? `Rs. ${remainingToAllocate.toLocaleString()} unallocated`
                  : `Over-allocated by Rs. ${Math.abs(remainingToAllocate).toLocaleString()}`}
            </span>
          </div>

          {openInvoices.length === 0 ? (
            <div className="p-4 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl text-center text-xs text-[#6b7280]">
              This dealer has no open/unpaid credit invoices. Payment will be credited directly to their general account balance.
            </div>
          ) : (
            <div className="border border-[#dde5dc] rounded-xl overflow-hidden bg-white divide-y divide-[#dde5dc]/60">
              <div className="p-2.5 bg-[#f2f5ef] text-[10px] font-bold text-[#4b5563] uppercase tracking-wider grid grid-cols-12 gap-2">
                <span className="col-span-3">Invoice #</span>
                <span className="col-span-3">Total / Outstanding</span>
                <span className="col-span-6 text-right">Apply Amount (PKR)</span>
              </div>

              {openInvoices.map((inv) => {
                const currentAlloc = allocations.find((a) => a.saleId === inv.id)?.amount || 0;
                return (
                  <div key={inv.id} className="p-3 grid grid-cols-12 gap-2 items-center text-xs">
                    <div className="col-span-3">
                      <div className="font-bold text-[#1b1f1c]">{inv.invoiceNumber}</div>
                    </div>
                    <div className="col-span-3">
                      <div className="text-[#6b7280]">Rs. {inv.total.toLocaleString()}</div>
                      <div className="font-bold text-[#dc2626]">Due: Rs. {inv.outstandingAmount.toLocaleString()}</div>
                    </div>
                    <div className="col-span-6 text-right flex items-center justify-end gap-2">
                      <input
                        type="number"
                        max={inv.outstandingAmount}
                        min={0}
                        value={currentAlloc}
                        onChange={(e) => handleAllocationChange(inv.id, e.target.value)}
                        className="w-32 h-8 px-2 text-xs font-bold text-right border border-[#dde5dc] rounded bg-[#f7f8f4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Notes */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5563]">
            Payment Notes / Remarks
          </label>
          <textarea
            rows={2}
            dir="auto"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Partial cash settlement received at counter."
            className="w-full p-2.5 text-base sm:text-sm border border-[#dde5dc] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          />
        </div>
      </form>
    </Drawer>
  );
};
