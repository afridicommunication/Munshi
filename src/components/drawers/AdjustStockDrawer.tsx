import React, { useState, useEffect } from 'react';
import { Drawer } from '../ui/Drawer';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { useApp } from '../../context/AppContext';
import { Product, StockAdjustment } from '../../types';
import { useFeature } from '../../hooks/useFeature';

export interface AdjustStockDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
}

export const AdjustStockDrawer: React.FC<AdjustStockDrawerProps> = ({ isOpen, onClose, product }) => {
  const {
    products,
    shelves,
    inventoryLocations,
    adjustStock,
  } = useApp();
  const racksFeat = useFeature('inventory.racks_shelves');

  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedShelfId, setSelectedShelfId] = useState('');
  const [physicalCount, setPhysicalCount] = useState('');
  const [reason, setReason] = useState<StockAdjustment['reason']>('Damaged');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedProductId(product.id);
    } else if (products.length > 0 && !selectedProductId) {
      setSelectedProductId(products[0].id);
    }
  }, [product, products]);

  const activeProduct = products.find((p) => p.id === selectedProductId);

  // Shelves where product exists
  const productShelves = React.useMemo(() => {
    if (!selectedProductId) return [];
    return inventoryLocations
      .filter((l) => l.productId === selectedProductId)
      .map((l) => ({
        shelfId: l.shelfId,
        shelfNumber: l.shelfNumber,
        quantity: l.quantity,
      }));
  }, [selectedProductId, inventoryLocations]);

  useEffect(() => {
    if (productShelves.length > 0 && (!selectedShelfId || !productShelves.some((s) => s.shelfId === selectedShelfId))) {
      setSelectedShelfId(productShelves[0].shelfId);
    } else if (shelves.length > 0 && !selectedShelfId) {
      setSelectedShelfId(shelves[0].id);
    }
  }, [productShelves, selectedShelfId, shelves]);

  const currentLoc = inventoryLocations.find((l) => l.productId === selectedProductId && l.shelfId === selectedShelfId);
  const systemStock = currentLoc ? currentLoc.quantity : 0;
  const countNum = parseInt(physicalCount, 10) || 0;
  const difference = countNum - systemStock;

  useEffect(() => {
    setPhysicalCount(String(systemStock));
  }, [systemStock, selectedShelfId]);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) {
      setError('Please select a product.');
      return;
    }
    if (racksFeat.enabled && !selectedShelfId) {
      setError('Please select a shelf.');
      return;
    }
    if (difference === 0) {
      setError('Physical count is identical to system stock. No adjustment needed.');
      return;
    }
    setError('');
    setIsConfirmOpen(true);
  };

  const handleFinalConfirm = () => {
    setIsLoading(true);
    const res = adjustStock({
      productId: selectedProductId,
      shelfId: selectedShelfId,
      newQuantity: countNum,
      reason,
      notes,
    });
    setIsLoading(false);
    setIsConfirmOpen(false);

    if (res.success) {
      onClose();
    } else {
      setError(res.error || 'Failed to adjust stock.');
    }
  };

  const activeShelfObj = shelves.find((s) => s.id === selectedShelfId);

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title="Fix Stock"
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleOpenConfirm} disabled={difference === 0 || isLoading}>
              Save Fix
            </Button>
          </>
        }
      >
        <form onSubmit={handleOpenConfirm} className="space-y-5">
          {error && (
            <div className="p-3 bg-[#fef2f2] border border-[#fecaca] rounded-lg text-xs font-semibold text-[#dc2626]">
              {error}
            </div>
          )}

          {/* Product Selector */}
          <Select
            label="Select Product"
            requiredIndicator
            searchable
            searchPlaceholder="Search product or SKU..."
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            disabled={!!product}
            options={products.map((p) => ({
              value: p.id,
              label: p.name,
              description: `SKU: ${p.sku}`,
              keywords: `${p.name} ${p.sku} ${p.barcode || ''}`,
            }))}
          />

          {/* Shelf Selector */}
          {racksFeat.enabled && (
            <Select
              label="Rack / Shelf"
              requiredIndicator
              searchable
              searchPlaceholder="Search shelf or rack..."
              value={selectedShelfId}
              onChange={(e) => setSelectedShelfId(e.target.value)}
              options={shelves.map((s) => {
                const loc = inventoryLocations.find((l) => l.productId === selectedProductId && l.shelfId === s.id);
                return {
                  value: s.id,
                  label: `${s.shelfNumber} - ${s.name}`,
                  description: `Current: ${loc ? loc.quantity : 0} pcs`,
                };
              })}
            />
          )}

          {/* Calculation Grid (BRD §20) */}
          <div className="p-4 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl space-y-3">
            <h4 className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider">Physical Count vs System</h4>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 bg-white border border-[#dde5dc] rounded-lg">
                <div className="text-[10px] font-bold text-[#6b7280] uppercase">System Stock</div>
                <div className="text-lg font-bold text-[#1b1f1c] mt-0.5">{systemStock}</div>
              </div>

              <div className="p-3 bg-white border-2 border-primary rounded-lg">
                <div className="text-[10px] font-bold text-primary uppercase">Physical Count</div>
                <input
                  type="number"
                  min={0}
                  value={physicalCount}
                  onChange={(e) => setPhysicalCount(e.target.value)}
                  className="w-full text-lg font-bold text-center text-[#1b1f1c] outline-none mt-0.5"
                />
              </div>

              <div className="p-3 bg-white border border-[#dde5dc] rounded-lg">
                <div className="text-[10px] font-bold text-[#6b7280] uppercase">Difference</div>
                <div
                  className={`text-lg font-bold mt-0.5 ${
                    difference < 0 ? 'text-[#dc2626]' : difference > 0 ? 'text-[#16a34a]' : 'text-[#6b7280]'
                  }`}
                >
                  {difference > 0 ? `+${difference}` : difference}
                </div>
              </div>
            </div>

            {/* Quick Adjustment Steppers */}
            {(() => {
              const packSize = activeProduct?.cartonPackSize || 50;
              return (
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[11px] text-[#6b7280] font-semibold mr-1">Quick Count:</span>
                  <button
                    type="button"
                    onClick={() => setPhysicalCount(String(Math.max(0, countNum + 12)))}
                    className="px-2 py-0.5 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded text-[11px] font-semibold text-[#1b1f1c] cursor-pointer"
                  >
                    +1 Doz (+12)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhysicalCount(String(Math.max(0, countNum + packSize)))}
                    className="px-2 py-0.5 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded text-[11px] font-semibold text-primary cursor-pointer"
                  >
                    +1 Ctn (+{packSize})
                  </button>
                  {countNum >= 12 && (
                    <button
                      type="button"
                      onClick={() => setPhysicalCount(String(Math.max(0, countNum - 12)))}
                      className="px-2 py-0.5 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded text-[11px] font-semibold text-[#dc2626] cursor-pointer"
                    >
                      -1 Doz (-12)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPhysicalCount(String(systemStock))}
                    className="px-2 py-0.5 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded text-[11px] font-semibold text-[#6b7280] cursor-pointer ml-auto"
                  >
                    Reset ({systemStock})
                  </button>
                </div>
              );
            })()}
          </div>

          {/* Reason Dropdown */}
          <Select
            label="Reason"
            requiredIndicator
            searchable={false}
            value={reason}
            onChange={(e) => setReason(e.target.value as any)}
          >
            <option value="Damaged">Damaged</option>
            <option value="Lost">Lost</option>
            <option value="Missing">Missing</option>
            <option value="Counting error">Counting Error</option>
            <option value="Unknown">Unknown</option>
            <option value="Other">Other</option>
          </Select>

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5563]">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note..."
              className="w-full p-2.5 text-sm border border-[#dde5dc] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary resize-none"
            />
          </div>
        </form>
      </Drawer>

      {/* Confirmation Modal Before Committing (BRD §20) */}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleFinalConfirm}
        title="Confirm Inventory Adjustment"
        message={`Are you sure you want to adjust ${activeProduct?.name} on ${activeShelfObj?.shelfNumber}? System stock will be changed from ${systemStock} to ${countNum} (${difference > 0 ? '+' : ''}${difference} units) with reason: "${reason}".`}
        confirmLabel="Commit Adjustment"
        confirmVariant={difference < 0 ? 'destructive' : 'primary'}
        isLoading={isLoading}
      />
    </>
  );
};
