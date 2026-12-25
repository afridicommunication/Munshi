import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Minus, Plus } from '../icons';
import { useApp } from '../../context/AppContext';
import { Sale } from '../../types';
import { roundPKR } from '../../lib/financialEngine';
import type { EditablePaymentMode } from './EditPaymentModeModal';

const REFUND_MODE_OPTIONS: Array<{ value: EditablePaymentMode; label: string }> = [
  { value: 'Cash', label: 'Cash (Today\'s Drawer)' },
  { value: 'Bank Transfer', label: 'Bank Transfer' },
  { value: 'Easypaisa', label: 'Easypaisa' },
  { value: 'JazzCash', label: 'JazzCash' },
  { value: 'Cheque', label: 'Cheque' },
];

interface ReturnSaleItemsModalProps {
  isOpen: boolean;
  onClose: () => void;
  sale: Sale | null;
}

export const ReturnSaleItemsModal: React.FC<ReturnSaleItemsModalProps> = ({
  isOpen,
  onClose,
  sale,
}) => {
  const { returnSaleItems } = useApp();
  const [returnQtys, setReturnQtys] = useState<Record<string, number>>({});
  const [refundMethod, setRefundMethod] = useState<EditablePaymentMode>('Cash');
  const [refundReference, setRefundReference] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !sale) return;
    setReturnQtys({});
    setRefundMethod('Cash');
    setRefundReference('');
    setReason('');
    setError('');
  }, [isOpen, sale?.id]);

  const preview = useMemo(() => {
    if (!sale) {
      return {
        selectedCount: 0,
        allReturned: false,
        newSubtotal: 0,
        newTotal: 0,
        returnCredit: 0,
        refundAmount: 0,
        dueReduced: 0,
      };
    }

    let selectedCount = 0;
    let totalRemaining = 0;
    let newSubtotal = 0;

    for (const item of sale.items) {
      const retQty = Math.min(item.quantity, Math.max(0, returnQtys[item.id] || 0));
      const remQty = item.quantity - retQty;
      selectedCount += retQty;
      totalRemaining += remQty;
      if (remQty > 0) {
        const ratio = remQty / item.quantity;
        newSubtotal += roundPKR(item.lineTotal * ratio);
      }
    }

    const nextDiscount = Math.min(sale.discount || 0, newSubtotal);
    const newTotal = totalRemaining === 0 ? 0 : Math.max(0, roundPKR(newSubtotal - nextDiscount));
    const returnCredit = Math.max(0, roundPKR(sale.total - newTotal));
    const refundAmount = Math.max(0, roundPKR(sale.amountPaid - newTotal));
    const dueReduced = Math.max(0, roundPKR(returnCredit - refundAmount));

    return {
      selectedCount,
      allReturned: selectedCount > 0 && totalRemaining === 0,
      newSubtotal,
      newTotal,
      returnCredit,
      refundAmount,
      dueReduced,
    };
  }, [sale, returnQtys]);

  if (!sale) return null;

  const setItemReturnQty = (itemId: string, maxQty: number, nextVal: number) => {
    const clamped = Math.min(maxQty, Math.max(0, Math.floor(nextVal) || 0));
    setReturnQtys((prev) => ({ ...prev, [itemId]: clamped }));
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const returns = sale.items
      .map((item) => ({
        saleItemId: item.id,
        returnQuantity: Math.min(item.quantity, Math.max(0, returnQtys[item.id] || 0)),
      }))
      .filter((r) => r.returnQuantity > 0);

    if (returns.length === 0) {
      setError('Select at least one item quantity to return.');
      return;
    }

    const res = returnSaleItems({
      saleId: sale.id,
      returns,
      reason: reason.trim() || undefined,
      refundMethod,
      refundReference: refundMethod === 'Cash' ? undefined : refundReference.trim() || undefined,
    });
    if (!res.success) {
      setError(res.error || 'Could not process return.');
      return;
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Return Items · ${sale.invoiceNumber}`}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-xs font-semibold text-[#dc2626]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between p-3 rounded-xl bg-[#f7f9f5] border border-[#dde5dc] text-xs">
          <div>
            <div className="font-bold text-[#1b1f1c]">{sale.customerName || sale.dealerName}</div>
            <div className="text-[#6b7280] font-mono mt-0.5">{sale.createdAt}</div>
          </div>
          <div className="text-right font-mono">
            <div className="font-bold text-[#1b1f1c]">Rs. {sale.total.toLocaleString()}</div>
            <div className="text-[11px] text-[#6b7280]">
              Paid: Rs. {sale.amountPaid.toLocaleString()} · Due: Rs. {sale.outstandingAmount.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
          {sale.items.map((item) => {
            const retQty = returnQtys[item.id] || 0;
            const unitRate = item.quantity > 0 ? roundPKR(item.lineTotal / item.quantity) : item.unitPrice;
            const isSerialized = Boolean(item.mobileUnitIds && item.mobileUnitIds.length > 0);
            const firstImei = item.imeis?.[0]?.imei;

            return (
              <div
                key={item.id}
                className={`p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                  retQty > 0
                    ? 'bg-[#fffbeb] border-[#fcd34d]'
                    : 'bg-white border-[#dde5dc]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-xs text-[#1b1f1c] truncate">
                    {item.productName}
                  </div>
                  <div className="text-[11px] text-[#6b7280] font-mono mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>Sold: {item.quantity}</span>
                    <span>·</span>
                    <span>Rs. {unitRate.toLocaleString()} / pc</span>
                    {isSerialized && firstImei && (
                      <>
                        <span>·</span>
                        <span>IMEI {firstImei}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={retQty <= 0}
                    onClick={() => setItemReturnQty(item.id, item.quantity, retQty - 1)}
                    aria-label={`Decrease return for ${item.productName}`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </Button>
                  <input
                    type="number"
                    min={0}
                    max={item.quantity}
                    value={retQty}
                    onChange={(e) => setItemReturnQty(item.id, item.quantity, Number(e.target.value))}
                    className="w-12 h-8 text-center font-mono text-xs font-bold border border-[#dde5dc] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={retQty >= item.quantity}
                    onClick={() => setItemReturnQty(item.id, item.quantity, retQty + 1)}
                    aria-label={`Increase return for ${item.productName}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                  {retQty < item.quantity ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setItemReturnQty(item.id, item.quantity, item.quantity)}
                    >
                      All
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setItemReturnQty(item.id, item.quantity, 0)}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {preview.selectedCount > 0 && (
          <div className="p-3 rounded-xl bg-[#f7f9f5] border border-[#dde5dc] space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#6b7280]">Return Value ({preview.selectedCount} pcs)</span>
              <span className="font-mono font-bold text-[#dc2626]">
                -Rs. {preview.returnCredit.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6b7280]">New Bill Total</span>
              <span className="font-mono font-bold text-[#1b1f1c]">
                Rs. {preview.newTotal.toLocaleString()}
              </span>
            </div>
            {preview.dueReduced > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-[#6b7280]">Due Reduced</span>
                <span className="font-mono font-semibold text-[#16a34a]">
                  Rs. {preview.dueReduced.toLocaleString()}
                </span>
              </div>
            )}
            {preview.refundAmount > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-[#6b7280]">
                  {refundMethod === 'Cash'
                    ? "Refund (Today's Cash Drawer)"
                    : `Refund (Today's ${refundMethod})`}
                </span>
                <span className="font-mono font-bold text-[#d97706]">
                  -Rs. {preview.refundAmount.toLocaleString()}
                </span>
              </div>
            )}
            {preview.allReturned && (
              <div className="pt-1 text-[11px] font-semibold text-[#d97706]">
                All items selected — saving will cancel the full bill and restore all stock.
              </div>
            )}
          </div>
        )}

        {preview.refundAmount > 0 && !preview.allReturned && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Refund Mode"
              searchable={false}
              value={refundMethod}
              onChange={(e) => setRefundMethod(e.target.value as EditablePaymentMode)}
              options={REFUND_MODE_OPTIONS}
            />
            {refundMethod !== 'Cash' && (
              <Input
                label="Refund Ref # (Optional)"
                value={refundReference}
                onChange={(e) => setRefundReference(e.target.value)}
                placeholder="e.g. TXN-12345"
              />
            )}
          </div>
        )}

        <Input
          label="Reason (Optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Defective pieces / customer returned 3 pcs"
        />

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={preview.selectedCount === 0}
          >
            {preview.allReturned ? 'Cancel Full Bill' : 'Save Return'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
