import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { AlertTriangle, Trash2 } from '../icons';

interface VoidCartConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmVoid: (reason: string) => void;
  itemCount: number;
  totalAmount: number;
}

const PRESET_REASONS = [
  'Customer cancelled order / walked out',
  'Pricing or wholesale discount dispute',
  'Wrong items / SKUs scanned into cart',
  'Testing / Operator training session',
  'Payment declined / Cash shortage',
  'Other administrative reason',
];

export const VoidCartConfirmModal: React.FC<VoidCartConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirmVoid,
  itemCount,
  totalAmount,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<string>(PRESET_REASONS[0]);
  const [customNote, setCustomNote] = useState<string>('');

  const handleConfirm = () => {
    const finalReason = customNote.trim()
      ? `${selectedPreset} - ${customNote.trim()}`
      : selectedPreset;
    onConfirmVoid(finalReason);
    setCustomNote('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Confirm Void / Clear Entire Cart"
      maxWidth="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Keep Order Active
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleConfirm}
            leftIcon={<Trash2 className="w-4 h-4" />}
          >
            Void & Clear Cart
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="p-3 bg-[#fef2f2] border border-[#fecaca] rounded-xl flex items-start gap-2.5 text-[#991b1b]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#dc2626]" />
          <div>
            <p className="font-bold">
              Are you sure you want to void this cart ({itemCount} items, Rs. {totalAmount.toLocaleString()})?
            </p>
            <p className="mt-0.5 text-[11px] text-[#7f1d1d]">
              This action is logged to the system audit trail with your operator timestamp.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold text-[#4b5563] uppercase">
            Select Void Reason <span className="text-[#dc2626]">*</span>
          </label>
          <div className="space-y-1">
            {PRESET_REASONS.map((reason) => (
              <label
                key={reason}
                className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                  selectedPreset === reason
                    ? 'bg-primary-light/40 border-primary font-semibold text-[#1b1f1c]'
                    : 'bg-white border-[#dde5dc] text-[#4b5563] hover:bg-[#f9fafb]'
                }`}
              >
                <input
                  type="radio"
                  name="void-reason"
                  checked={selectedPreset === reason}
                  onChange={() => setSelectedPreset(reason)}
                  className="text-primary focus:ring-primary"
                />
                <span>{reason}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-[#4b5563]">
            Additional Operator Notes (Optional)
          </label>
          <textarea
            rows={2}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="Add any specific context for store owner audit..."
            className="w-full text-xs p-2 bg-white border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-1 focus:ring-primary resize-none"
          />
        </div>
      </div>
    </Modal>
  );
};
