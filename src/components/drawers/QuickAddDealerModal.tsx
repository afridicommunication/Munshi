import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';
import { Dealer } from '../../types';
import { useSubmitLock } from '../../hooks/useHardening';
import { blockInvalidNumericKeys, MAX_SAFE_PKR, sanitizeMoneyInput } from '../../lib/hardening';

export interface QuickAddDealerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDealerCreated?: (dealer: Dealer) => void;
  defaultAccountType?: Dealer['accountType'];
}

export const QuickAddDealerModal: React.FC<QuickAddDealerModalProps> = ({
  isOpen,
  onClose,
  onDealerCreated,
  defaultAccountType = 'customer',
}) => {
  const { addDealer } = useApp();
  const { isLocked, runLocked } = useSubmitLock(500);
  const [businessName, setBusinessName] = useState('');
  const [accountType, setAccountType] = useState<NonNullable<Dealer['accountType']>>(
    defaultAccountType || 'customer'
  );
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setBusinessName('');
      setAccountType(defaultAccountType || 'customer');
      setContactPerson('');
      setPhone('');
      setCity('');
      setCreditLimit('');
      setError('');
    }
  }, [isOpen, defaultAccountType]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLocked(() => {
      if (!businessName.trim() || !phone.trim()) {
        setError('Business / shop name and phone are required.');
        return;
      }

      const res = addDealer({
        businessName: businessName.trim().slice(0, 140),
        accountType,
        contactPerson: contactPerson.trim().slice(0, 100) || businessName.trim().slice(0, 100),
        phone: phone.trim().slice(0, 30),
        whatsapp: phone.trim().slice(0, 30),
        address: city.trim(),
        city: city.trim().slice(0, 60),
        creditLimit: sanitizeMoneyInput(creditLimit),
        status: 'active',
        notes: '',
      });

      if (!res.success || !res.dealer) {
        setError(res.error || 'Unable to create dealer.');
        return;
      }

      setBusinessName('');
      setContactPerson('');
      setPhone('');
      setCity('');
      setCreditLimit('');
      setError('');

      onDealerCreated?.(res.dealer);
      onClose();
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Register Dealer / Shop"
      maxWidth="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isLocked}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} isLoading={isLocked}>
            Save Account
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && <div className="text-xs text-[#dc2626] font-semibold">{error}</div>}
        <Input
          label="Business / Shop Name"
          requiredIndicator
          maxLength={140}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          placeholder="e.g. Star Mobile"
        />
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#4b5563]">Account Type</label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { value: 'customer', label: 'Customer' },
                { value: 'supplier', label: 'Supplier' },
                { value: 'both', label: 'Both' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setAccountType(opt.value)}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  accountType === opt.value
                    ? 'bg-primary text-white border-primary'
                    : 'bg-[#f7f8f4] text-[#4b5563] border-[#dde5dc] hover:bg-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <Input
          label="Contact Person Name"
          maxLength={100}
          value={contactPerson}
          onChange={(e) => setContactPerson(e.target.value)}
          placeholder="e.g. Imran Ali (optional)"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Phone"
            requiredIndicator
            maxLength={30}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0300-1234567"
          />
          <Input
            label="City"
            maxLength={60}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Karachi"
          />
        </div>
        <Input
          label="Approved Credit Limit (PKR)"
          type="number"
          min={0}
          max={MAX_SAFE_PKR}
          onKeyDown={blockInvalidNumericKeys}
          value={creditLimit}
          onChange={(e) => setCreditLimit(e.target.value)}
          placeholder="Optional (e.g. 100000)"
          helperText="Maximum allowed wholesale credit balance (0 or blank for none)"
        />
      </form>
    </Modal>
  );
};
