import React from 'react';
import { AlertCircle } from '../../icons';
import { AlertBanner, Button, Input, Modal } from '../../ui';

interface ChangeAdminPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPw: string;
  onCurrentPwChange: (val: string) => void;
  newPw: string;
  onNewPwChange: (val: string) => void;
  confirmPw: string;
  onConfirmPwChange: (val: string) => void;
  pwError: string | null;
  savingPw: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export const ChangeAdminPasswordModal: React.FC<ChangeAdminPasswordModalProps> = ({
  isOpen,
  onClose,
  currentPw,
  onCurrentPwChange,
  newPw,
  onNewPwChange,
  confirmPw,
  onConfirmPwChange,
  pwError,
  savingPw,
  onSubmit,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Change Owner Password"
      description="Update your Owner Dashboard password. Your active session stays signed in."
      maxWidth="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="super-admin-pw-form"
            variant="primary"
            size="sm"
            isLoading={savingPw}
          >
            Update Password
          </Button>
        </>
      }
    >
      <form id="super-admin-pw-form" onSubmit={onSubmit} className="space-y-4">
        {pwError && (
          <AlertBanner variant="error" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
            <span className="font-semibold">{pwError}</span>
          </AlertBanner>
        )}
        <Input
          label="Current Password"
          labelTone="compact"
          type="password"
          required
          value={currentPw}
          onChange={(e) => onCurrentPwChange(e.target.value)}
          className="rounded-xl bg-[#f7f8f4] focus:bg-white"
        />
        <Input
          label="New Password (min 8 characters)"
          labelTone="compact"
          type="password"
          required
          minLength={8}
          value={newPw}
          onChange={(e) => onNewPwChange(e.target.value)}
          className="rounded-xl bg-[#f7f8f4] focus:bg-white"
        />
        <Input
          label="Confirm New Password"
          labelTone="compact"
          type="password"
          required
          minLength={8}
          value={confirmPw}
          onChange={(e) => onConfirmPwChange(e.target.value)}
          className="rounded-xl bg-[#f7f8f4] focus:bg-white"
        />
      </form>
    </Modal>
  );
};
