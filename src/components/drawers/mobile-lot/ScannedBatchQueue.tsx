import React from 'react';
import { Trash2 } from '../../icons';
import { Select } from '../../ui/Select';
import { PTA_OPTIONS } from '../../../constants';
import { formatMobileSpecs, hasBatteryHealth } from '../../../lib/mobileHelpers';
import { MobilePhoneType, PtaStatus } from '../../../types';

export interface ScannedBatchItem {
  tempId: string;
  imei: string;
  modelName: string;
  brandName: string;
  phoneType: MobilePhoneType;
  productId?: string;
  ram: string;
  storage: string;
  color: string;
  batteryHealth: number | null;
  ptaStatus: PtaStatus;
  lotNumber: string;
  supplier: string;
  supplierPhone?: string;
  supplierDealerId?: string;
  shelfId: string;
  purchaseCost: number;
  sellingPrice: number;
  hasCustomCost?: boolean;
  hasCustomPrice?: boolean;
  sourceFormat: 'imei_only' | 'structured_json' | 'structured_delimited';
}

interface ScannedBatchQueueProps {
  scannedItems: ScannedBatchItem[];
  batchTotalValue: number;
  hidePurchaseCost?: boolean;
  onRemoveItem: (tempId: string) => void;
  onUpdateItem: (tempId: string, patch: Partial<ScannedBatchItem>) => void;
}

export const ScannedBatchQueue: React.FC<ScannedBatchQueueProps> = ({
  scannedItems,
  batchTotalValue,
  hidePurchaseCost = false,
  onRemoveItem,
  onUpdateItem,
}) => {
  return (
    <div className="pt-4 border-t border-[#dde5dc] space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-[#1b1f1c]">Scanned ({scannedItems.length})</span>
        {scannedItems.length > 0 && !hidePurchaseCost && (
          <span
            className={`font-mono tabular-nums ${
              batchTotalValue > 0 ? 'font-bold text-[#1b1f1c]' : 'font-sans font-medium text-[#6b7280]'
            }`}
          >
            {batchTotalValue > 0 ? `Rs. ${batchTotalValue.toLocaleString()}` : 'Price optional'}
          </span>
        )}
      </div>

      {scannedItems.length === 0 ? (
        <div className="py-6 text-center text-xs text-[#6b7280] bg-[#fcfdfa] border border-dashed border-[#dde5dc] rounded-xl">
          Scan or enter an IMEI above to add phones.
        </div>
      ) : (
        <div className="space-y-2">
          {scannedItems.map((item) => {
            const itemSpecs = formatMobileSpecs(item, { includePhoneType: true, includePta: false });
            return (
              <div
                key={item.tempId}
                className="p-3 bg-[#fcfdfa] border border-[#dde5dc] rounded-xl space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#1b1f1c] truncate">
                      {item.brandName ? `${item.brandName} ` : ''}
                      {item.modelName}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-[#6b7280]">
                      {item.imei}
                      {itemSpecs ? ` · ${itemSpecs}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.tempId)}
                    className="p-1 text-[#6b7280] hover:text-[#dc2626] rounded cursor-pointer shrink-0"
                    aria-label="Remove phone"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className={`grid ${
                    item.phoneType === 'keypad' ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
                  } gap-2`}
                >
                  {item.phoneType !== 'keypad' && (
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={hasBatteryHealth(item.batteryHealth) ? item.batteryHealth : ''}
                      placeholder="BH %"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          onUpdateItem(item.tempId, { batteryHealth: null });
                        } else {
                          const parsed = parseInt(raw, 10);
                          onUpdateItem(item.tempId, {
                            batteryHealth: Number.isFinite(parsed)
                              ? Math.min(100, Math.max(1, parsed))
                              : null,
                          });
                        }
                      }}
                      className="h-8 px-2 text-xs font-mono border border-[#dde5dc] rounded-lg bg-white"
                      aria-label="Battery %"
                    />
                  )}
                  <Select
                    inline
                    selectSize="sm"
                    searchable={false}
                    value={item.ptaStatus}
                    onChange={(e) =>
                      onUpdateItem(item.tempId, { ptaStatus: e.target.value as PtaStatus })
                    }
                    options={PTA_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                    className="h-8"
                  />
                  {!hidePurchaseCost && (
                    <input
                      type="number"
                      min={0}
                      value={item.purchaseCost || ''}
                      placeholder="Cost"
                      onChange={(e) =>
                        onUpdateItem(item.tempId, {
                          purchaseCost: Math.max(0, parseInt(e.target.value, 10) || 0),
                          hasCustomCost: true,
                        })
                      }
                      className="h-8 px-2 text-xs font-mono text-right border border-[#dde5dc] rounded-lg bg-white"
                      aria-label="Unit Cost"
                    />
                  )}
                  <input
                    type="number"
                    min={0}
                    value={item.sellingPrice || ''}
                    placeholder="Price (Opt)"
                    onChange={(e) =>
                      onUpdateItem(item.tempId, {
                        sellingPrice: Math.max(0, parseInt(e.target.value, 10) || 0),
                        hasCustomPrice: true,
                      })
                    }
                    className="h-8 px-2 text-xs font-mono font-bold text-right border border-[#dde5dc] rounded-lg bg-white"
                    aria-label="Selling Price (Optional)"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
