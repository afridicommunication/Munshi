import React from 'react';
import { Banknote, Building2, Plus, Trash2 } from '../icons';
import { PaymentBreakdownPart, SingleTenderMode } from '../../types';
import {
  normalizePaymentBreakdown,
  roundPKR,
  SINGLE_TENDER_MODES,
} from '../../lib/financialEngine';
import { blockInvalidNumericKeys, MAX_SAFE_PKR } from '../../lib/hardening';

export interface SplitPaymentRowDraft {
  id: string;
  paymentMethod: SingleTenderMode;
  amount: string;
  referenceNumber: string;
}

let rowCounter = 1;
const makeRowId = () => `split-row-${Date.now()}-${rowCounter++}`;

export function buildDefaultSplitRows(
  cashAmount?: number,
  onlineMethod: SingleTenderMode = 'Bank Transfer',
  onlineAmount?: number
): SplitPaymentRowDraft[] {
  return [
    {
      id: makeRowId(),
      paymentMethod: 'Cash',
      amount: cashAmount && cashAmount > 0 ? String(roundPKR(cashAmount)) : '',
      referenceNumber: '',
    },
    {
      id: makeRowId(),
      paymentMethod: onlineMethod,
      amount: onlineAmount && onlineAmount > 0 ? String(roundPKR(onlineAmount)) : '',
      referenceNumber: '',
    },
  ];
}

export function splitRowsToBreakdownParts(rows: SplitPaymentRowDraft[]): PaymentBreakdownPart[] {
  return normalizePaymentBreakdown(
    rows.map((r) => ({
      paymentMethod: r.paymentMethod,
      amount: Number(r.amount || 0),
      referenceNumber: r.referenceNumber.trim() || undefined,
    }))
  );
}

export function breakdownPartsToSplitRows(parts?: PaymentBreakdownPart[]): SplitPaymentRowDraft[] {
  const clean = normalizePaymentBreakdown(parts);
  if (clean.length === 0) return buildDefaultSplitRows();
  const mapped = clean.map((p) => ({
    id: makeRowId(),
    paymentMethod: p.paymentMethod,
    amount: String(roundPKR(p.amount)),
    referenceNumber: p.referenceNumber || '',
  }));
  if (mapped.length === 1) {
    const fallbackOnline: SingleTenderMode =
      mapped[0].paymentMethod === 'Cash' ? 'Bank Transfer' : 'Cash';
    mapped.push({
      id: makeRowId(),
      paymentMethod: fallbackOnline,
      amount: '',
      referenceNumber: '',
    });
  }
  return mapped;
}

interface SplitPaymentFieldsProps {
  rows: SplitPaymentRowDraft[];
  onChange: (rows: SplitPaymentRowDraft[]) => void;
  targetTotal?: number;
  allowPartialCredit?: boolean;
  compact?: boolean;
}

export const SplitPaymentFields: React.FC<SplitPaymentFieldsProps> = ({
  rows,
  onChange,
  targetTotal = 0,
  allowPartialCredit = false,
  compact = false,
}) => {
  const safeTarget = Math.max(0, roundPKR(targetTotal));
  const rowTotals = rows.map((r) => Math.max(0, roundPKR(Number(r.amount || 0))));
  const splitSum = rowTotals.reduce((s, a) => s + a, 0);
  const cashSum = rows.reduce(
    (s, r, idx) => (r.paymentMethod === 'Cash' ? s + rowTotals[idx] : s),
    0
  );
  const onlineSum = Math.max(0, splitSum - cashSum);
  const remaining = safeTarget > 0 ? safeTarget - splitSum : 0;

  const updateRow = (id: string, patch: Partial<SplitPaymentRowDraft>) => {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    if (rows.length >= 5) return;
    const used = new Set(rows.map((r) => r.paymentMethod));
    const nextMethod =
      (['Easypaisa', 'JazzCash', 'Bank Transfer', 'Cheque', 'Cash'] as SingleTenderMode[]).find(
        (m) => !used.has(m)
      ) || 'Easypaisa';
    onChange([
      ...rows,
      {
        id: makeRowId(),
        paymentMethod: nextMethod,
        amount: remaining > 0 ? String(remaining) : '',
        referenceNumber: '',
      },
    ]);
  };

  const removeRow = (id: string) => {
    if (rows.length <= 2) return;
    onChange(rows.filter((r) => r.id !== id));
  };

  const handleHalfHalf = () => {
    if (safeTarget <= 0 || rows.length < 2) return;
    const first = Math.floor(safeTarget / 2);
    const second = safeTarget - first;
    onChange(
      rows.map((r, idx) => ({
        ...r,
        amount: idx === 0 ? String(first) : idx === 1 ? String(second) : '',
      }))
    );
  };

  const handleFillRemainingOnRow = (id: string) => {
    if (remaining <= 0) return;
    onChange(
      rows.map((r) => {
        if (r.id !== id) return r;
        const current = Math.max(0, roundPKR(Number(r.amount || 0)));
        return { ...r, amount: String(current + remaining) };
      })
    );
  };

  return (
    <div
      className={`rounded-xl border border-[#b7e4c7] bg-[#f4fbf7] ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Banknote className="w-3.5 h-3.5 text-[#15803d]" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#14532d]">
            Split Payment (Cash + Online)
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {safeTarget > 0 && rows.length >= 2 && (
            <button
              type="button"
              onClick={handleHalfHalf}
              className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#b7e4c7] text-[#15803d] hover:bg-[#ecfdf5] transition-colors cursor-pointer"
            >
              50 / 50
            </button>
          )}
          {rows.length < 5 && (
            <button
              type="button"
              onClick={addRow}
              className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#dde5dc] text-[#1b1f1c] hover:border-[#15803d] inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add Mode
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {rows.map((row) => {
          const isCash = row.paymentMethod === 'Cash';
          return (
            <div
              key={row.id}
              className="bg-white border border-[#dde5dc] rounded-lg p-2 space-y-1.5"
            >
              <div className="grid grid-cols-12 gap-1.5 items-center">
                <div className={rows.length > 2 ? 'col-span-5' : 'col-span-5'}>
                  <select
                    aria-label="Split payment mode"
                    value={row.paymentMethod}
                    onChange={(e) =>
                      updateRow(row.id, {
                        paymentMethod: e.target.value as SingleTenderMode,
                        ...(e.target.value === 'Cash' ? { referenceNumber: '' } : {}),
                      })
                    }
                    className="w-full h-9 px-2 text-xs font-semibold text-[#1b1f1c] bg-[#f7f8f4] border border-[#dde5dc] rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {SINGLE_TENDER_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m === 'Cash' ? 'Cash (Counter)' : m}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className={
                    rows.length > 2 ? 'col-span-6 relative' : 'col-span-7 relative'
                  }
                >
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-[#6b7280] pointer-events-none">
                    Rs.
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={MAX_SAFE_PKR * 10}
                    onKeyDown={blockInvalidNumericKeys}
                    value={row.amount}
                    onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                    placeholder="0"
                    className="w-full h-9 pl-7 pr-2 text-right font-mono font-bold text-xs sm:text-sm text-[#1b1f1c] bg-[#f7f8f4] border border-[#dde5dc] rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary tabular-nums"
                  />
                </div>

                {rows.length > 2 && (
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeRow(row.id)}
                      className="p-1.5 text-[#9ca3af] hover:text-[#dc2626] rounded cursor-pointer"
                      aria-label="Remove split mode"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {!isCash ? (
                  <div className="flex-1 min-w-[140px] flex items-center gap-1.5">
                    <Building2 className="w-3 h-3 text-[#6b7280] shrink-0" />
                    <input
                      type="text"
                      maxLength={80}
                      value={row.referenceNumber}
                      onChange={(e) => updateRow(row.id, { referenceNumber: e.target.value })}
                      placeholder="TID / Bank Ref # (optional)"
                      className="w-full h-7 px-2 text-[11px] bg-[#f7f8f4] border border-[#dde5dc] rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                ) : (
                  <span className="text-[10px] font-medium text-[#6b7280]">
                    Physical Cash in Counter Drawer
                  </span>
                )}

                {safeTarget > 0 && remaining > 0 && (
                  <button
                    type="button"
                    onClick={() => handleFillRemainingOnRow(row.id)}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] hover:bg-[#d1fae5] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    + Remaining (Rs. {remaining.toLocaleString()})
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary Footer */}
      <div className="pt-1 border-t border-[#b7e4c7]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-[#4b5563]">
          <span>
            Cash: <strong className="font-mono text-[#1b1f1c]">Rs. {cashSum.toLocaleString()}</strong>
          </span>
          <span>·</span>
          <span>
            Online: <strong className="font-mono text-[#1d4ed8]">Rs. {onlineSum.toLocaleString()}</strong>
          </span>
        </div>
        <div className="font-mono font-bold text-[#14532d]">
          Total Split: Rs. {splitSum.toLocaleString()}
          {safeTarget > 0 && (
            <span className="ml-1.5">
              {remaining === 0 ? (
                <span className="text-[#16a34a]">(Matched)</span>
              ) : remaining > 0 ? (
                <span className="text-[#d97706]">
                  ({allowPartialCredit ? 'Baqi' : 'Short'}: Rs. {remaining.toLocaleString()})
                </span>
              ) : (
                <span className="text-[#1d4ed8]">
                  ({allowPartialCredit ? 'Change' : 'Over'}: Rs. {Math.abs(remaining).toLocaleString()})
                </span>
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
