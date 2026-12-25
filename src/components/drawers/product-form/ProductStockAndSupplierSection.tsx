import React from 'react';
import { MapPin, Plus, Trash2 } from '../../icons';
import { AlertBanner, Button, Input, Select } from '../../ui';
import { SupplierPayableLinkBox } from '../../shared/SupplierPayableLinkBox';
import { useFeature } from '../../../hooks/useFeature';
import { useApp } from '../../../context/AppContext';
import { canUserViewBranchFinancials } from '../../../config/ownerPortal';
import {
  CashOutflowSource,
  ClosedShiftPostingMode,
  InventoryLocation,
  PaymentBreakdownPart,
  Product,
  Shelf,
  SupplierPurchase,
} from '../../../types';

interface ProductStockAndSupplierSectionProps {
  product?: Product | null;
  racksEnabled: boolean;
  currentStockTotal: number;
  existingShelves: InventoryLocation[];
  shelves: Shelf[];
  shelfAllocations: { shelfId: string; quantity: number }[];
  showAddShelfInput: boolean;
  onToggleAddShelfInput: () => void;
  newShelfNumber: string;
  onNewShelfNumberChange: (val: string) => void;
  newShelfName: string;
  onNewShelfNameChange: (val: string) => void;
  onQuickAddShelf: () => void;
  onAddShelfRow: () => void;
  onRemoveShelfRow: (idx: number) => void;
  onShelfChange: (idx: number, shelfId: string) => void;
  onQuantityChange: (idx: number, qtyStr: string) => void;
  supplierError?: string;
  supDealerId: string;
  onSupDealerIdChange: (id: string) => void;
  supTotalAmount: string;
  onSupTotalAmountChange: (val: string) => void;
  supIsCustomTotal: boolean;
  onResetSupCustomTotal: () => void;
  suggestedOpeningPayableTotal: number;
  supPaidNow: string;
  onSupPaidNowChange: (val: string) => void;
  supPaymentMethod: SupplierPurchase['paymentMethod'];
  onSupPaymentMethodChange: (val: SupplierPurchase['paymentMethod']) => void;
  supPaymentBreakdown: PaymentBreakdownPart[];
  onSupPaymentBreakdownChange: (parts: PaymentBreakdownPart[]) => void;
  supCashSource: CashOutflowSource;
  onSupCashSourceChange: (val: CashOutflowSource) => void;
  supClosedShiftMode: ClosedShiftPostingMode | null;
  onSupClosedShiftModeChange: (val: ClosedShiftPostingMode | null) => void;
}

export const ProductStockAndSupplierSection: React.FC<ProductStockAndSupplierSectionProps> = ({
  product,
  racksEnabled,
  currentStockTotal,
  existingShelves,
  shelves,
  shelfAllocations,
  showAddShelfInput,
  onToggleAddShelfInput,
  newShelfNumber,
  onNewShelfNumberChange,
  newShelfName,
  onNewShelfNameChange,
  onQuickAddShelf,
  onAddShelfRow,
  onRemoveShelfRow,
  onShelfChange,
  onQuantityChange,
  supplierError,
  supDealerId,
  onSupDealerIdChange,
  supTotalAmount,
  onSupTotalAmountChange,
  supIsCustomTotal,
  onResetSupCustomTotal,
  suggestedOpeningPayableTotal,
  supPaidNow,
  onSupPaidNowChange,
  supPaymentMethod,
  onSupPaymentMethodChange,
  supPaymentBreakdown,
  onSupPaymentBreakdownChange,
  supCashSource,
  onSupCashSourceChange,
  supClosedShiftMode,
  onSupClosedShiftModeChange,
}) => {
  const dealersDirFeat = useFeature('dealers.directory');
  const { currentUser } = useApp();
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  if (product) {
    return (
      <div className="p-4 bg-white border border-[#dde5dc] rounded-xl space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider">
            {racksEnabled ? 'Current Stock Across Racks' : 'Current Stock'}
          </span>
          <span className="text-sm font-extrabold font-mono tabular-nums text-primary">
            {currentStockTotal} {product.unit}s
          </span>
        </div>
        {racksEnabled &&
          (existingShelves.length === 0 ? (
            <div className="text-xs text-[#6b7280]">
              No rack stock assigned yet. Use + Stock on the Accessories list.
            </div>
          ) : (
            <div className="divide-y divide-[#dde5dc]/60 border border-[#dde5dc] rounded-lg overflow-hidden">
              {existingShelves.map((loc) => (
                <div key={loc.id} className="px-3 py-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#1b1f1c] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    {loc.shelfNumber}
                  </span>
                  <span className="font-bold font-mono tabular-nums text-[#1b1f1c]">
                    {loc.quantity} pcs
                  </span>
                </div>
              ))}
            </div>
          ))}
      </div>
    );
  }

  return (
    <div className="p-4 bg-white border border-[#dde5dc] rounded-xl space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <label className="text-xs font-bold uppercase tracking-wider text-[#1b1f1c]">
          {racksEnabled ? 'Opening Stock & Rack' : 'Opening Stock'}
        </label>
        {racksEnabled && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleAddShelfInput}
              className="text-xs text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>{showAddShelfInput ? 'Close' : 'New Rack'}</span>
            </button>
            <button
              type="button"
              onClick={onAddShelfRow}
              className="text-xs text-[#4b5563] hover:text-[#1b1f1c] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add 2nd Rack</span>
            </button>
          </div>
        )}
      </div>

      {showAddShelfInput && racksEnabled && (
        <div className="p-3 bg-[#f2f5ef] border border-[#dde5dc] rounded-lg space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Input
              inputSize="sm"
              value={newShelfNumber}
              onChange={(e) => onNewShelfNumberChange(e.target.value)}
              placeholder="Rack Code (e.g. SH-13)"
              className="rounded-md"
            />
            <Input
              inputSize="sm"
              value={newShelfName}
              onChange={(e) => onNewShelfNameChange(e.target.value)}
              placeholder="Rack Name (e.g. Glass Counter)"
              className="rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="xs" variant="outline" type="button" onClick={onToggleAddShelfInput}>
              Cancel
            </Button>
            <Button size="xs" variant="primary" type="button" onClick={onQuickAddShelf}>
              Create Rack
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {(racksEnabled ? shelfAllocations : shelfAllocations.slice(0, 1)).map((alloc, idx) => (
          <div key={idx} className="space-y-2 p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-lg">
            <div className="flex items-center gap-2.5">
              {racksEnabled && (
                <div className="flex-1 min-w-0">
                  <label className="text-[10px] font-bold text-[#6b7280] uppercase block mb-0.5">
                    Rack / Shelf
                  </label>
                  <Select
                    searchable
                    searchPlaceholder="Search racks..."
                    aria-label="Rack or shelf"
                    value={alloc.shelfId}
                    onChange={(e) => onShelfChange(idx, e.target.value)}
                    options={shelves.map((s) => ({
                      value: s.id,
                      label: `${s.shelfNumber} - ${s.name}`,
                    }))}
                  />
                </div>
              )}
              <div className={racksEnabled ? 'w-28' : 'w-full'}>
                <label className="text-[10px] font-bold text-[#6b7280] uppercase">Qty (Pcs)</label>
                <input
                  type="number"
                  min={0}
                  value={alloc.quantity || ''}
                  placeholder="0"
                  onChange={(e) => onQuantityChange(idx, e.target.value)}
                  className="w-full h-10 px-2.5 text-sm font-mono tabular-nums bg-white border border-[#dde5dc] rounded-lg mt-0.5 text-center font-bold"
                />
              </div>
              {racksEnabled && shelfAllocations.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemoveShelfRow(idx)}
                  className="p-2 text-[#dc2626] hover:bg-white rounded-lg mt-4 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-[#6b7280]">Quick Qty:</span>
              {[12, 25, 50, 100, 200].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onQuantityChange(idx, String(preset))}
                  className={`px-2.5 py-1 text-xs font-bold font-mono rounded-md border transition-colors cursor-pointer ${alloc.quantity === preset
                      ? 'bg-primary text-white border-primary'
                      : 'bg-white text-[#4b5563] border-[#dde5dc] hover:bg-[#eef2ec]'
                    }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {dealersDirFeat.enabled && canViewFinancials && (
        <div className="pt-2 border-t border-[#dde5dc]/60 space-y-2">
          {supplierError && (
            <AlertBanner variant="error" className="p-2.5 rounded-lg">
              <span className="font-medium">{supplierError}</span>
            </AlertBanner>
          )}
          <SupplierPayableLinkBox
            dealerId={supDealerId}
            onDealerIdChange={onSupDealerIdChange}
            totalAmount={supTotalAmount}
            onTotalAmountChange={onSupTotalAmountChange}
            isCustomTotal={supIsCustomTotal}
            onResetCustomTotal={onResetSupCustomTotal}
            suggestedTotal={suggestedOpeningPayableTotal}
            paidNow={supPaidNow}
            onPaidNowChange={onSupPaidNowChange}
            paymentMethod={supPaymentMethod}
            onPaymentMethodChange={onSupPaymentMethodChange}
            paymentBreakdown={supPaymentBreakdown}
            onPaymentBreakdownChange={onSupPaymentBreakdownChange}
            cashSource={supCashSource}
            onCashSourceChange={onSupCashSourceChange}
            closedShiftMode={supClosedShiftMode}
            onClosedShiftModeChange={onSupClosedShiftModeChange}
            label="Link to Supplier or Shop"
          />
        </div>
      )}
    </div>
  );
};
