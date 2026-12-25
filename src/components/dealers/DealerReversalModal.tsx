import React, { useEffect, useState } from 'react';
import { AlertBanner, Button, Modal, Textarea } from '../ui';
import { DealerLoan, SupplierPayment, SupplierPurchase } from '../../types';

export type DealerReversalTarget =
  | { kind: 'purchase'; item: SupplierPurchase }
  | { kind: 'supplierPayment'; item: SupplierPayment }
  | { kind: 'loan'; item: DealerLoan };

interface DealerReversalModalProps {
  target: DealerReversalTarget | null;
  dealerName: string;
  onClose: () => void;
  onConfirm: (target: DealerReversalTarget, reason: string) => { success: boolean; error?: string };
}

const REVERSAL_META: Record<
  DealerReversalTarget['kind'],
  {
    fallbackTitle: string;
    buttonLabel: string;
    fallbackError: string;
    getTitle: (target: any) => string;
    getAmount: (target: any) => number;
    getImpactMessage: (amount: number, dealerName: string) => React.ReactNode;
  }
> = {
  purchase: {
    fallbackTitle: 'Reverse Purchase',
    buttonLabel: 'Reverse Purchase',
    fallbackError: 'Unable to reverse purchase.',
    getTitle: (t) => `Reverse ${t.item.purchaseNumber}`,
    getAmount: (t) => t.item.totalAmount,
    getImpactMessage: (amount, dealerName) => (
      <>
        Removes <strong className="font-mono">Rs. {amount.toLocaleString()}</strong> purchase bill from{' '}
        <strong>{dealerName}</strong> payable balance.
      </>
    ),
  },
  supplierPayment: {
    fallbackTitle: 'Reverse Supplier Payment',
    buttonLabel: 'Reverse Payment',
    fallbackError: 'Unable to reverse supplier payment.',
    getTitle: (t) => `Reverse ${t.item.paymentNumber}`,
    getAmount: (t) => t.item.amount,
    getImpactMessage: (amount, dealerName) => (
      <>
        Restores <strong className="font-mono">Rs. {amount.toLocaleString()}</strong> to{' '}
        <strong>{dealerName}</strong> payable balance.
      </>
    ),
  },
  loan: {
    fallbackTitle: 'Reverse Loan',
    buttonLabel: 'Reverse Loan',
    fallbackError: 'Unable to reverse loan.',
    getTitle: (t) => `Reverse ${t.item.loanNumber}`,
    getAmount: (t) => t.item.amount,
    getImpactMessage: (amount, dealerName) => (
      <>
        Deducts <strong className="font-mono">Rs. {amount.toLocaleString()}</strong> from{' '}
        <strong>{dealerName}</strong>.
      </>
    ),
  },
};

export const DealerReversalModal: React.FC<DealerReversalModalProps> = ({
  target,
  dealerName,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setReason('');
    setError('');
  }, [target]);

  const meta = target ? REVERSAL_META[target.kind] : REVERSAL_META.loan;

  const handleSubmit = () => {
    if (!target) return;
    const res = onConfirm(target, reason);
    if (res.success) {
      onClose();
    } else {
      setError(res.error || meta.fallbackError);
    }
  };

  return (
    <Modal
      isOpen={!!target}
      onClose={onClose}
      title={target ? meta.getTitle(target) : meta.fallbackTitle}
      maxWidth="md"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={handleSubmit}>
            {meta.buttonLabel}
          </Button>
        </div>
      }
    >
      {target && (
        <div className="space-y-4">
          <AlertBanner variant="error">
            {meta.getImpactMessage(meta.getAmount(target), dealerName)}
          </AlertBanner>
          <Textarea
            label="Reason"
            requiredIndicator
            value={reason}
            error={error || undefined}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
            placeholder="Reason..."
          />
        </div>
      )}
    </Modal>
  );
};
