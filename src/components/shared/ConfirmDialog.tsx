import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { AlertTriangle } from '../icons';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'destructive';
  requireReason?: boolean;
  reasonPlaceholder?: string;
  isLoading?: boolean;
  showWarningBanner?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  requireReason = false,
  reasonPlaceholder = 'Please explain the reason for this action (min 5 characters)...',
  isLoading = false,
  showWarningBanner = false,
  maxWidth = 'sm',
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleConfirm = () => {
    if (requireReason) {
      if (!reason || reason.trim().length < 5) {
        setError('A valid reason (minimum 5 characters) is mandatory.');
        return;
      }
    }
    setError('');
    onConfirm(reason);
  };

  const handleClose = () => {
    setReason('');
    setError('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      maxWidth={maxWidth}
      footer={
        <>
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            variant={confirmVariant}
            onClick={handleConfirm}
            isLoading={isLoading}
            disabled={requireReason && reason.trim().length < 5}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {showWarningBanner ? (
          <div className="flex items-start gap-3 p-3.5 bg-[#fff8e8] border border-[#fde68a] rounded-lg text-[#92400e]">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm font-medium leading-relaxed">{message}</p>
          </div>
        ) : (
          <p className="text-sm text-[#374151] leading-relaxed">{message}</p>
        )}

        {requireReason && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#4b5563]">
              Audit Reason <span className="text-[#dc2626]">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder={reasonPlaceholder}
              className="w-full p-3 text-sm border border-[#dde5dc] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary resize-none"
            />
            {error && <p className="text-xs text-[#dc2626] font-medium">{error}</p>}
          </div>
        )}
      </div>
    </Modal>
  );
};
