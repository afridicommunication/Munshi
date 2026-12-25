import React from 'react';
import { PauseCircle, Play, X, Smartphone, Clock } from '../icons';
import { CartItemDraft } from './InlineCartItemRow';
import { PaymentBreakdownPart, Sale } from '../../types';

export interface ParkedBill {
  id: string;
  label: string;
  dealerId: string;
  dealerName: string;
  walkInCustomerName?: string;
  walkInCustomerPhone?: string;
  cart: CartItemDraft[];
  discountAmount: number;
  initialCashPaid: number;
  paymentMethod: Sale['paymentMethod'];
  paymentBreakdown?: PaymentBreakdownPart[];
  notes: string;
  parkedAt: string;
}

interface ParkedBillsBarProps {
  parkedBills: ParkedBill[];
  hasActiveItems: boolean;
  onParkCurrent: () => void;
  onResumeBill: (billId: string) => void;
  onDiscardBill: (billId: string) => void;
}

export const ParkedBillsBar: React.FC<ParkedBillsBarProps> = ({
  parkedBills,
  hasActiveItems,
  onParkCurrent,
  onResumeBill,
  onDiscardBill,
}) => {
  return (
    <div className="bg-white p-3 rounded-xl border border-[#dde5dc] flex flex-wrap items-center justify-between gap-2.5">
      {/* Left: Parked Bills List or Helpful Hint */}
      <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
        <span className="text-xs font-bold text-[#4b5563] whitespace-nowrap shrink-0 flex items-center gap-1.5">
          <PauseCircle className="w-4 h-4 text-[#d97706]" />
          <span>Parked Bills ({parkedBills.length}/6)</span>
        </span>

        {parkedBills.length === 0 ? (
          <span className="text-xs text-[#6b7280] truncate">
            Rush hour? Park a waiting customer&apos;s bill with <kbd className="px-1.5 py-0.5 bg-[#f7f8f4] border border-[#dde5dc] rounded text-[11px] font-mono text-[#1b1f1c]">F6</kbd> and serve the next customer immediately.
          </span>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            {parkedBills.map((bill) => {
              const total = Math.max(
                0,
                bill.cart.reduce((sum, i) => sum + i.subtotal, 0) - bill.discountAmount
              );
              const imeiCount = bill.cart.reduce((sum, i) => sum + (i.imeis?.length || 0), 0);

              return (
                <div
                  key={bill.id}
                  className="inline-flex items-center rounded-lg border border-[#fde68a] bg-[#fffbeb] overflow-hidden shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => onResumeBill(bill.id)}
                    className="flex items-center gap-2 px-3 py-2 text-left hover:bg-[#fef3c7] transition-colors cursor-pointer"
                    title={`Resume ${bill.dealerName}'s bill`}
                  >
                    <Play className="w-3.5 h-3.5 text-[#b45309] fill-[#b45309] shrink-0" />
                    <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                      <span className="font-bold text-[#1b1f1c] max-w-[130px] truncate">
                        {bill.label}
                      </span>
                      <span className="text-[#6b7280]">·</span>
                      <span className="font-semibold text-[#4b5563]">
                        {bill.cart.length} item{bill.cart.length > 1 ? 's' : ''}
                      </span>
                      {imeiCount > 0 && (
                        <>
                          <span className="text-[#6b7280]">·</span>
                          <span className="inline-flex items-center gap-0.5 font-semibold text-primary">
                            <Smartphone className="w-3 h-3" />
                            {imeiCount}
                          </span>
                        </>
                      )}
                      <span className="text-[#6b7280]">·</span>
                      <span className="font-mono tabular-nums font-bold text-[#92400e]">
                        Rs. {total.toLocaleString()}
                      </span>
                      <span className="hidden xl:inline-flex items-center gap-0.5 text-[11px] text-[#6b7280] font-mono">
                        <Clock className="w-3 h-3" />
                        {bill.parkedAt}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDiscardBill(bill.id)}
                    className="px-2 py-2 text-[#92400e]/70 hover:text-[#dc2626] hover:bg-[#fee2e2] border-l border-[#fde68a] transition-colors cursor-pointer"
                    title="Discard parked bill and release reserved IMEIs"
                    aria-label={`Discard parked bill ${bill.label}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Large Park Current Bill Button */}
      <button
        type="button"
        disabled={!hasActiveItems || parkedBills.length >= 6}
        onClick={onParkCurrent}
        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-all shrink-0 whitespace-nowrap ${
          hasActiveItems && parkedBills.length < 6
            ? 'bg-[#fffbeb] hover:bg-[#fef3c7] text-[#92400e] border-[#f59e0b]/50 cursor-pointer active:scale-[0.98]'
            : 'bg-[#f7f8f4] text-[#9ca3af] border-[#dde5dc] cursor-not-allowed'
        }`}
        title="Park active bill and start a fresh bill for the next customer (F6)"
      >
        <PauseCircle className="w-4 h-4" />
        <span>Park Bill (F6)</span>
      </button>
    </div>
  );
};
