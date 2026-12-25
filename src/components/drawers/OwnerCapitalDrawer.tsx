import React, { useEffect, useState } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { ArrowDown, ArrowUp, AlertTriangle } from '../icons';
import { useApp } from '../../context/AppContext';
import { OwnerCapitalEntry, OwnerCapitalEntryType } from '../../types';
import { formatLocalDate } from '../../lib/dateUtils';
import { useSubmitLock } from '../../hooks/useHardening';
import { blockInvalidNumericKeys, MAX_SAFE_PKR, sanitizeMoneyInput } from '../../lib/hardening';

export interface OwnerCapitalDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: OwnerCapitalEntryType;
  defaultDate?: string;
  showProfitMetrics?: boolean;
  netProfitEarned?: number;
  netWithdrawn?: number;
  availableRetainedProfit?: number;
}

const PAYMENT_MODES: OwnerCapitalEntry['paymentMethod'][] = [
  'Cash',
  'Bank Transfer',
  'Easypaisa',
  'JazzCash',
  'Cheque',
];

const QUICK_OWNER_AMOUNTS = [10000, 25000, 50000, 100000];

export const OwnerCapitalDrawer: React.FC<OwnerCapitalDrawerProps> = ({
  isOpen,
  onClose,
  initialMode = 'withdrawal',
  defaultDate,
  showProfitMetrics = true,
  netProfitEarned = 0,
  netWithdrawn = 0,
  availableRetainedProfit = 0,
}) => {
  const { addOwnerCapitalEntry, dailyRegisters } = useApp();
  const [entryType, setEntryType] = useState<OwnerCapitalEntryType>(initialMode);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<OwnerCapitalEntry['paymentMethod']>('Cash');
  const [entryDate, setEntryDate] = useState(defaultDate || formatLocalDate(new Date()));
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useSubmitLock(550);

  useEffect(() => {
    if (isOpen) {
      setEntryType(initialMode);
      setAmount('');
      setPaymentMethod('Cash');
      setEntryDate(defaultDate || formatLocalDate(new Date()));
      setNotes('');
      setErrors({});
    }
  }, [isOpen, initialMode, defaultDate]);

  const parsedAmount = sanitizeMoneyInput(amount);
  const exceedsRetainedProfit =
    showProfitMetrics &&
    entryType === 'withdrawal' &&
    parsedAmount > 0 &&
    parsedAmount > Math.max(0, availableRetainedProfit);
  const isSelectedDateClosed = dailyRegisters.some(
    (r) => r.businessDate === entryDate && r.status === 'closed'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLocked(() => {
      const nextErrors: Record<string, string> = {};
      if (parsedAmount <= 0) {
        nextErrors.amount = 'Amount must be greater than Rs. 0.';
      }
      if (!entryDate || !/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
        nextErrors.entryDate = 'Please select a valid date.';
      }
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }

      const res = addOwnerCapitalEntry({
        entryType,
        amount: parsedAmount,
        paymentMethod,
        entryDate,
        notes:
          notes.trim() ||
          (entryType === 'withdrawal'
            ? 'Profit withdrawn for owner personal use'
            : 'Cash returned / added back into shop'),
      });

      if (res.success) {
        onClose();
      } else {
        setErrors({ submit: res.error || 'Unable to record owner entry.' });
      }
    });
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={
        entryType === 'withdrawal'
          ? 'Owner Profit Withdrawal'
          : 'Return / Add Cash'
      }
      size="lg"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div className="text-xs text-[#4b5563]">
            {parsedAmount > 0 ? (
              <span>
                {entryType === 'withdrawal' ? 'Withdrawing ' : 'Adding '}
                <strong
                  className={`font-mono ${
                    entryType === 'withdrawal' ? 'text-[#d97706]' : 'text-[#15803d]'
                  }`}
                >
                  Rs. {parsedAmount.toLocaleString()}
                </strong>{' '}
                ({paymentMethod})
              </span>
            ) : (
              <span>Select mode and enter amount</span>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <Button variant="outline" onClick={onClose} disabled={isLocked} className="flex-1 sm:flex-none">
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSubmit}
              isLoading={isLocked}
              leftIcon={
                entryType === 'withdrawal' ? (
                  <ArrowUp className="w-4 h-4" />
                ) : (
                  <ArrowDown className="w-4 h-4" />
                )
              }
              className="flex-1 sm:flex-none"
            >
              {entryType === 'withdrawal' ? 'Confirm Withdrawal' : 'Confirm Cash Deposit'}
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

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#f2f5ef] border border-[#dde5dc]">
          <button
            type="button"
            onClick={() => setEntryType('withdrawal')}
            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              entryType === 'withdrawal'
                ? 'bg-primary text-white shadow-2xs'
                : 'text-[#4b5563] hover:text-[#1b1f1c]'
            }`}
          >
            <ArrowUp className="w-3.5 h-3.5" />
            Withdraw Profit
          </button>
          <button
            type="button"
            onClick={() => setEntryType('deposit')}
            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              entryType === 'deposit'
                ? 'bg-primary text-white shadow-2xs'
                : 'text-[#4b5563] hover:text-[#1b1f1c]'
            }`}
          >
            <ArrowDown className="w-3.5 h-3.5" />
            Return / Add Cash
          </button>
        </div>

        {/* Live Retained Profit & Owner Drawings Context */}
        {showProfitMetrics && (
          <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[#dde5dc] bg-[#f8faf7] p-3 text-xs">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">
                Earned Profit
              </p>
              <p className="font-mono font-bold text-[#1b1f1c] mt-0.5 tabular-nums">
                Rs. {netProfitEarned.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">
                Net Withdrawn
              </p>
              <p className="font-mono font-bold text-[#d97706] mt-0.5 tabular-nums">
                Rs. {netWithdrawn.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280]">
                Available Left
              </p>
              <p
                className={`font-mono font-bold mt-0.5 tabular-nums ${
                  availableRetainedProfit < 0 ? 'text-[#dc2626]' : 'text-[#15803d]'
                }`}
              >
                Rs. {availableRetainedProfit.toLocaleString()}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label={entryType === 'withdrawal' ? 'Withdrawal Amount (PKR)' : 'Returned / Deposit Amount (PKR)'}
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
              placeholder="e.g. 50000"
              error={errors.amount}
            />

            <Select
              label={entryType === 'withdrawal' ? 'Withdrawn From' : 'Deposited Into'}
              searchable={false}
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as OwnerCapitalEntry['paymentMethod'])
              }
            >
              {PAYMENT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode === 'Cash' ? 'Cash (Counter Drawer)' : mode}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#6b7280] mr-1">Quick fill:</span>
            {QUICK_OWNER_AMOUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setAmount(String(preset));
                  if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                }}
                className="px-2.5 py-1 rounded-md border border-[#dde5dc] bg-[#f8faf7] text-[11px] font-mono font-semibold text-[#1b1f1c] hover:border-primary hover:bg-primary/5 transition-colors cursor-pointer"
              >
                Rs. {preset.toLocaleString()}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#4b5563]">
              Entry Date <span className="text-[#dc2626]">*</span>
            </label>
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => {
                setEntryDate(e.target.value);
                if (errors.entryDate) setErrors((prev) => ({ ...prev, entryDate: '' }));
              }}
              className="w-full h-[38px] px-3 rounded-lg border border-[#d1d9cf] bg-white text-sm font-mono text-[#1b1f1c] focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            {errors.entryDate && <p className="text-xs text-[#dc2626]">{errors.entryDate}</p>}
          </div>

          <Input
            label="Notes (Optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              entryType === 'withdrawal'
                ? 'e.g. Home/personal use from earned profit'
                : 'e.g. Returned unused personal cash back to drawer'
            }
          />
        </div>

        {exceedsRetainedProfit && (
          <div className="flex items-start gap-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs text-[#991b1b]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#dc2626]" />
            <span>
              Notice: This withdrawal (Rs. {parsedAmount.toLocaleString()}) exceeds your current Remaining Retained Profit (Rs. {Math.max(0, availableRetainedProfit).toLocaleString()}). It will still be saved as an advance owner drawing.
            </span>
          </div>
        )}

        {paymentMethod === 'Cash' && isSelectedDateClosed && (
          <div className="flex items-start gap-2 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-xs text-[#92400e]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#d97706]" />
            <span>
              Daily Closing for <strong>{entryDate}</strong> is already closed. Reopen that day in Daily Closing after saving if you want Expected Drawer Cash updated.
            </span>
          </div>
        )}
      </form>
    </Drawer>
  );
};
