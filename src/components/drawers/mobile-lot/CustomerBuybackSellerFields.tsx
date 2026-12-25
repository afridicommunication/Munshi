import React from 'react';
import { Plus } from '../../icons';
import { Input, Select } from '../../ui';
import { formatCnic } from '../../../lib/hardening';
import { Dealer } from '../../../types';

interface CustomerBuybackSellerFieldsProps {
  supplierDealerId: string;
  onSelectDealer: (id: string) => void;
  supplierAccounts: Dealer[];
  sellerName: string;
  onSellerNameChange: (val: string) => void;
  sellerCnic: string;
  onSellerCnicChange: (val: string) => void;
  sellerPhone: string;
  onSellerPhoneChange: (val: string) => void;
  isCplcClear: boolean;
  onIsCplcClearChange: (checked: boolean) => void;
  onOpenQuickAddDealer: () => void;
}

export const CustomerBuybackSellerFields: React.FC<CustomerBuybackSellerFieldsProps> = ({
  supplierDealerId,
  onSelectDealer,
  supplierAccounts,
  sellerName,
  onSellerNameChange,
  sellerCnic,
  onSellerCnicChange,
  sellerPhone,
  onSellerPhoneChange,
  isCplcClear,
  onIsCplcClearChange,
  onOpenQuickAddDealer,
}) => {
  return (
    <div className="pt-3 border-t border-[#dde5dc] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#1b1f1c]">Seller / Supplier Shop</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenQuickAddDealer}
            className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            New Shop
          </button>
          <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-[#4b5563]">
            <input
              type="checkbox"
              checked={isCplcClear}
              onChange={(e) => onIsCplcClearChange(e.target.checked)}
              className="w-4 h-4 text-primary rounded border-[#dde5dc] focus:ring-primary/30 cursor-pointer"
            />
            <span>CPLC Check</span>
          </label>
        </div>
      </div>

      <Select
        label="Link Shop / Dealer (Optional — updates Payable Balance)"
        selectSize="sm"
        searchable
        searchPlaceholder="Search shop or phone..."
        value={supplierDealerId}
        onChange={(e) => onSelectDealer(e.target.value)}
        options={[
          { value: '', label: 'Walk-in Customer / No Linked Dealer' },
          ...supplierAccounts.map((d) => ({
            value: d.id,
            label: `${d.businessName}${d.phone ? ` (${d.phone})` : ''}`,
          })),
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input
          label="Name"
          requiredIndicator
          inputSize="sm"
          labelTone="compact"
          value={sellerName}
          onChange={(e) => onSellerNameChange(e.target.value)}
          placeholder="Customer name"
        />
        <Input
          label="CNIC"
          inputSize="sm"
          labelTone="compact"
          value={sellerCnic}
          onChange={(e) => onSellerCnicChange(formatCnic(e.target.value))}
          placeholder="42101-XXXXXXX-X"
          maxLength={15}
          className="font-mono"
        />
        <Input
          label="Phone"
          inputSize="sm"
          labelTone="compact"
          value={sellerPhone}
          onChange={(e) => onSellerPhoneChange(e.target.value)}
          placeholder="0300-1234567"
          className="font-mono"
        />
      </div>
    </div>
  );
};
