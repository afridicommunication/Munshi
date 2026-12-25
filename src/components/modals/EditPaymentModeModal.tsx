import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';

export type EditablePaymentMode =
  | 'Cash'
  | 'Bank Transfer'
  | 'Easypaisa'
  | 'JazzCash'
  | 'Cheque';

export interface EditPaymentModeTarget {
  targetType: 'payment' | 'sale';
  id: string;
  docNumber: string;
  partyName: string;
  amount: number;
  currentMethod: string;
  currentReference?: string;
}

interface EditPaymentModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  target: EditPaymentModeTarget | null;
}

const MODE_OPTIONS: Array<{ value: EditablePaymentMode; label: string }> = [
  { value: 'Cash', label: 'Cash' },
  { value: 'Bank Transfer', label: 'Bank Transfer' },
  { value: 'Easypaisa', label: 'Easypaisa' },
  { value: 'JazzCash', label: 'JazzCash' },
  { value: 'Cheque', label: 'Cheque' },
];

const toEditableMode = (method: string): EditablePaymentMode => {
  if (
    method === 'Cash' ||
    method === 'Bank Transfer' ||
    method === 'Easypaisa' ||
    method === 'JazzCash' ||
    method === 'Cheque'
  ) {
    return method;
  }
  return 'Cash';
};

export const EditPaymentModeModal: React.FC<EditPaymentModeModalProps> = ({
  isOpen,
  onClose,
  target,
}) => {
  const { updateTransactionPaymentMethod } = useApp();
  const [method, setMethod] = useState<EditablePaymentMode>('Bank Transfer');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target || !isOpen) return;
    setMethod(toEditableMode(target.currentMethod));
    setReferenceNumber(target.currentReference || '');
    setError('');
  }, [target, isOpen]);

  if (!target) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateTransactionPaymentMethod({
      targetType: target.targetType,
      id: target.id,
      paymentMethod: method,
      referenceNumber: method === 'Cash' ? '' : referenceNumber,
    });
    if (!res.success) {
      setError(res.error || 'Could not update payment mode.');
      return;
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Change Payment Mode"
      maxWidth="sm"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="p-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-xs font-semibold text-[#dc2626]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between p-3 rounded-xl bg-[#f7f9f5] border border-[#dde5dc]">
          <div className="min-w-0">
            <div className="font-mono text-xs font-bold text-[#1b1f1c]">{target.docNumber}</div>
            <div className="text-xs text-[#6b7280] truncate">{target.partyName}</div>
          </div>
          <div className="font-mono text-sm font-bold text-[#1b1f1c] shrink-0">
            Rs. {target.amount.toLocaleString()}
          </div>
        </div>

        <Select
          label="Payment Mode"
          searchable={false}
          value={method}
          onChange={(e) => setMethod(e.target.value as EditablePaymentMode)}
          options={MODE_OPTIONS}
        />

        {method !== 'Cash' && (
          <Input
            label="Reference # (Optional)"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            placeholder="e.g. TXN-12345"
          />
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Save Change
          </Button>
        </div>
      </form>
    </Modal>
  );
};
