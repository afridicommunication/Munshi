import React, { useEffect, useState } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { Receipt, AlertTriangle } from '../icons';
import { useApp } from '../../context/AppContext';
import { Expense, ExpenseCategory } from '../../types';
import { formatLocalDate } from '../../lib/dateUtils';
import { useSubmitLock } from '../../hooks/useHardening';
import { blockInvalidNumericKeys, MAX_SAFE_PKR, sanitizeMoneyInput } from '../../lib/hardening';

export interface AddExpenseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDate?: string;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Utility Bills',
  'Wi-Fi & Internet',
  'Food & Tea',
  'Shop Rent',
  'Salaries & Wages',
  'Courier & Rider',
  'Repair & Maintenance',
  'Other',
];

const PAYMENT_MODES: Expense['paymentMethod'][] = [
  'Cash',
  'Bank Transfer',
  'Easypaisa',
  'JazzCash',
  'Cheque',
];

const QUICK_AMOUNTS = [500, 1500, 5000, 15000];

export const AddExpenseDrawer: React.FC<AddExpenseDrawerProps> = ({
  isOpen,
  onClose,
  defaultDate,
}) => {
  const { addExpense, dailyRegisters } = useApp();
  const [category, setCategory] = useState<ExpenseCategory>('Food & Tea');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Expense['paymentMethod']>('Cash');
  const [expenseDate, setExpenseDate] = useState(defaultDate || formatLocalDate(new Date()));
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useSubmitLock(550);

  useEffect(() => {
    if (isOpen) {
      setCategory('Utility Bills');
      setTitle('');
      setAmount('');
      setPaymentMethod('Cash');
      setExpenseDate(defaultDate || formatLocalDate(new Date()));
      setReferenceNumber('');
      setNotes('');
      setErrors({});
    }
  }, [isOpen, defaultDate]);

  const parsedAmount = sanitizeMoneyInput(amount);
  const isSelectedDateClosed = dailyRegisters.some(
    (r) => r.businessDate === expenseDate && r.status === 'closed'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLocked(() => {
      const nextErrors: Record<string, string> = {};
      if (!title.trim()) {
        nextErrors.title = 'Please enter what this expense was paid for.';
      }
      if (parsedAmount <= 0) {
        nextErrors.amount = 'Amount must be greater than Rs. 0.';
      }
      if (!expenseDate || !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
        nextErrors.expenseDate = 'Please select a valid date.';
      }
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }

      const res = addExpense({
        category,
        title: title.trim(),
        amount: parsedAmount,
        paymentMethod,
        expenseDate,
        referenceNumber: referenceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      if (res.success) {
        onClose();
      } else {
        setErrors({ submit: res.error || 'Could not save expense.' });
      }
    });
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Record Shop Expense"
      subtitle="Utility bills, Wi-Fi, food/tea, rent, rider & operational overhead"
      size="lg"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div className="text-xs text-[#4b5563]">
            {parsedAmount > 0 ? (
              <span>
                Recording{' '}
                <strong className="font-mono text-[#dc2626]">
                  Rs. {parsedAmount.toLocaleString()}
                </strong>{' '}
                via <strong className="text-[#1b1f1c]">{paymentMethod}</strong>
              </span>
            ) : (
              <span>Enter expense details to save voucher</span>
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
              leftIcon={<Receipt className="w-4 h-4" />}
              className="flex-1 sm:flex-none"
            >
              Save Expense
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Select
            label="Expense Category"
            requiredIndicator
            searchable={false}
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          >
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#4b5563]">
              Expense Date <span className="text-[#dc2626]">*</span>
            </label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => {
                setExpenseDate(e.target.value);
                if (errors.expenseDate) setErrors((prev) => ({ ...prev, expenseDate: '' }));
              }}
              className="w-full h-[38px] px-3 rounded-lg border border-[#d1d9cf] bg-white text-sm font-mono text-[#1b1f1c] focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
            />
            {errors.expenseDate && (
              <p className="text-xs text-[#dc2626]">{errors.expenseDate}</p>
            )}
          </div>
        </div>

        <Input
          label="Expense Title / Paid For"
          requiredIndicator
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
          }}
          placeholder="e.g. K-Electric Shop Bill, PTCL Fiber Wi-Fi, Counter Tea & Lunch"
          error={errors.title}
        />

        <div className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Amount (PKR)"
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
              placeholder="e.g. 4200"
              error={errors.amount}
            />

            <Select
              label="Paid Via"
              searchable={false}
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as Expense['paymentMethod'])}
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
            {QUICK_AMOUNTS.map((preset) => (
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

          <div
            className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
              paymentMethod === 'Cash'
                ? 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]'
                : 'border-[#bfdbfe] bg-[#eff6ff] text-[#1e40af]'
            }`}
          >
            {paymentMethod === 'Cash' ? (
              <>
                <strong>Cash Drawer Effect:</strong> Deducts automatically from{' '}
                <strong>Daily Closing Expected Cash</strong> for {expenseDate} AND from{' '}
                <strong>Net Profit</strong>.
              </>
            ) : (
              <>
                <strong>Bank / Wallet Effect:</strong> Deducts from <strong>Net Profit</strong>{' '}
                only. Physical counter Cash Drawer stays untouched.
              </>
            )}
          </div>
          {paymentMethod === 'Cash' && isSelectedDateClosed && (
            <div className="flex items-start gap-2 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[11px] text-[#92400e]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#d97706]" />
              <span>
                Daily Closing for <strong>{expenseDate}</strong> is already closed. Reopen that day in Daily Closing after saving if you want Expected Drawer Cash recalculated.
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Bill / Slip Reference (Optional)"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            placeholder="e.g. KE-440291, PTCL-INV-11"
          />
          <Input
            label="Notes (Optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Additional details or month covered"
          />
        </div>
      </form>
    </Drawer>
  );
};
