import React from 'react';
import { Input, Select } from '../../ui';
import { SUPPLIER_PURCHASE_PAYMENT_OPTIONS } from '../../../constants';
import { getCashPortionFromPayment, sumPaymentBreakdown } from '../../../lib/financialEngine';
import {
  CashSourceSelector,
  ClosedShiftGuardBanner,
} from '../../shared/ClosedShiftGuardBanner';
import {
  SplitPaymentFields,
  SplitPaymentRowDraft,
  splitRowsToBreakdownParts,
} from '../../shared/SplitPaymentFields';
import { CashOutflowSource, ClosedShiftPostingMode, DailyRegister, SupplierPurchase } from '../../../types';

interface LotPayableKhataBoxProps {
  supplierDealerId: string;
  dealerLabel: string;
  currentLinkedDealerOwed: number;
  autoPayableTotal: number;
  effectivePayableTotal: number;
  recordLotOnPayable: boolean;
  onRecordLotOnPayableChange: (checked: boolean) => void;
  isCustomLotBillTotal: boolean;
  onCustomLotBillTotalChange: (custom: boolean) => void;
  lotBillTotal: string;
  onLotBillTotalChange: (val: string) => void;
  lotPaidNow: string;
  onLotPaidNowChange: (val: string) => void;
  lotPaymentMethod: SupplierPurchase['paymentMethod'];
  onLotPaymentMethodChange: (val: SupplierPurchase['paymentMethod']) => void;
  lotSplitRows: SplitPaymentRowDraft[];
  onLotSplitRowsChange: (rows: SplitPaymentRowDraft[]) => void;
  prevLotSplitSumRef: React.MutableRefObject<number>;
  lotCashSource: CashOutflowSource;
  onLotCashSourceChange: (val: CashOutflowSource) => void;
  lotClosedShiftMode: ClosedShiftPostingMode | null;
  onLotClosedShiftModeChange: (val: ClosedShiftPostingMode | null) => void;
  closedTodayRegister?: DailyRegister;
  canReopenClosedShift: boolean;
}

export const LotPayableKhataBox: React.FC<LotPayableKhataBoxProps> = ({
  supplierDealerId,
  dealerLabel,
  currentLinkedDealerOwed,
  autoPayableTotal,
  effectivePayableTotal,
  recordLotOnPayable,
  onRecordLotOnPayableChange,
  isCustomLotBillTotal,
  onCustomLotBillTotalChange,
  lotBillTotal,
  onLotBillTotalChange,
  lotPaidNow,
  onLotPaidNowChange,
  lotPaymentMethod,
  onLotPaymentMethodChange,
  lotSplitRows,
  onLotSplitRowsChange,
  prevLotSplitSumRef,
  lotCashSource,
  onLotCashSourceChange,
  lotClosedShiftMode,
  onLotClosedShiftModeChange,
  closedTodayRegister,
  canReopenClosedShift,
}) => {
  if (!supplierDealerId) return null;

  const paidNowNum = Math.min(effectivePayableTotal, Math.max(0, Number(lotPaidNow) || 0));
  const owedOnThisPurchase = Math.max(0, effectivePayableTotal - paidNowNum);
  const totalOwedAfter = currentLinkedDealerOwed + owedOnThisPurchase;
  const effectiveLotUpfrontMethod: SupplierPurchase['paymentMethod'] =
    paidNowNum > 0 ? (lotPaymentMethod === 'Credit' ? 'Cash' : lotPaymentMethod) : 'Credit';
  const lotSplitParts = splitRowsToBreakdownParts(lotSplitRows);
  const showsCashSource =
    paidNowNum > 0 &&
    getCashPortionFromPayment(
      effectiveLotUpfrontMethod,
      paidNowNum,
      effectiveLotUpfrontMethod === 'Split' ? lotSplitParts : undefined
    ) > 0;

  const handleLotSplitChange = (nextRows: SplitPaymentRowDraft[]) => {
    onLotSplitRowsChange(nextRows);
    const nextSum = sumPaymentBreakdown(splitRowsToBreakdownParts(nextRows));
    const curPaid = Math.max(0, Math.round(Number(lotPaidNow) || 0));
    if (curPaid <= 0 || curPaid === prevLotSplitSumRef.current) {
      onLotPaidNowChange(nextSum > 0 ? String(nextSum) : '');
    }
    prevLotSplitSumRef.current = nextSum;
  };

  return (
    <div className="p-3 rounded-xl bg-[#fffbeb] border border-[#fde68a] space-y-2.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <label className="flex items-center gap-2 font-bold text-[#92400e] cursor-pointer">
          <input
            type="checkbox"
            checked={recordLotOnPayable}
            onChange={(e) => onRecordLotOnPayableChange(e.target.checked)}
            className="w-4 h-4 rounded border-[#d97706] cursor-pointer"
          />
          <span>
            Record{' '}
            {effectivePayableTotal > 0
              ? `Rs. ${effectivePayableTotal.toLocaleString()}`
              : 'purchase bill'}{' '}
            on {dealerLabel} Payable Khata
          </span>
        </label>
        <span className="font-mono text-[11px] font-semibold text-[#92400e] shrink-0">
          Now Owed: Rs. {currentLinkedDealerOwed.toLocaleString()}
        </span>
      </div>

      {recordLotOnPayable && (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input
              label="Bill Total (PKR)"
              inputSize="sm"
              type="number"
              min={1}
              value={isCustomLotBillTotal ? lotBillTotal : autoPayableTotal > 0 ? String(autoPayableTotal) : ''}
              onChange={(e) => {
                onCustomLotBillTotalChange(true);
                onLotBillTotalChange(e.target.value);
              }}
              placeholder="Enter total bill"
              className="h-8 font-mono font-bold border-[#fde68a]"
              containerClassName="[&_label]:text-[10px] [&_label]:uppercase [&_label]:font-bold [&_label]:text-[#92400e]"
            />
            <Input
              label="Paid Now (PKR)"
              inputSize="sm"
              type="number"
              min={0}
              max={effectivePayableTotal || undefined}
              value={lotPaidNow}
              onChange={(e) => onLotPaidNowChange(e.target.value)}
              placeholder="0 (optional)"
              className="h-8 font-mono border-[#fde68a]"
              containerClassName="[&_label]:text-[10px] [&_label]:uppercase [&_label]:font-bold [&_label]:text-[#92400e]"
            />
            <Select
              label="Pay Method"
              selectSize="xs"
              searchable={false}
              value={lotPaymentMethod}
              onChange={(e) => onLotPaymentMethodChange(e.target.value as SupplierPurchase['paymentMethod'])}
              options={SUPPLIER_PURCHASE_PAYMENT_OPTIONS}
            />
          </div>

          {lotPaymentMethod === 'Split' && (
            <SplitPaymentFields
              rows={lotSplitRows}
              onChange={handleLotSplitChange}
              targetTotal={paidNowNum > 0 ? paidNowNum : effectivePayableTotal}
              allowPartialCredit={true}
              compact
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono pt-1 border-t border-[#fde68a]/70">
            {isCustomLotBillTotal && autoPayableTotal > 0 && (
              <button
                type="button"
                onClick={() => {
                  onCustomLotBillTotalChange(false);
                  onLotBillTotalChange('');
                }}
                className="text-[#92400e] underline cursor-pointer font-sans font-semibold"
              >
                Use unit cost sum (Rs. {autoPayableTotal.toLocaleString()})
              </button>
            )}
            <span className="ml-auto font-bold text-[#b45309]">
              +Owed: Rs. {owedOnThisPurchase.toLocaleString()} · New Balance: Rs. {totalOwedAfter.toLocaleString()}
            </span>
          </div>

          {showsCashSource && (
            <CashSourceSelector
              label="Pay Now Cash From"
              value={lotCashSource}
              onChange={(val) => {
                onLotCashSourceChange(val);
                if (val === 'external') onLotClosedShiftModeChange(null);
              }}
            />
          )}

          {showsCashSource && lotCashSource === 'drawer' && closedTodayRegister && (
            <ClosedShiftGuardBanner
              closedRegister={closedTodayRegister}
              selectedMode={lotClosedShiftMode}
              onSelectMode={onLotClosedShiftModeChange}
              canReopen={canReopenClosedShift}
              entryLabel="supplier cash payment"
            />
          )}
        </div>
      )}
    </div>
  );
};
