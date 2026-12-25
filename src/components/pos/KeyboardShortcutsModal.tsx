import React from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Keyboard } from '../icons';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({ isOpen, onClose }) => {
  const shortcuts = [
    { key: 'F2 or /', desc: 'Focus Scanner / Search Bar (IMEI, Model, Accessory)', category: 'Search & Scanning' },
    { key: 'Alt + C', desc: 'Open Live Camera QR & Barcode Scanner', category: 'Search & Scanning' },
    { key: 'USB Scan', desc: 'USB barcode/IMEI scanner adds item directly from anywhere', category: 'Search & Scanning' },
    { key: 'F6', desc: 'Park Current Bill (Hold for rush-hour customer)', category: 'Cart Actions' },
    { key: 'F4 or Alt + P', desc: 'Focus Cash Received input', category: 'Checkout & Tender' },
    { key: 'F8 or Alt + V', desc: 'Clear / Void active bill', category: 'Cart Actions' },
    { key: 'F10', desc: 'Cash & Print (or Save Baqi if Baqi/Credit is active)', category: 'Checkout & Tender' },
    { key: 'Ctrl + Enter', desc: 'Save Bill (Cash or Baqi) & Print Receipt', category: 'Checkout & Tender' },
    { key: 'Esc', desc: 'Close modal or clear search box', category: 'Navigation' },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="POS Keyboard & Hardware Scanner Shortcuts"
      maxWidth="md"
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="p-3 bg-primary-light border border-primary-border rounded-xl flex items-start gap-2.5 text-[#1b1f1c]">
          <Keyboard className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>100% Keyboard & Scanner First:</strong> You can complete an entire multi-item wholesale transaction in under 10 seconds without ever touching the mouse.
          </p>
        </div>

        <div className="divide-y divide-[#dde5dc]">
          {shortcuts.map((s, idx) => (
            <div key={idx} className="py-2 flex items-center justify-between gap-4">
              <span className="text-[#374151] font-medium">{s.desc}</span>
              <kbd className="px-2 py-1 bg-[#f2f5ef] border border-[#cbd5e1] rounded-md font-mono font-bold text-[11px] text-[#1b1f1c] shadow-2xs whitespace-nowrap">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};
