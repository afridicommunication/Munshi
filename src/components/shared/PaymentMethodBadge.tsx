import React from 'react';
import type { CashOutflowSource, PaymentBreakdownPart } from '../../types';
import {
  formatPaymentBreakdownDetail,
  formatPaymentBreakdownShort,
  getCashPortionFromPayment,
  normalizePaymentBreakdown,
} from '../../lib/financialEngine';

interface PaymentMethodBadgeProps {
  paymentMethod: string;
  paymentBreakdown?: PaymentBreakdownPart[];
  amount?: number;
  cashSource?: CashOutflowSource;
  showCashSource?: boolean;
  referenceNumber?: string;
  showEmptyRefDash?: boolean;
  compact?: boolean;
}

export const PaymentMethodBadge: React.FC<PaymentMethodBadgeProps> = ({
  paymentMethod,
  paymentBreakdown,
  amount = 0,
  cashSource,
  showCashSource = false,
  referenceNumber,
  showEmptyRefDash = false,
  compact = false,
}) => {
  const splitParts = normalizePaymentBreakdown(paymentBreakdown);
  const isMultiSplit = splitParts.length >= 2;
  const shortLabel = formatPaymentBreakdownShort(paymentMethod, splitParts);
  const detailLabel = formatPaymentBreakdownDetail(paymentMethod, splitParts);
  const cashPart = showCashSource
    ? getCashPortionFromPayment(paymentMethod, amount, splitParts)
    : 0;
  const hasSplitPartRefs = isMultiSplit && splitParts.some((part) => Boolean(part.referenceNumber));

  return (
    <div>
      <div className={compact ? 'text-[10px] text-[#047857] font-mono' : 'font-semibold text-xs text-[#1b1f1c]'}>
        {shortLabel}
      </div>
      {isMultiSplit && (
        <div className="text-[10px] text-[#047857] font-mono">{detailLabel}</div>
      )}
      {showCashSource && cashPart > 0 && (
        <div className="text-[10px] font-medium text-[#047857]">
          {cashSource === 'external'
            ? isMultiSplit
              ? 'Cash part: Safe / External Cash'
              : 'Safe / External Cash'
            : isMultiSplit
            ? 'Cash part: Counter Drawer'
            : 'Counter Drawer'}
        </div>
      )}
      {referenceNumber && !hasSplitPartRefs ? (
        <div className="text-[10px] text-[#6b7280] font-mono">{referenceNumber}</div>
      ) : showEmptyRefDash && !hasSplitPartRefs ? (
        <div className="text-[10px] text-[#6b7280] font-mono">—</div>
      ) : null}
    </div>
  );
};
