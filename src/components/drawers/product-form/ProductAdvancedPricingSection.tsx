import React from 'react';
import { ChevronDown, ChevronUp, Tag } from '../../icons';
import { Input, Select, Textarea } from '../../ui';

interface ProductAdvancedPricingSectionProps {
  showAdvanced: boolean;
  onToggleAdvanced: () => void;
  wholesalePackagingEnabled: boolean;
  lowStockAlertsEnabled: boolean;
  parsedPack: number;
  cartonPackSize: string;
  onCartonPackSizeChange: (val: string) => void;
  dozenPrice: string;
  onDozenPriceChange: (val: string) => void;
  cartonPrice: string;
  onCartonPriceChange: (val: string) => void;
  minStockLevel: string;
  minStockError?: string;
  onMinStockLevelChange: (val: string) => void;
  unit: string;
  onUnitChange: (val: string) => void;
  status: 'active' | 'inactive';
  onStatusChange: (val: 'active' | 'inactive') => void;
  description: string;
  onDescriptionChange: (val: string) => void;
}

export const ProductAdvancedPricingSection: React.FC<ProductAdvancedPricingSectionProps> = ({
  showAdvanced,
  onToggleAdvanced,
  wholesalePackagingEnabled,
  lowStockAlertsEnabled,
  parsedPack,
  cartonPackSize,
  onCartonPackSizeChange,
  dozenPrice,
  onDozenPriceChange,
  cartonPrice,
  onCartonPriceChange,
  minStockLevel,
  minStockError,
  onMinStockLevelChange,
  unit,
  onUnitChange,
  status,
  onStatusChange,
  description,
  onDescriptionChange,
}) => {
  return (
    <div className="border border-[#dde5dc] rounded-xl overflow-hidden bg-white">
      <button
        type="button"
        onClick={onToggleAdvanced}
        className="w-full px-4 py-3 bg-[#f7f8f4] hover:bg-[#eef2ec] flex items-center justify-between text-xs font-bold text-[#1b1f1c] cursor-pointer transition-colors"
      >
        <span className="flex items-center gap-2">
          <Tag className="w-4 h-4 text-primary" />
          <span>Dozen &amp; Carton Pricing, Low Stock Alert</span>
        </span>
        {showAdvanced ? (
          <ChevronUp className="w-4 h-4 text-[#6b7280]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#6b7280]" />
        )}
      </button>

      {showAdvanced && (
        <div className="p-4 space-y-4 border-t border-[#dde5dc]">
          {wholesalePackagingEnabled && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input
                label="Pcs per Carton"
                type="number"
                min={1}
                value={cartonPackSize}
                onChange={(e) => onCartonPackSizeChange(e.target.value)}
              />
              <Input
                label="Dozen Rate (12 pcs)"
                type="number"
                min={0}
                value={dozenPrice}
                onChange={(e) => onDozenPriceChange(e.target.value)}
                placeholder="Auto 12x"
              />
              <Input
                label={`Carton Rate (${parsedPack} pcs)`}
                type="number"
                min={0}
                value={cartonPrice}
                onChange={(e) => onCartonPriceChange(e.target.value)}
                placeholder={`Auto ${parsedPack}x`}
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {lowStockAlertsEnabled && (
              <Input
                label="Low Stock Alert Level"
                type="number"
                min={0}
                value={minStockLevel}
                onChange={(e) => onMinStockLevelChange(e.target.value)}
                error={minStockError}
              />
            )}
            <Select label="Base Unit" value={unit} onChange={(e) => onUnitChange(e.target.value)}>
              <option value="Piece">Piece</option>
              <option value="Box">Box</option>
              <option value="Pack">Pack</option>
              <option value="Dozen">Dozen</option>
            </Select>
            <Select
              label="Status"
              value={status}
              onChange={(e) => onStatusChange(e.target.value as 'active' | 'inactive')}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>

          <Textarea
            label="Notes / Specs"
            labelTone="uppercase"
            rows={2}
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder="Optional specs or supplier details..."
            className="text-xs"
          />
        </div>
      )}
    </div>
  );
};
