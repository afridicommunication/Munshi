import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Store } from '../icons';
import { useApp } from '../../context/AppContext';
import {
  CashOutflowSource,
  ClosedShiftPostingMode,
  PaymentBreakdownPart,
  SupplierPurchase,
} from '../../types';
import { isWalkInDealer } from '../../lib/customerHelpers';
import { formatLocalDate } from '../../lib/dateUtils';
import { getCashPortionFromPayment, sumPaymentBreakdown } from '../../lib/financialEngine';
import { Select } from '../ui/Select';
import { QuickAddDealerModal } from '../drawers/QuickAddDealerModal';
import {
  CashSourceSelector,
  ClosedShiftGuardBanner,
  canUserReopenClosedShift,
} from './ClosedShiftGuardBanner';
import { SUPPLIER_PURCHASE_PAYMENT_OPTIONS } from '../../constants';
import {
  buildDefaultSplitRows,
  SplitPaymentFields,
  SplitPaymentRowDraft,
  splitRowsToBreakdownParts,
} from './SplitPaymentFields';

export interface SupplierPayableLinkBoxProps {
  dealerId: string;
  onDealerIdChange: (id: string) => void;
  totalAmount: string;
  onTotalAmountChange: (val: string) => void;
  isCustomTotal: boolean;
  onResetCustomTotal?: () => void;
  suggestedTotal: number;
  paidNow: string;
  onPaidNowChange: (val: string) => void;
  paymentMethod: SupplierPurchase['paymentMethod'];
  onPaymentMethodChange: (val: SupplierPurchase['paymentMethod']) => void;
  paymentBreakdown?: PaymentBreakdownPart[];
  onPaymentBreakdownChange?: (parts: PaymentBreakdownPart[]) => void;
  cashSource?: CashOutflowSource;
  onCashSourceChange?: (val: CashOutflowSource) => void;
  closedShiftMode?: ClosedShiftPostingMode | null;
  onClosedShiftModeChange?: (mode: ClosedShiftPostingMode) => void;
  label?: string;
}

export const SupplierPayableLinkBox: React.FC<SupplierPayableLinkBoxProps> = ({
  dealerId,
  onDealerIdChange,
  totalAmount,
  onTotalAmountChange,
  isCustomTotal,
  onResetCustomTotal,
  suggestedTotal,
  paidNow,
  onPaidNowChange,
  paymentMethod,
  onPaymentMethodChange,
  paymentBreakdown = [],
  onPaymentBreakdownChange,
  cashSource = 'drawer',
  onCashSourceChange,
  closedShiftMode = null,
  onClosedShiftModeChange,
  label = 'Link Supplier or Shop',
}) => {
  const { dealers, currentUser, getDealerPayableBalance, getClosedRegisterForDate } = useApp();
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitPaymentRowDraft[]>(() => buildDefaultSplitRows());
  const prevSplitSumRef = useRef(0);

  useEffect(() => {
    if (!dealerId) {
      setSplitRows(buildDefaultSplitRows());
      prevSplitSumRef.current = 0;
    }
  }, [dealerId]);

  const accounts = useMemo(
    () =>
      dealers
        .filter((d) => !isWalkInDealer(d))
        .sort((a, b) => {
          const aSup = a.accountType === 'supplier' || a.accountType === 'both' ? 0 : 1;
          const bSup = b.accountType === 'supplier' || b.accountType === 'both' ? 0 : 1;
          if (aSup !== bSup) return aSup - bSup;
          return a.businessName.localeCompare(b.businessName);
        }),
    [dealers]
  );

  const selectedAccount = dealerId ? accounts.find((d) => d.id === dealerId) || null : null;
  const currentOwed = selectedAccount ? getDealerPayableBalance(selectedAccount.id) : 0;
  const effectiveTotal = isCustomTotal
    ? Math.max(0, Math.round(Number(totalAmount) || 0))
    : Math.max(0, Math.round(suggestedTotal || 0));
  const paidNum = Math.min(effectiveTotal, Math.max(0, Math.round(Number(paidNow) || 0)));
  const addedOwed = Math.max(0, effectiveTotal - paidNum);
  const newBalance = currentOwed + addedOwed;
  const effectiveUpfrontMethod: SupplierPurchase['paymentMethod'] =
    paidNum > 0 ? (paymentMethod === 'Credit' ? 'Cash' : paymentMethod) : 'Credit';
  const showsCashSource =
    paidNum > 0 &&
    getCashPortionFromPayment(
      effectiveUpfrontMethod,
      paidNum,
      effectiveUpfrontMethod === 'Split' ? paymentBreakdown : undefined
    ) > 0;
  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));

  const handleSplitRowsChange = (nextRows: SplitPaymentRowDraft[]) => {
    setSplitRows(nextRows);
    const nextParts = splitRowsToBreakdownParts(nextRows);
    onPaymentBreakdownChange?.(nextParts);
    const nextSum = sumPaymentBreakdown(nextParts);
    const curPaid = Math.max(0, Math.round(Number(paidNow) || 0));
    if (curPaid <= 0 || curPaid === prevSplitSumRef.current) {
      onPaidNowChange(nextSum > 0 ? String(nextSum) : '');
    }
    prevSplitSumRef.current = nextSum;
  };

  return (
    <div className="space-y-2.5">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[#4b5563] flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5 text-[#b45309]" />
            <span>{label}</span>
          </label>
          <button
            type="button"
            onClick={() => setIsQuickAddOpen(true)}
            className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3 h-3" />
            New Shop
          </button>
        </div>
        <Select
          selectSize="sm"
          searchable
          searchPlaceholder="Search shop or phone..."
          value={dealerId}
          onChange={(e) => onDealerIdChange(e.target.value)}
          options={[
            { value: '', label: 'Link to supplier' },
            ...accounts.map((d) => ({
              value: d.id,
              label: `${d.businessName}${d.phone ? ` (${d.phone})` : ''}`,
            })),
          ]}
        />
      </div>

      {dealerId && (
        <div className="p-3 rounded-xl bg-[#fffbeb] border border-[#fde68a] space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#92400e] truncate">
              Payable Khata: {selectedAccount?.businessName || 'Linked Shop'}
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#92400e] shrink-0">
              Now Owed: Rs. {currentOwed.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#92400e] mb-1">
                Bill Total (PKR) *
              </label>
              <input
                type="number"
                min={1}
                value={isCustomTotal ? totalAmount : suggestedTotal > 0 ? String(Math.round(suggestedTotal)) : ''}
                onChange={(e) => onTotalAmountChange(e.target.value)}
                placeholder="Enter bill amount"
                className="w-full h-8 px-2.5 text-xs font-mono font-bold bg-white border border-[#fde68a] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#92400e] mb-1">
                Paid Now (PKR)
              </label>
              <input
                type="number"
                min={0}
                max={effectiveTotal || undefined}
                value={paidNow}
                onChange={(e) => onPaidNowChange(e.target.value)}
                placeholder="0 (optional)"
                className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#fde68a] rounded-lg"
              />
            </div>
            <div>
              <Select
                label="Pay Method"
                selectSize="xs"
                searchable={false}
                value={paymentMethod}
                onChange={(e) => {
                  const next = e.target.value as SupplierPurchase['paymentMethod'];
                  onPaymentMethodChange(next);
                  if (next !== 'Split') {
                    onPaymentBreakdownChange?.([]);
                  }
                }}
                options={SUPPLIER_PURCHASE_PAYMENT_OPTIONS}
              />
            </div>
          </div>

          {paymentMethod === 'Split' && (
            <SplitPaymentFields
              rows={splitRows}
              onChange={handleSplitRowsChange}
              targetTotal={paidNum > 0 ? paidNum : effectiveTotal}
              allowPartialCredit={true}
              compact
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono pt-1 border-t border-[#fde68a]/70">
            {isCustomTotal && suggestedTotal > 0 && onResetCustomTotal && (
              <button
                type="button"
                onClick={onResetCustomTotal}
                className="text-[#92400e] underline cursor-pointer font-sans font-semibold"
              >
                Use cost sum (Rs. {Math.round(suggestedTotal).toLocaleString()})
              </button>
            )}
            <span className="ml-auto font-bold text-[#b45309]">
              +Owed: Rs. {addedOwed.toLocaleString()} · New Balance: Rs. {newBalance.toLocaleString()}
            </span>
          </div>

          {showsCashSource && onCashSourceChange && (
            <CashSourceSelector
              label="Pay Now Cash From"
              value={cashSource}
              onChange={(val) => {
                onCashSourceChange(val);
              }}
            />
          )}

          {showsCashSource &&
            cashSource === 'drawer' &&
            closedTodayRegister &&
            onClosedShiftModeChange && (
              <ClosedShiftGuardBanner
                closedRegister={closedTodayRegister}
                selectedMode={closedShiftMode}
                onSelectMode={onClosedShiftModeChange}
                canReopen={canUserReopenClosedShift(currentUser)}
                entryLabel="supplier cash payment"
              />
            )}
        </div>
      )}

      <QuickAddDealerModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        defaultAccountType="supplier"
        onDealerCreated={(created) => onDealerIdChange(created.id)}
      />
    </div>
  );
};
