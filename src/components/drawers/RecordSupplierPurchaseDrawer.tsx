import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Store, Plus, CheckCircle2 } from '../icons';
import { useApp } from '../../context/AppContext';
import { CashOutflowSource, ClosedShiftPostingMode, Dealer, SupplierPurchase } from '../../types';
import { isWalkInDealer } from '../../lib/customerHelpers';
import { formatLocalDate } from '../../lib/dateUtils';
import { evaluateSupplierUpfrontPayment } from '../../lib/financialEngine';
import { blockInvalidNumericKeys, MAX_SAFE_PKR } from '../../lib/hardening';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { QuickAddDealerModal } from './QuickAddDealerModal';
import { SUPPLIER_PURCHASE_PAYMENT_OPTIONS } from '../../constants';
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

interface RecordSupplierPurchaseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dealer?: Dealer | null;
}

export const RecordSupplierPurchaseDrawer: React.FC<RecordSupplierPurchaseDrawerProps> = ({
  isOpen,
  onClose,
  dealer,
}) => {
  const {
    dealers,
    currentUser,
    getDealerPayableBalance,
    getDealerTotalTaken,
    getDealerTotalPaidToShop,
    getClosedRegisterForDate,
    recordSupplierPurchase,
  } = useApp();

  const eligibleAccounts = useMemo(() => {
    return [...dealers]
      .filter((d) => !isWalkInDealer(d))
      .sort((a, b) => {
        const aSup = a.accountType === 'supplier' || a.accountType === 'both' ? 0 : 1;
        const bSup = b.accountType === 'supplier' || b.accountType === 'both' ? 0 : 1;
        if (aSup !== bSup) return aSup - bSup;
        return a.businessName.localeCompare(b.businessName);
      });
  }, [dealers]);

  const [selectedDealerId, setSelectedDealerId] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [initialPaid, setInitialPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SupplierPurchase['paymentMethod']>('Cash');
  const [splitRows, setSplitRows] = useState<SplitPaymentRowDraft[]>(() => buildDefaultSplitRows());
  const prevSplitSumRef = useRef(0);
  const [cashSource, setCashSource] = useState<CashOutflowSource>('drawer');
  const [closedShiftMode, setClosedShiftMode] = useState<ClosedShiftPostingMode | null>(null);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedDealerId(dealer?.id || '');
      setTotalAmount('');
      setInitialPaid('');
      setPaymentMethod('Cash');
      setSplitRows(buildDefaultSplitRows());
      prevSplitSumRef.current = 0;
      setCashSource('drawer');
      setClosedShiftMode(null);
      setReferenceNumber('');
      setLotNumber('');
      setItemsSummary('');
      setNotes('');
      setError('');
    }
  }, [isOpen, dealer?.id]);

  const activeDealer = useMemo(
    () => dealers.find((d) => d.id === selectedDealerId) || null,
    [dealers, selectedDealerId]
  );

  const currentOwed = activeDealer ? getDealerPayableBalance(activeDealer.id) : 0;
  const totalTakenBefore = activeDealer ? getDealerTotalTaken(activeDealer.id) : 0;
  const totalPaidBefore = activeDealer ? getDealerTotalPaidToShop(activeDealer.id) : 0;

  const numTotal = Math.max(0, Number(totalAmount) || 0);
  const splitParts = splitRowsToBreakdownParts(splitRows);
  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));
  const upfrontEval = evaluateSupplierUpfrontPayment({
    totalAmount: numTotal,
    paidInput: initialPaid,
    paymentMethod,
    paymentBreakdown: splitParts,
    cashSource,
    hasClosedRegister: Boolean(closedTodayRegister),
    closedShiftMode,
  });
  const numPaid = upfrontEval.paidNum;
  const newBillBalance = Math.max(0, numTotal - numPaid);
  const projectedTotalOwed = currentOwed + newBillBalance;
  const showsCashSource = upfrontEval.cashPortion > 0;
  const affectsDrawerCash = upfrontEval.affectsDrawerCash;

  const handleSplitRowsChange = (nextRows: SplitPaymentRowDraft[]) => {
    setSplitRows(nextRows);
    const nextParts = splitRowsToBreakdownParts(nextRows);
    const nextSum = nextParts.reduce((s, p) => s + p.amount, 0);
    const currentPaid = Math.max(0, Number(initialPaid) || 0);
    if (currentPaid <= 0 || currentPaid === prevSplitSumRef.current) {
      setInitialPaid(nextSum > 0 ? String(nextSum) : '');
    }
    prevSplitSumRef.current = nextSum;
    if (error) setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedDealerId) {
      setError('Please select a shop or supplier account.');
      return;
    }
    if (numTotal <= 0) {
      setError('Please enter total stock taken amount.');
      return;
    }
    if (upfrontEval.validationError) {
      setError(upfrontEval.validationError);
      return;
    }

    const res = recordSupplierPurchase({
      dealerId: selectedDealerId,
      totalAmount: numTotal,
      initialPaid: upfrontEval.paidNum,
      paymentMethod: upfrontEval.effectiveMethod,
      paymentBreakdown:
        upfrontEval.paidNum > 0 && upfrontEval.effectiveMethod === 'Split'
          ? upfrontEval.splitParts
          : undefined,
      cashSource: upfrontEval.cashPortion > 0 ? cashSource : undefined,
      referenceNumber: paymentMethod === 'Split' ? undefined : referenceNumber.trim() || undefined,
      lotNumber: lotNumber.trim() || undefined,
      itemsSummary: itemsSummary.trim() || undefined,
      notes: notes.trim() || undefined,
      closedShiftMode: affectsDrawerCash && closedTodayRegister ? closedShiftMode || undefined : undefined,
    });

    if (!res.success) {
      setError(res.error || 'Could not record supplier purchase.');
      return;
    }
    onClose();
  };

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title="Record Stock Taken from Shop"
        subtitle="Track goods taken from another shop & amount paid"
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
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              disabled={!selectedDealerId || numTotal <= 0}
            >
              Save Purchase Bill
            </Button>
          </>
        }
      >
        <form id="record-supplier-purchase-form" onSubmit={handleSubmit} className="space-y-4">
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
                searchPlaceholder="Search shop or phone..."
                value={selectedDealerId}
                onChange={(e) => setSelectedDealerId(e.target.value)}
                options={[
                  { label: 'Select shop / supplier...', value: '' },
                  ...eligibleAccounts.map((d) => ({
                    label: `${d.businessName}${d.phone ? ` (${d.phone})` : ''}${
                      d.accountType === 'supplier' || d.accountType === 'both' ? ' · Supplier' : ''
                    }`,
                    value: d.id,
                  })),
                ]}
              />
            </div>
          ) : (
            <div className="p-3.5 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1b1f1c] truncate">{dealer.businessName}</p>
                  <p className="text-[11px] text-[#6b7280] font-mono">
                    {dealer.phone || dealer.city || 'Supplier Account'}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] font-semibold uppercase text-[#6b7280] block">
                  Currently Owed
                </span>
                <span className="text-sm font-bold font-mono text-[#b45309]">
                  Rs. {currentOwed.toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {activeDealer && !dealer && (
            <div className="grid grid-cols-3 gap-2 p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-xl text-xs">
              <div>
                <span className="text-[10px] text-[#6b7280] block">Total Taken</span>
                <span className="font-bold font-mono text-[#1b1f1c]">
                  Rs. {totalTakenBefore.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#6b7280] block">Total Paid</span>
                <span className="font-bold font-mono text-[#047857]">
                  Rs. {totalPaidBefore.toLocaleString()}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[#6b7280] block">Owe Balance</span>
                <span className="font-bold font-mono text-[#b45309]">
                  Rs. {currentOwed.toLocaleString()}
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Total Stock Value Taken (PKR)"
              type="number"
              min={1}
              max={MAX_SAFE_PKR * 10}
              onKeyDown={blockInvalidNumericKeys}
              required
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              placeholder="e.g. 80000"
            />
            <Input
              label="Amount Paid Now (PKR)"
              type="number"
              min={0}
              max={MAX_SAFE_PKR * 10}
              onKeyDown={blockInvalidNumericKeys}
              value={initialPaid}
              onChange={(e) => setInitialPaid(e.target.value)}
              placeholder="e.g. 45900 (optional)"
              helperText={
                numTotal > 0 && Number(initialPaid) > numTotal
                  ? `Capped at Rs. ${numTotal.toLocaleString()}`
                  : undefined
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as SupplierPurchase['paymentMethod'])}
              options={SUPPLIER_PURCHASE_PAYMENT_OPTIONS}
            />
            <Input
              label="Bill / Lot Number"
              value={lotNumber}
              onChange={(e) => setLotNumber(e.target.value)}
              placeholder="e.g. BILL-42 / LOT-12"
            />
          </div>

          {paymentMethod === 'Split' && (
            <SplitPaymentFields
              rows={splitRows}
              onChange={handleSplitRowsChange}
              targetTotal={numPaid > 0 ? numPaid : numTotal}
              allowPartialCredit={true}
            />
          )}

          {showsCashSource && (
            <CashSourceSelector
              label="Pay Initial Cash From"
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
              entryLabel="upfront supplier cash payment"
            />
          )}

          <Input
            label="Items / Products Description"
            value={itemsSummary}
            onChange={(e) => setItemsSummary(e.target.value)}
            placeholder="e.g. 5x Keypad Nokia, 3x Android, Accessories"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Payment Reference / Slip #"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Receipt / TID #"
            />
            <Input
              label="Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
            />
          </div>

          {numTotal > 0 && (
            <div className="p-3.5 rounded-xl border border-[#fde68a] bg-[#fffbeb] space-y-2">
              <div className="flex items-center justify-between text-xs text-[#92400e]">
                <span>Stock Taken (Bill Total)</span>
                <span className="font-mono font-bold">Rs. {numTotal.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#047857]">
                <span>Paid to Shop Now</span>
                <span className="font-mono font-bold">- Rs. {numPaid.toLocaleString()}</span>
              </div>
              <div className="pt-2 border-t border-[#fde68a] flex items-center justify-between">
                <span className="text-xs font-bold text-[#92400e]">Remaining Owed on This Bill</span>
                <span className="text-base font-bold font-mono tabular-nums text-[#b45309]">
                  Rs. {newBillBalance.toLocaleString()}
                </span>
              </div>
              {activeDealer && (
                <div className="flex items-center justify-between text-[11px] text-[#6b7280]">
                  <span>Total Payable Balance After Save</span>
                  <span className="font-mono font-bold text-[#1b1f1c]">
                    Rs. {projectedTotalOwed.toLocaleString()}
                  </span>
                </div>
              )}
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
