
import React, { useState, useEffect } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';
import { Dealer } from '../../types';

export interface AddEditDealerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dealer?: Dealer | null;
  defaultAccountType?: Dealer['accountType'];
}

export const AddEditDealerDrawer: React.FC<AddEditDealerDrawerProps> = ({
  isOpen,
  onClose,
  dealer,
  defaultAccountType = 'customer',
}) => {
  const { addDealer, updateDealer, currentUser } = useApp();

  const [businessName, setBusinessName] = useState('');
  const [accountType, setAccountType] = useState<NonNullable<Dealer['accountType']>>(
    defaultAccountType || 'customer'
  );
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (dealer) {
      setBusinessName(dealer.businessName);
      setAccountType(dealer.accountType || 'customer');
      setContactPerson(dealer.contactPerson);
      setPhone(dealer.phone);
      setWhatsapp(dealer.whatsapp);
      setAddress(dealer.address);
      setCity(dealer.city);
      setCreditLimit(dealer.creditLimit ? String(dealer.creditLimit) : '');
      setStatus(dealer.status);
      setNotes(dealer.notes);
    } else {
      setBusinessName('');
      setAccountType(defaultAccountType || 'customer');
      setContactPerson('');
      setPhone('');
      setWhatsapp('');
      setAddress('');
      setCity('');
      setCreditLimit('');
      setStatus('active');
      setNotes('');
    }
    setErrors({});
  }, [dealer, isOpen, defaultAccountType]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!businessName.trim()) errs.businessName = 'Business / shop name is required.';
    if (!phone.trim()) errs.phone = 'Phone number is required.';

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setIsLoading(true);
    const limitNum = parseFloat(creditLimit) || 0;

    if (dealer) {
      updateDealer(dealer.id, {
        businessName: businessName.trim(),
        accountType,
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        address: address.trim(),
        city: city.trim(),
        creditLimit: currentUser.role === 'sales_worker' ? dealer.creditLimit : limitNum,
        status,
        notes: notes.trim(),
      });
    } else {
      addDealer({
        businessName: businessName.trim(),
        accountType,
        contactPerson: contactPerson.trim() || businessName.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        address: address.trim(),
        city: city.trim(),
        creditLimit: limitNum,
        status,
        notes: notes.trim(),
      });
    }

    setIsLoading(false);
    onClose();
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={dealer ? `Edit Account: ${dealer.businessName}` : 'Add Dealer / Shop Account'}
      subtitle="Manage wholesale buyer, supplier shop (where you owe balance), or both"
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} isLoading={isLoading}>
            {dealer ? 'Save Changes' : 'Create Account'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5563]">
            Account Type
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'customer', label: 'Customer', sub: 'Buys from us' },
                { value: 'supplier', label: 'Supplier / Shop', sub: 'We take stock / owe' },
                { value: 'both', label: 'Both', sub: 'Buy & sell khata' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setAccountType(opt.value)}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${accountType === opt.value
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'border-[#dde5dc] bg-[#f7f8f4] hover:bg-white'
                  }`}
              >
                <div className="text-xs font-bold text-[#1b1f1c]">{opt.label}</div>
                <div className="text-[10px] text-[#6b7280]">{opt.sub}</div>
              </button>
            ))}
          </div>
        </div>

        <Input
          label="Business / Shop Name"
          requiredIndicator
          value={businessName}
          onChange={(e) => {
            setBusinessName(e.target.value);
            if (errors.businessName) setErrors((prev) => ({ ...prev, businessName: '' }));
          }}
          placeholder="e.g. Ahmed Mobile Traders"
          error={errors.businessName}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Contact Person / Owner"
            value={contactPerson}
            onChange={(e) => {
              setContactPerson(e.target.value);
              if (errors.contactPerson) setErrors((prev) => ({ ...prev, contactPerson: '' }));
            }}
            placeholder="e.g. Ahmed Khan (optional)"
            error={errors.contactPerson}
          />
          <Input
            label="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Karachi, Lahore, Rawalpindi"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Phone Number"
            requiredIndicator
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
            }}
            placeholder="0300-1234567"
            error={errors.phone}
          />
          <Input
            label="WhatsApp Number"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="0300-1234567"
            helperText="Used for automated invoice sharing"
          />
        </div>

        <Input
          label="Shop / Market Address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="e.g. Shop #G-14, Star City Mall, Saddar"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Credit Limit (PKR)"
            type="number"
            value={creditLimit}
            onChange={(e) => setCreditLimit(e.target.value)}
            placeholder="e.g. 100000 (0 for none)"
            disabled={currentUser.role === 'sales_worker'}
            helperText={currentUser.role === 'sales_worker' ? 'Credit limit can only be set by Owner/Manager' : 'Maximum allowable receivable balance (optional)'}
          />
          <Select
            label="Account Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
          >
            <option value="active">Active (Can place orders)</option>
            <option value="inactive">Inactive (Blocked)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5563]">
            Internal Notes / Payment Terms
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Requires 50% advance for outstation shipments, settles every 15 days."
            className="w-full p-3 text-sm border border-[#dde5dc] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          />
        </div>
      </form>
    </Drawer>
  );
};
