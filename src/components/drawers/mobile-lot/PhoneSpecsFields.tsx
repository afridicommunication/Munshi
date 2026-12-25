import React from 'react';
import { Plus, Store } from '../../icons';
import { FormField, Input, Select } from '../../ui';
import { PTA_OPTIONS } from '../../../constants';
import { MOBILE_PHONE_TYPE_OPTIONS } from '../../../lib/mobileHelpers';
import { Dealer, MobilePhoneType, Product, PtaStatus, Shelf } from '../../../types';

interface PhoneSpecsFieldsProps {
  mode: 'wholesale_lot' | 'customer_purchase';
  isEditMode: boolean;
  sectionTitle: string;
  phoneType: MobilePhoneType;
  onPhoneTypeChange: (next: MobilePhoneType) => void;
  allBrandChoices: string[];
  brandName: string;
  onBrandNameChange: (val: string) => void;
  isCustomBrandMode: boolean;
  onCustomBrandModeChange: (custom: boolean) => void;
  selectedModelKey: string;
  onModelSelect: (key: string) => void;
  serializedProducts: Product[];
  customModelName: string;
  onCustomModelNameChange: (val: string) => void;
  lotNumber: string;
  onLotNumberChange: (val: string) => void;
  ram: string;
  onRamChange: (val: string) => void;
  ramChoiceOptions: string[];
  storage: string;
  onStorageChange: (val: string) => void;
  storageChoiceOptions: string[];
  color: string;
  onColorChange: (val: string) => void;
  batteryHealth: string;
  onBatteryHealthChange: (val: string) => void;
  ptaStatus: PtaStatus;
  onPtaStatusChange: (val: PtaStatus) => void;
  racksEnabled: boolean;
  shelfId: string;
  onShelfIdChange: (val: string) => void;
  shelves: Shelf[];
  supplierAccounts: Dealer[];
  supplierDealerId: string;
  onSelectDealer: (id: string) => void;
  onOpenQuickAddDealer: () => void;
  supplier: string;
  onSupplierChange: (val: string) => void;
  supplierPhone: string;
  onSupplierPhoneChange: (val: string) => void;
  purchaseCost: string;
  onPurchaseCostChange: (val: string) => void;
  sellingPrice: string;
  onSellingPriceChange: (val: string) => void;
  conditionNotes: string;
  onConditionNotesChange: (val: string) => void;
  hidePurchaseCost?: boolean;
  payableKhataSlot?: React.ReactNode;
}

export const PhoneSpecsFields: React.FC<PhoneSpecsFieldsProps> = ({
  mode,
  isEditMode,
  sectionTitle,
  phoneType,
  onPhoneTypeChange,
  allBrandChoices,
  brandName,
  onBrandNameChange,
  isCustomBrandMode,
  onCustomBrandModeChange,
  selectedModelKey,
  onModelSelect,
  serializedProducts,
  customModelName,
  onCustomModelNameChange,
  lotNumber,
  onLotNumberChange,
  ram,
  onRamChange,
  ramChoiceOptions,
  storage,
  onStorageChange,
  storageChoiceOptions,
  color,
  onColorChange,
  batteryHealth,
  onBatteryHealthChange,
  ptaStatus,
  onPtaStatusChange,
  racksEnabled,
  shelfId,
  onShelfIdChange,
  shelves,
  supplierAccounts,
  supplierDealerId,
  onSelectDealer,
  onOpenQuickAddDealer,
  supplier,
  onSupplierChange,
  supplierPhone,
  onSupplierPhoneChange,
  purchaseCost,
  onPurchaseCostChange,
  sellingPrice,
  onSellingPriceChange,
  conditionNotes,
  onConditionNotesChange,
  hidePurchaseCost = false,
  payableKhataSlot,
}) => {
  const isWholesale = mode === 'wholesale_lot';
  const showNotes = !isWholesale || isEditMode;

  return (
    <div className="pt-3 border-t border-[#dde5dc] space-y-3">
      <div className="text-xs font-bold text-[#1b1f1c]">{sectionTitle}</div>

      <div className="grid grid-cols-3 gap-1.5">
        {MOBILE_PHONE_TYPE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onPhoneTypeChange(opt.value)}
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              phoneType === opt.value
                ? 'bg-primary text-white border-primary'
                : 'bg-[#f7f8f4] text-[#4b5563] border-[#dde5dc] hover:bg-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className={isWholesale ? '' : 'col-span-2 sm:col-span-1'}>
          <Select
            label="Brand"
            selectSize="sm"
            searchable
            searchPlaceholder="Search brands..."
            value={isCustomBrandMode ? '__other__' : brandName}
            onChange={(e) => {
              if (e.target.value === '__other__') {
                onCustomBrandModeChange(true);
                onBrandNameChange('');
              } else {
                onCustomBrandModeChange(false);
                onBrandNameChange(e.target.value);
              }
            }}
            options={[
              { value: '', label: 'Select brand...' },
              ...allBrandChoices.map((b) => ({ value: b, label: b })),
              { value: '__other__', label: '+ Custom Brand' },
            ]}
          />
        </div>

        {isCustomBrandMode && (
          <Input
            label={isWholesale ? 'Custom Brand' : 'Brand Name'}
            inputSize="sm"
            labelTone="compact"
            value={brandName}
            onChange={(e) => onBrandNameChange(e.target.value)}
            placeholder={isWholesale ? 'e.g. Nokia, Infinix...' : 'e.g. Nokia, Tecno...'}
          />
        )}

        <div className={isWholesale ? (isCustomBrandMode ? 'col-span-2 sm:col-span-1' : 'col-span-1') : (isCustomBrandMode ? 'col-span-2 sm:col-span-1' : 'col-span-2')}>
          <Select
            label="Model"
            selectSize="sm"
            searchable
            searchPlaceholder="Search phone models..."
            value={selectedModelKey}
            onChange={(e) => onModelSelect(e.target.value)}
            options={[
              { value: '__custom__', label: isWholesale ? '+ Enter Model Name' : '+ Enter New / Custom Model' },
              ...serializedProducts.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
        </div>

        {isWholesale && (
          <Input
            label="Lot #"
            inputSize="sm"
            labelTone="compact"
            value={lotNumber}
            onChange={(e) => onLotNumberChange(e.target.value)}
            placeholder="Optional (auto if blank)"
            className="font-mono"
          />
        )}

        {selectedModelKey === '__custom__' && (
          <div className="col-span-2 sm:col-span-3">
            <Input
              label="Model Name"
              requiredIndicator
              inputSize="sm"
              labelTone="compact"
              value={customModelName}
              onChange={(e) => onCustomModelNameChange(e.target.value)}
              placeholder={
                phoneType === 'keypad'
                  ? 'e.g. Nokia 105 / Itel 2160'
                  : phoneType === 'android'
                    ? 'e.g. Samsung Galaxy A15 / Redmi Note 13'
                    : 'e.g. iPhone 14 Pro'
              }
            />
          </div>
        )}

        <Select
          label="RAM (Optional)"
          selectSize="sm"
          searchable={false}
          value={ram}
          onChange={(e) => onRamChange(e.target.value)}
          options={[
            { value: '', label: 'Optional / None' },
            ...ramChoiceOptions.map((opt) => ({ value: opt, label: opt })),
          ]}
        />

        <Select
          label={phoneType === 'keypad' ? 'Storage (Optional)' : 'Storage'}
          selectSize="sm"
          searchable={false}
          value={storage}
          onChange={(e) => onStorageChange(e.target.value)}
          options={[
            { value: '', label: 'Optional / None' },
            ...storageChoiceOptions.map((opt) => ({ value: opt, label: opt })),
          ]}
        />

        <Input
          label="Color (Optional)"
          inputSize="sm"
          labelTone="compact"
          value={color}
          onChange={(e) => onColorChange(e.target.value)}
          placeholder="Optional"
        />

        {phoneType !== 'keypad' && (
          <Input
            label="Battery % (Optional)"
            inputSize="sm"
            labelTone="compact"
            type="number"
            min={1}
            max={100}
            value={batteryHealth}
            onChange={(e) => onBatteryHealthChange(e.target.value)}
            placeholder={
              isWholesale
                ? phoneType === 'android'
                  ? 'Optional'
                  : 'e.g. 92'
                : phoneType === 'android'
                  ? 'N/A for Android'
                  : 'Optional (e.g. 92)'
            }
            className="font-mono"
          />
        )}

        <Select
          label="PTA"
          selectSize="sm"
          searchable={false}
          value={ptaStatus}
          onChange={(e) => onPtaStatusChange(e.target.value as PtaStatus)}
          options={PTA_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
        />

        {racksEnabled && (
          <Select
            label="Shelf"
            selectSize="sm"
            searchable
            searchPlaceholder="Search racks..."
            value={shelfId}
            onChange={(e) => onShelfIdChange(e.target.value)}
            options={shelves.map((sh) => ({ value: sh.id, label: `${sh.shelfNumber} · ${sh.name}` }))}
          />
        )}

        {isWholesale && (
          <>
            <FormField
              label="Link Shop / Dealer"
              labelTone="compact"
              action={
                <button
                  type="button"
                  onClick={onOpenQuickAddDealer}
                  className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  New Shop
                </button>
              }
            >
              <Select
                selectSize="sm"
                searchable
                searchPlaceholder="Search shop..."
                value={supplierDealerId}
                onChange={(e) => onSelectDealer(e.target.value)}
                options={[
                  { value: '', label: 'Manual / Custom Supplier' },
                  ...supplierAccounts.map((d) => ({
                    value: d.id,
                    label: `${d.businessName}${d.phone ? ` (${d.phone})` : ''}`,
                  })),
                ]}
              />
            </FormField>

            <Input
              label="Supplier Name"
              inputSize="sm"
              labelTone="compact"
              value={supplier}
              onChange={(e) => onSupplierChange(e.target.value)}
              placeholder="Shop or dealer name"
            />

            <Input
              label="Supplier Phone"
              inputSize="sm"
              labelTone="compact"
              value={supplierPhone}
              onChange={(e) => onSupplierPhoneChange(e.target.value)}
              placeholder="03XX-XXXXXXX"
              className="font-mono"
            />
          </>
        )}

        {!hidePurchaseCost && (
          <Input
            label="Cost (PKR)"
            inputSize="sm"
            labelTone="compact"
            type="number"
            min={0}
            value={purchaseCost}
            onChange={(e) => onPurchaseCostChange(e.target.value)}
            placeholder={isWholesale ? 'Enter unit cost' : undefined}
            className={isWholesale ? 'font-mono' : 'font-mono font-bold'}
          />
        )}

        <Input
          label="Selling Price (PKR, Optional)"
          inputSize="sm"
          labelTone="compact"
          type="number"
          min={0}
          value={sellingPrice}
          onChange={(e) => onSellingPriceChange(e.target.value)}
          placeholder="Leave empty to set at sale"
          className={isWholesale ? 'font-mono font-bold' : 'font-mono font-bold text-primary'}
        />

        {showNotes && (
          <div className="col-span-2 sm:col-span-3">
            <Input
              label={isWholesale ? 'Notes / Condition' : 'Notes'}
              inputSize="sm"
              labelTone="compact"
              value={conditionNotes}
              onChange={(e) => onConditionNotesChange(e.target.value)}
              placeholder={isWholesale ? 'Optional inspection or condition note' : 'Optional condition or accessories note'}
            />
          </div>
        )}
      </div>

      {hidePurchaseCost ? null : supplierDealerId ? (
        payableKhataSlot
      ) : isWholesale ? (
        <div className="px-3 py-2 rounded-lg bg-[#f7f8f4] border border-dashed border-[#dde5dc] text-[11px] text-[#6b7280] flex items-center gap-1.5">
          <Store className="w-3.5 h-3.5 text-[#b45309] shrink-0" />
          <span>Select a Shop / Dealer above to add this purchase to their Payable Khata balance.</span>
        </div>
      ) : null}
    </div>
  );
};
