import React, { useState, useEffect } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';
import { ClosedShiftPostingMode, Dealer, DealerLoan } from '../../types';
import { ArrowRight, AlertTriangle, Banknote } from '../icons';
import { useSubmitLock } from '../../hooks/useHardening';
import { blockInvalidNumericKeys, MAX_SAFE_PKR, sanitizeMoneyInput } from '../../lib/hardening';
import { formatLocalDate } from '../../lib/dateUtils';
import {
  ClosedShiftGuardBanner,
  canUserReopenClosedShift,
} from '../shared/ClosedShiftGuardBanner';

export interface GiveDealerLoanDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dealer?: Dealer | null;
}

const QUICK_LOAN_AMOUNTS = [50000, 100000, 200000, 500000];

export const GiveDealerLoanDrawer: React.FC<GiveDealerLoanDrawerProps> = ({
  isOpen,
  onClose,
  dealer,
}) => {
  const {
    dealers,
    currentUser,
    getDealerBalance,
    getDealerTotalLoans,
    getClosedRegisterForDate,
    giveDealerLoan,
  } = useApp();

  const eligibleDealers = dealers.filter((d) => d.id !== 'dlr-cash');

  const [selectedDealerId, setSelectedDealerId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<DealerLoan['paymentMethod']>('Cash');
  const [closedShiftMode, setClosedShiftMode] = useState<ClosedShiftPostingMode | null>(null);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { isLocked: isLoading, runLocked } = useSubmitLock(550);

  useEffect(() => {
    if (isOpen) {
      if (dealer && dealer.id !== 'dlr-cash') {
        setSelectedDealerId(dealer.id);
      } else if (eligibleDealers.length > 0 && !selectedDealerId) {
        setSelectedDealerId(eligibleDealers[0].id);
      }
      setAmount('');
      setPaymentMethod('Cash');
      setClosedShiftMode(null);
      setReferenceNumber('');
      setDueDate('');
      setNotes('');
      setErrors({});
    }
  }, [isOpen, dealer]);

  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));

  const activeDealer = eligibleDealers.find((d) => d.id === selectedDealerId);
  const currentBalance = activeDealer ? getDealerBalance(activeDealer.id) : 0;
  const activeLoansTotal = activeDealer ? getDealerTotalLoans(activeDealer.id) : 0;
  const loanAmountNum = sanitizeMoneyInput(amount);
  const projectedBalance = currentBalance + loanAmountNum;
  const exceedsCreditLimit =
    !!activeDealer && activeDealer.creditLimit > 0 && projectedBalance > activeDealer.creditLimit;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLocked(() => {
      if (!activeDealer) {
        setErrors({ dealer: 'Please select a registered wholesale dealer.' });
        return;
      }
      if (loanAmountNum <= 0) {
        setErrors({ amount: 'Loan disbursement amount must be greater than Rs. 0.' });
        return;
      }
      if (paymentMethod === 'Cash' && closedTodayRegister && !closedShiftMode) {
        setErrors({
          submit:
            'Today’s register is closed. Choose Post to Next Day or Reopen Today below before disbursing counter cash.',
        });
        return;
      }

      const res = giveDealerLoan({
        dealerId: activeDealer.id,
        amount: loanAmountNum,
        paymentMethod,
        referenceNumber:
          referenceNumber.trim() ||
          `CASH-LN-${Date.now().toString().slice(-4)}`,
        dueDate: dueDate || undefined,
        notes: notes.trim() || `Cash loan / advance given to ${activeDealer.businessName}`,
        closedShiftMode:
          paymentMethod === 'Cash' && closedTodayRegister
            ? closedShiftMode || undefined
            : undefined,
      });

      if (res.success) {
        onClose();
      } else {
        setErrors({ submit: res.error || 'Failed to disburse cash loan.' });
      }
    });
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Give Cash Loan / Advance"
      subtitle="Disburse cash or bank advance — debited directly into dealer's combined ledger balance"
      size="lg"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div className="text-xs space-y-0.5 bg-[#f7f8f4] sm:bg-transparent p-2 sm:p-0 rounded-lg border border-[#dde5dc] sm:border-0">
            <div className="text-[#6b7280] flex items-center justify-between sm:justify-start gap-1.5">
              <span>Current Balance:</span>
              <strong className="font-mono tabular-nums text-[#1b1f1c]">
                Rs. {currentBalance.toLocaleString()}
              </strong>
            </div>
            <div className="flex items-center justify-between sm:justify-start gap-1.5 font-bold text-xs sm:text-sm font-mono tabular-nums">
              <span className="text-[#b45309] whitespace-nowrap">
                +Rs. {loanAmountNum.toLocaleString()}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
              <span className="text-[#dc2626] whitespace-nowrap">
                New: Rs. {projectedBalance.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <Button variant="outline" onClick={onClose} disabled={isLoading} className="flex-1 sm:flex-none">
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSubmit}
              isLoading={isLoading}
              leftIcon={<Banknote className="w-4 h-4" />}
              className="flex-1 sm:flex-none"
            >
              Confirm Loan Disbursement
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
        <div className="space-y-1.5">
          <Select
            label="Wholesale Dealer"
            requiredIndicator
            searchable
            searchPlaceholder="Search dealer, owner, city..."
            value={selectedDealerId}
            onChange={(e) => setSelectedDealerId(e.target.value)}
            disabled={!!dealer}
            options={eligibleDealers.map((d) => {
              const bal = getDealerBalance(d.id);
              const isOverLimit = d.creditLimit > 0 && bal > d.creditLimit;
              return {
                value: d.id,
                label: d.businessName,
                description: d.phone || undefined,
                keywords: `${d.businessName} ${d.contactPerson} ${d.city} ${d.phone}`,
                trailing: (
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${
                      isOverLimit ? 'text-[#dc2626]' : bal > 0 ? 'text-[#d97706]' : 'text-[#16a34a]'
                    }`}
                  >
                    Rs. {bal.toLocaleString()}
                  </span>
                ),
              };
            })}
          />
          {activeDealer && (
            <p className="text-[11px] text-[#6b7280] font-mono tabular-nums">
              Existing Balance: Rs. {currentBalance.toLocaleString()} · Active Cash Loans: Rs. {activeLoansTotal.toLocaleString()} · Credit Limit: Rs. {activeDealer.creditLimit.toLocaleString()}
            </p>
          )}
        </div>

        {/* Amount & Quick Presets */}
        <div className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Loan Amount Given (PKR)"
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
              placeholder="e.g. 200000"
              error={errors.amount}
            />
            <Select
              label="Disbursement Method"
              searchable={false}
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as DealerLoan['paymentMethod'])}
            >
              <option value="Cash">Cash from Counter</option>
              <option value="Bank Transfer">Bank Transfer (Meezan / HBL / MCB)</option>
              <option value="JazzCash">JazzCash Wallet</option>
              <option value="Easypaisa">Easypaisa Wallet</option>
              <option value="Cheque">Bank Cheque</option>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#6b7280] mr-1">Quick fill:</span>
            {QUICK_LOAN_AMOUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setAmount(String(preset));
                  if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                }}
                className="px-2.5 py-1 text-[11px] font-mono font-semibold tabular-nums text-[#1b1f1c] bg-[#f7f8f4] hover:bg-[#e5ede6] border border-[#dde5dc] rounded-md transition-colors cursor-pointer"
              >
                Rs. {(preset / 1000).toLocaleString()}k
              </button>
            ))}
          </div>
        </div>

        {exceedsCreditLimit && (
          <div className="p-3 bg-[#fff8e8] border border-[#fde68a] rounded-xl flex items-start gap-2.5 text-xs text-[#92400e]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#d97706]" />
            <div>
              <div className="font-bold">Credit Limit Advisory</div>
              <p className="mt-0.5">
                Projected balance (<span className="font-mono font-semibold">Rs. {projectedBalance.toLocaleString()}</span>) exceeds{' '}
                {activeDealer?.businessName}&apos;s configured credit limit of{' '}
                <span className="font-mono font-semibold">Rs. {activeDealer?.creditLimit.toLocaleString()}</span>. You can still proceed as Manager/Owner.
              </p>
            </div>
          </div>
        )}

        {paymentMethod === 'Cash' && closedTodayRegister && (
          <ClosedShiftGuardBanner
            closedRegister={closedTodayRegister}
            selectedMode={closedShiftMode}
            onSelectMode={setClosedShiftMode}
            canReopen={canUserReopenClosedShift(currentUser)}
            entryLabel="cash loan"
          />
        )}

        {/* Reference & Optional Due Date */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Slip / Bank Reference #"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            placeholder="e.g. CASH-VOUCHER-19 or MEEZAN-8412"
            helperText="Auto-generated if left blank"
          />
          <Input
            label="Expected Repayment Date (Optional)"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>

        {/* Notes */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5563]">
            Purpose / Notes
          </label>
          <textarea
            rows={3}
            dir="auto"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Short-term cash loan handed over at Saddar counter."
            className="w-full p-2.5 text-base sm:text-sm border border-[#dde5dc] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          />
        </div>

        <div className="p-3.5 bg-[#f7f8f4] border border-[#dde5dc] rounded-xl text-xs text-[#4b5563] leading-relaxed">
          <strong className="text-[#1b1f1c]">How repayment works:</strong> This cash loan is posted as a{' '}
          <span className="font-semibold text-[#b45309]">Loan</span> debit entry in {activeDealer?.businessName || 'the dealer'}&apos;s combined Statement Ledger. Whenever you collect money using{' '}
          <strong className="text-[#1b1f1c]">Record Payment</strong>, the collected amount automatically subtracts from their combined balance.
        </div>
      </form>
    </Drawer>
  );
};
