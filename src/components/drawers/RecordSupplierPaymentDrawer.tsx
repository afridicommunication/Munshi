import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Store, Banknote, Plus } from '../icons';
import { useApp } from '../../context/AppContext';
import { CashOutflowSource, ClosedShiftPostingMode, Dealer, SupplierPayment } from '../../types';
import { isWalkInDealer } from '../../lib/customerHelpers';
import { formatLocalDate } from '../../lib/dateUtils';
import { getCashPortionFromPayment, sumPaymentBreakdown } from '../../lib/financialEngine';
import { blockInvalidNumericKeys, MAX_SAFE_PKR } from '../../lib/hardening';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { QuickAddDealerModal } from './QuickAddDealerModal';
import { SUPPLIER_PAYMENT_METHOD_OPTIONS } from '../../constants';
import {
  CashSourceSelector,
  ClosedShiftGuardBanner,
  canUserReopenClosedShift,
} from '../shared/ClosedShiftGuardBanner';
import {
  buildDefaultSplitRows,
  SplitPaymentFields,
  SplitPaymentRowDraft,
  splitRowsToBreakdownParts,
} from '../shared/SplitPaymentFields';

interface RecordSupplierPaymentDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dealer?: Dealer | null;
}

export const RecordSupplierPaymentDrawer: React.FC<RecordSupplierPaymentDrawerProps> = ({
  isOpen,
  onClose,
  dealer,
}) => {
  const {
    dealers,
    supplierPurchases,
    currentUser,
    getDealerPayableBalance,
    getDealerTotalTaken,
    getDealerTotalPaidToShop,
    getClosedRegisterForDate,
    recordSupplierPayment,
  } = useApp();

  const payableDealers = useMemo(() => {
    return [...dealers]
      .filter((d) => !isWalkInDealer(d))
      .sort((a, b) => {
        const aOwed = getDealerPayableBalance(a.id);
        const bOwed = getDealerPayableBalance(b.id);
        if (aOwed !== bOwed) return bOwed - aOwed;
        return a.businessName.localeCompare(b.businessName);
      });
  }, [dealers, getDealerPayableBalance]);

  const [selectedDealerId, setSelectedDealerId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SupplierPayment['paymentMethod']>('Cash');
  const [splitRows, setSplitRows] = useState<SplitPaymentRowDraft[]>(() => buildDefaultSplitRows());
  const prevSplitSumRef = useRef(0);
  const [cashSource, setCashSource] = useState<CashOutflowSource>('drawer');
  const [closedShiftMode, setClosedShiftMode] = useState<ClosedShiftPostingMode | null>(null);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedDealerId(dealer?.id || '');
      setAmount('');
      setPaymentMethod('Cash');
      setSplitRows(buildDefaultSplitRows());
      prevSplitSumRef.current = 0;
      setCashSource('drawer');
      setClosedShiftMode(null);
      setReferenceNumber('');
      setNotes('');
      setError('');
    }
  }, [isOpen, dealer?.id]);

  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));
  const numAmount = Math.max(0, Number(amount) || 0);
  const splitParts = splitRowsToBreakdownParts(splitRows);
  const splitSum = sumPaymentBreakdown(splitParts);
  const cashPortion = getCashPortionFromPayment(
    paymentMethod,
    numAmount,
    paymentMethod === 'Split' ? splitParts : undefined
  );
  const hasCashOutflow = cashPortion > 0;
  const affectsDrawerCash = hasCashOutflow && cashSource === 'drawer';

  const handleSplitRowsChange = (nextRows: SplitPaymentRowDraft[]) => {
    setSplitRows(nextRows);
    const nextSum = sumPaymentBreakdown(splitRowsToBreakdownParts(nextRows));
    const currentNum = Math.max(0, Number(amount) || 0);
    if (currentNum <= 0 || currentNum === prevSplitSumRef.current) {
      setAmount(nextSum > 0 ? String(nextSum) : '');
    }
    prevSplitSumRef.current = nextSum;
    if (error) setError('');
  };

  const activeDealer = useMemo(
    () => dealers.find((d) => d.id === selectedDealerId) || null,
    [dealers, selectedDealerId]
  );

  const currentOwed = activeDealer ? getDealerPayableBalance(activeDealer.id) : 0;
  const totalTaken = activeDealer ? getDealerTotalTaken(activeDealer.id) : 0;
  const totalPaid = activeDealer ? getDealerTotalPaidToShop(activeDealer.id) : 0;
  const remainingAfter = Math.max(0, currentOwed - numAmount);

  const openBills = useMemo(() => {
    if (!activeDealer) return [];
    return supplierPurchases
      .filter((p) => p.dealerId === activeDealer.id && !p.isReversed && p.balanceOwed > 0)
      .sort((a, b) => a.purchasedAt.localeCompare(b.purchasedAt));
  }, [supplierPurchases, activeDealer]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedDealerId) {
      setError('Please select a shop / supplier account.');
      return;
    }
    if (numAmount <= 0) {
      setError('Please enter payment amount.');
      return;
    }
    if (paymentMethod === 'Split') {
      if (splitParts.length === 0) {
        setError('Please enter Cash and/or Online amounts in Split Payment breakdown.');
        return;
      }
      if (splitSum !== Math.round(numAmount)) {
        setError(
          `Split breakdown total (Rs. ${splitSum.toLocaleString()}) must equal Amount Paid (Rs. ${Math.round(numAmount).toLocaleString()}).`
        );
        return;
      }
    }
    if (affectsDrawerCash && closedTodayRegister && !closedShiftMode) {
      setError(
        'Today’s register is closed. Choose whether to post to Next Day, Reopen Today, or switch Pay Cash From to Safe / Personal Cash.'
      );
      return;
    }

    const res = recordSupplierPayment({
      dealerId: selectedDealerId,
      amount: numAmount,
      paymentMethod,
      paymentBreakdown: paymentMethod === 'Split' ? splitParts : undefined,
      cashSource: hasCashOutflow ? cashSource : undefined,
      referenceNumber: paymentMethod === 'Split' ? '' : referenceNumber.trim(),
      notes: notes.trim(),
      closedShiftMode: affectsDrawerCash && closedTodayRegister ? closedShiftMode || undefined : undefined,
    });

    if (!res.success) {
      setError(res.error || 'Could not record payment to supplier.');
      return;
    }
    onClose();
  };

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title="Pay Balance to Shop"
        subtitle="Record cash or bank payment paid toward what you owe"
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={onClose} type="button">
              Cancel
            </Button>
            <Button
              variant="primary"
              type="button"
              onClick={(e) => handleSubmit(e as unknown as React.FormEvent)}
              leftIcon={<Banknote className="w-4 h-4" />}
              disabled={!selectedDealerId || numAmount <= 0}
            >
              Confirm Payment
            </Button>
          </>
        }
      >
        <form id="record-supplier-payment-form" onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs rounded-lg font-medium">
              {error}
            </div>
          )}

          {!dealer ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[#1b1f1c]">
                  Shop / Supplier Account *
                </label>
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(true)}
                  className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  New Supplier / Shop
                </button>
              </div>
              <Select
                searchable
                searchPlaceholder="Search shop or balance..."
                value={selectedDealerId}
                onChange={(e) => setSelectedDealerId(e.target.value)}
                options={[
                  { label: 'Select shop / supplier...', value: '' },
                  ...payableDealers.map((d) => {
                    const owed = getDealerPayableBalance(d.id);
                    return {
                      label: `${d.businessName}${owed > 0 ? ` — Owe Rs. ${owed.toLocaleString()}` : ''}`,
                      value: d.id,
                    };
                  }),
                ]}
              />
            </div>
          ) : (
            <div className="p-3.5 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#fffbeb] text-[#b45309] flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1b1f1c] truncate">{dealer.businessName}</p>
                  <p className="text-[11px] text-[#6b7280] font-mono">{dealer.phone || dealer.city}</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[#6b7280] block uppercase font-semibold">
                  Balance Owed
                </span>
                <span className="text-sm font-bold font-mono text-[#b45309]">
                  Rs. {currentOwed.toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {activeDealer && (
            <div className="p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-xl grid grid-cols-3 gap-2 text-xs">
              <div>
                <span className="text-[10px] text-[#6b7280] block">Total Taken</span>
                <span className="font-bold font-mono text-[#1b1f1c]">
                  Rs. {totalTaken.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#6b7280] block">Total Paid</span>
                <span className="font-bold font-mono text-[#047857]">
                  Rs. {totalPaid.toLocaleString()}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[#6b7280] block">We Owe</span>
                <span className="font-bold font-mono text-[#b45309]">
                  Rs. {currentOwed.toLocaleString()}
                </span>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-[#1b1f1c]">
                Amount Paid (PKR) *
              </label>
              {currentOwed > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(String(currentOwed))}
                  className="text-[11px] font-semibold text-primary hover:underline font-mono cursor-pointer"
                >
                  Pay Full (Rs. {currentOwed.toLocaleString()})
                </button>
              )}
            </div>
            <Input
              type="number"
              min={1}
              max={MAX_SAFE_PKR * 10}
              onKeyDown={blockInvalidNumericKeys}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter amount paid to shop"
            />
          </div>

          <div className={paymentMethod === 'Split' ? 'space-y-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
            <Select
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as SupplierPayment['paymentMethod'])}
              options={SUPPLIER_PAYMENT_METHOD_OPTIONS}
            />
            {paymentMethod === 'Split' ? (
              <SplitPaymentFields
                rows={splitRows}
                onChange={handleSplitRowsChange}
                targetTotal={numAmount}
                allowPartialCredit={false}
              />
            ) : (
              <Input
                label="Reference / Slip #"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="Optional reference #"
              />
            )}
          </div>

          {hasCashOutflow && (
            <CashSourceSelector
              value={cashSource}
              onChange={(val) => {
                setCashSource(val);
                if (val === 'external') setClosedShiftMode(null);
              }}
            />
          )}

          {affectsDrawerCash && closedTodayRegister && (
            <ClosedShiftGuardBanner
              closedRegister={closedTodayRegister}
              selectedMode={closedShiftMode}
              onSelectMode={setClosedShiftMode}
              canReopen={canUserReopenClosedShift(currentUser)}
              entryLabel="cash payment to shop"
            />
          )}

          <Input
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note"
          />

          {openBills.length > 0 && (
            <div className="p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-xl space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280] block">
                Open Purchase Bills ({openBills.length}) — Auto FIFO Applied
              </span>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {openBills.map((bill) => (
                  <div key={bill.id} className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#1b1f1c]">
                      {bill.purchaseNumber}
                      {bill.lotNumber ? ` · ${bill.lotNumber}` : ''}
                    </span>
                    <span className="font-mono text-[#b45309]">
                      Owed Rs. {bill.balanceOwed.toLocaleString()} / {bill.totalAmount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeDealer && numAmount > 0 && (
            <div className="p-3.5 bg-[#ecfdf5] border border-[#a7f3d0] rounded-xl flex items-center justify-between">
              <span className="text-xs font-semibold text-[#065f46]">
                Remaining Payable Balance After Payment
              </span>
              <span className="text-base font-bold font-mono text-[#047857]">
                Rs. {remainingAfter.toLocaleString()}
              </span>
            </div>
          )}
        </form>
      </Drawer>

      <QuickAddDealerModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        defaultAccountType="supplier"
        onDealerCreated={(created) => setSelectedDealerId(created.id)}
      />
    </>
  );
};
