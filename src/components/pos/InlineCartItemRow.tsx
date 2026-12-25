import React from 'react';
import { ProductPackagingUnit, MobileUnitSpecSnapshot } from '../../types';
import { Minus, Plus, Trash2, AlertTriangle, Smartphone } from '../icons';
import { PtaBadge } from '../shared/PtaBadge';
import { formatMobileSpecs } from '../../lib/mobileHelpers';
import {
  blockInvalidNumericKeys,
  clampDiscount,
  MAX_SAFE_PKR,
  MAX_SAFE_QTY,
  sanitizeMoneyInput,
  sanitizeQuantityInput,
} from '../../lib/hardening';
import { useFeature } from '../../hooks/useFeature';

export interface CartItemDraft {
  productId: string;
  productName: string;
  sku: string;
  shelfId: string;
  shelfNumber: string;
  unit: ProductPackagingUnit;
  unitCount: number;
  multiplier: number;
  quantity: number;
  maxAvailable: number;
  unitPrice: number;
  discount: number;
  subtotal: number;
  mobileUnitIds?: string[];
  imeis?: MobileUnitSpecSnapshot[];
}

interface InlineCartItemRowProps {
  item: CartItemDraft;
  index: number;
  onUpdateUnit: (index: number, newUnit: ProductPackagingUnit) => void;
  onUpdateUnitCount: (index: number, newCount: number) => void;
  onUpdateUnitPrice: (index: number, newPrice: number) => void;
  onUpdateDiscount: (index: number, newDiscount: number) => void;
  onRemove: (index: number) => void;
  cartonPackSize?: number;
}

export const InlineCartItemRow: React.FC<InlineCartItemRowProps> = ({
  item,
  index,
  onUpdateUnit,
  onUpdateUnitCount,
  onUpdateUnitPrice,
  onUpdateDiscount,
  onRemove,
  cartonPackSize = 50,
}) => {
  const wholesalePackagingFeat = useFeature('inventory.wholesale_packaging');
  const discountsFeat = useFeature('pos.invoice_discounts');
  const racksFeat = useFeature('inventory.racks_shelves');
  const isSerialized = Boolean(item.imeis && item.imeis.length > 0);
  const isOverStock = !isSerialized && item.quantity > item.maxAvailable;

  return (
    <div
      className={`p-3.5 rounded-xl border transition-colors ${
        isOverStock
          ? 'bg-[#fff6f6] border-[#fecaca]'
          : 'bg-[#f9faf7] border-[#e2e8df] hover:border-[#cdd8ca]'
      }`}
    >
      {/* Header: Full-width readable title + quiet remove icon */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5 min-w-0 flex-1">
          {isSerialized && (
            <Smartphone className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <h4
            dir="auto"
            title={item.productName}
            className="font-semibold text-[14px] text-[#1b1f1c] leading-snug line-clamp-2 break-words"
          >
            {item.productName}
          </h4>
        </div>

        <button
          type="button"
          onClick={() => onRemove(index)}
          className="w-7 h-7 -mt-0.5 -mr-1 rounded-lg text-[#9ca3af] hover:text-[#dc2626] hover:bg-[#fee2e2]/70 flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          title="Remove from bill"
          aria-label={`Remove ${item.productName} from bill`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Metadata + Right-aligned Line Total */}
      <div className="mt-1 flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          {isSerialized && item.imeis ? (
            <div className="space-y-0.5 text-xs text-[#6b7280]">
              {item.imeis.map((spec) => (
                <div key={spec.unitId} className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(() => {
                      const specStr = formatMobileSpecs(spec, {
                        includePhoneType: spec.phoneType === 'keypad',
                        includePta: false,
                        includeBhSuffix: false,
                      });
                      return specStr ? <span>{specStr}</span> : null;
                    })()}
                    <PtaBadge status={spec.ptaStatus} imgClassName="h-3.5 w-auto" />
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-[#4b5563]">
                    IMEI {spec.imei}
                    {racksFeat.enabled && (
                      <span className="font-sans text-[#9ca3af]"> · Rack {item.shelfNumber}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-[#6b7280] flex-wrap">
              {racksFeat.enabled && (
                <>
                  <span>Rack {item.shelfNumber}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="tabular-nums">{item.maxAvailable} in stock</span>
              {item.unit !== 'piece' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#92400e] font-medium tabular-nums">
                    {item.quantity} pcs
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="text-right shrink-0">
          <div className="text-[15px] font-bold text-primary font-mono tabular-nums whitespace-nowrap leading-none">
            Rs. {(item.subtotal ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Stock Warning */}
      {isOverStock && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#dc2626] bg-[#fee2e2]/60 border border-[#fecaca] px-2.5 py-1.5 rounded-lg mt-2.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            Only {item.maxAvailable} left on {item.shelfNumber} (need {item.quantity})
          </span>
        </div>
      )}

      {/* Controls */}
      <div className="mt-3 pt-3 border-t border-[#e7ece5] space-y-2.5">
        {!isSerialized && (
          <div className="flex items-center justify-between gap-2">
            {/* Clean Segmented Unit Switcher */}
            {wholesalePackagingFeat.enabled ? (
              <div
                className="inline-flex items-center bg-[#edf1ea] p-0.5 rounded-lg shrink-0"
                role="group"
                aria-label="Packaging unit"
              >
                {(['piece', 'dozen', 'carton'] as ProductPackagingUnit[]).map((u) => {
                  const active = item.unit === u;
                  return (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUpdateUnit(index, u)}
                      className={`h-7 px-2.5 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#1b1f1c] font-semibold shadow-2xs'
                          : 'text-[#6b7280] font-medium hover:text-[#1b1f1c]'
                      }`}
                    >
                      {u === 'piece' ? 'Pc' : u === 'dozen' ? 'Doz' : `Ctn (${cartonPackSize})`}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-xs font-medium text-[#6b7280]">Quantity (Pc)</span>
            )}

            {/* Clean Inline Quantity Stepper */}
            <div className="inline-flex items-center bg-white border border-[#dde5dc] rounded-lg overflow-hidden shrink-0 h-8">
              <button
                type="button"
                onClick={() => onUpdateUnitCount(index, Math.max(1, item.unitCount - 1))}
                className="w-8 h-8 flex items-center justify-center text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] transition-colors cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={MAX_SAFE_QTY}
                value={item.unitCount}
                onKeyDown={blockInvalidNumericKeys}
                onChange={(e) => onUpdateUnitCount(index, sanitizeQuantityInput(e.target.value, 1))}
                aria-label="Quantity"
                className="w-10 h-8 text-center text-sm font-semibold font-mono tabular-nums text-[#1b1f1c] bg-transparent focus:outline-none focus:bg-[#f7f8f4] border-x border-[#edf1ea]"
              />
              <button
                type="button"
                onClick={() => onUpdateUnitCount(index, Math.min(MAX_SAFE_QTY, item.unitCount + 1))}
                className="w-8 h-8 flex items-center justify-center text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] transition-colors cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Clean Stacked-Label Rate & Discount Fields */}
        <div className={`grid ${discountsFeat.enabled ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
          <div className="min-w-0">
            <label
              htmlFor={`cart-rate-${index}`}
              className="block text-[11px] font-medium text-[#6b7280] mb-1"
            >
              Rate
            </label>
            <div
              className={`flex items-center gap-1.5 rounded-lg px-2.5 h-8 border transition-colors ${
                isSerialized && item.unitPrice <= 0
                  ? 'bg-[#fffbeb]/50 border-[#f59e0b] focus-within:border-[#d97706]'
                  : 'bg-white border-[#e2e8df] focus-within:border-primary/60'
              }`}
            >
              <span className="text-[11px] font-mono text-[#9ca3af] select-none">Rs.</span>
              <input
                id={`cart-rate-${index}`}
                type="number"
                min={0}
                max={MAX_SAFE_PKR}
                value={item.unitPrice > 0 ? item.unitPrice : ''}
                placeholder={isSerialized ? 'Enter price' : '0'}
                onKeyDown={blockInvalidNumericKeys}
                onChange={(e) => onUpdateUnitPrice(index, sanitizeMoneyInput(e.target.value))}
                className="w-full min-w-0 text-sm sm:text-xs font-semibold font-mono tabular-nums text-[#1b1f1c] placeholder:font-sans placeholder:font-medium placeholder:text-[#b45309] bg-transparent focus:outline-none"
              />
            </div>
          </div>

          {discountsFeat.enabled && (
            <div className="min-w-0">
              <label
                htmlFor={`cart-less-${index}`}
                className="block text-[11px] font-medium text-[#6b7280] mb-1"
              >
                Discount
              </label>
              <div className="flex items-center gap-1.5 bg-white border border-[#e2e8df] focus-within:border-primary/60 rounded-lg px-2.5 h-8 transition-colors">
                <span className="text-[11px] font-mono text-[#9ca3af] select-none">Rs.</span>
                <input
                  id={`cart-less-${index}`}
                  type="number"
                  min={0}
                  max={item.unitCount * item.unitPrice}
                  value={item.discount || ''}
                  onKeyDown={blockInvalidNumericKeys}
                  onChange={(e) =>
                    onUpdateDiscount(
                      index,
                      clampDiscount(sanitizeMoneyInput(e.target.value), item.unitCount * item.unitPrice)
                    )
                  }
                  placeholder="0"
                  className={`w-full min-w-0 text-sm sm:text-xs font-semibold font-mono tabular-nums bg-transparent focus:outline-none placeholder:text-[#9ca3af] ${
                    item.discount > 0 ? 'text-[#dc2626]' : 'text-[#1b1f1c]'
                  }`}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
