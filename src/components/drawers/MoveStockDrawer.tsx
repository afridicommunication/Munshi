import React, { useState, useEffect } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';
import { Product } from '../../types';
import { ArrowRight, AlertCircle } from '../icons';

export interface MoveStockDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
}

export const MoveStockDrawer: React.FC<MoveStockDrawerProps> = ({ isOpen, onClose, product }) => {
  const {
    products,
    shelves,
    inventoryLocations,
    moveStock,
  } = useApp();

  const [selectedProductId, setSelectedProductId] = useState('');
  const [fromShelfId, setFromShelfId] = useState('');
  const [toShelfId, setToShelfId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedProductId(product.id);
    } else if (products.length > 0 && !selectedProductId) {
      setSelectedProductId(products[0].id);
    }
  }, [product, products]);

  // Shelves where this product currently exists with qty > 0
  const availableShelves = React.useMemo(() => {
    if (!selectedProductId) return [];
    return inventoryLocations
      .filter((l) => l.productId === selectedProductId && l.quantity > 0)
      .map((l) => {
        const sh = shelves.find((s) => s.id === l.shelfId);
        return {
          shelfId: l.shelfId,
          shelfNumber: l.shelfNumber,
          shelfName: sh?.name || '',
          quantity: l.quantity,
        };
      });
  }, [selectedProductId, inventoryLocations, shelves]);

  useEffect(() => {
    if (availableShelves.length > 0 && (!fromShelfId || !availableShelves.some((s) => s.shelfId === fromShelfId))) {
      setFromShelfId(availableShelves[0].shelfId);
    }
    const dest = shelves.find((s) => s.id !== fromShelfId) || shelves[0];
    if (dest && (!toShelfId || toShelfId === fromShelfId)) {
      setToShelfId(dest.id);
    }
  }, [availableShelves, fromShelfId, shelves]);

  const currentFromLoc = inventoryLocations.find((l) => l.productId === selectedProductId && l.shelfId === fromShelfId);
  const currentToLoc = inventoryLocations.find((l) => l.productId === selectedProductId && l.shelfId === toShelfId);

  const availableFromQty = currentFromLoc ? currentFromLoc.quantity : 0;
  const currentToQty = currentToLoc ? currentToLoc.quantity : 0;
  const moveQtyNum = parseInt(quantity, 10) || 0;

  const afterFromQty = Math.max(0, availableFromQty - moveQtyNum);
  const afterToQty = currentToQty + moveQtyNum;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) {
      setError('Please select a product.');
      return;
    }
    if (fromShelfId === toShelfId) {
      setError('Source and destination shelf cannot be the same.');
      return;
    }
    if (moveQtyNum <= 0) {
      setError('Quantity must be greater than 0.');
      return;
    }
    if (moveQtyNum > availableFromQty) {
      setError(`Cannot move more than available stock (${availableFromQty}) on source shelf.`);
      return;
    }

    setIsLoading(true);
    const res = moveStock({
      productId: selectedProductId,
      fromShelfId,
      toShelfId,
      quantity: moveQtyNum,
      notes,
    });
    setIsLoading(false);

    if (res.success) {
      onClose();
    } else {
      setError(res.error || 'Failed to move stock.');
    }
  };

  const fromShelfObj = shelves.find((s) => s.id === fromShelfId);
  const toShelfObj = shelves.find((s) => s.id === toShelfId);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Move Stock Between Shelves"
      subtitle="Transfer physical inventory units from one shelf rack to another"
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} isLoading={isLoading}>
            Confirm Stock Transfer
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 bg-[#fef2f2] border border-[#fecaca] rounded-lg text-xs font-semibold text-[#dc2626] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Product Selector */}
        <Select
          label="Select Product"
          requiredIndicator
          searchable
          searchPlaceholder="Search product or SKU..."
          value={selectedProductId}
          onChange={(e) => {
            setSelectedProductId(e.target.value);
            setError('');
          }}
          disabled={!!product}
          options={products.map((p) => ({
            value: p.id,
            label: p.name,
            description: `SKU: ${p.sku}`,
            keywords: `${p.name} ${p.sku} ${p.barcode || ''}`,
          }))}
        />

        {/* From Shelf & To Shelf */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Select
            label="From Shelf"
            requiredIndicator
            searchable
            searchPlaceholder="Search source shelf..."
            value={fromShelfId}
            onChange={(e) => {
              setFromShelfId(e.target.value);
              setError('');
            }}
            options={
              availableShelves.length === 0
                ? [{ value: '', label: 'No stock available on any shelf', disabled: true }]
                : availableShelves.map((s) => ({
                    value: s.shelfId,
                    label: `${s.shelfNumber} (${s.quantity} pcs)`,
                  }))
            }
          />

          <Select
            label="To Shelf"
            requiredIndicator
            searchable
            searchPlaceholder="Search destination shelf..."
            value={toShelfId}
            onChange={(e) => {
              setToShelfId(e.target.value);
              setError('');
            }}
            options={shelves.map((s) => ({
              value: s.id,
              label: `${s.shelfNumber} - ${s.name}${s.id === fromShelfId ? ' (Source)' : ''}`,
              disabled: s.id === fromShelfId,
            }))}
          />
        </div>

        {/* Quantity */}
        <Input
          label="Quantity to Move"
          requiredIndicator
          type="number"
          min={1}
          max={availableFromQty}
          value={quantity}
          onChange={(e) => {
            setQuantity(e.target.value);
            setError('');
          }}
          helperText={`Max available on ${fromShelfObj?.shelfNumber || 'source'}: ${availableFromQty} units`}
        />

        {/* Quick Unit Presets */}
        {(() => {
          const currentProd = products.find((p) => p.id === selectedProductId);
          const packSize = currentProd?.cartonPackSize || 50;
          return (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-[#6b7280] font-semibold mr-1">Quick Select:</span>
              <button
                type="button"
                onClick={() => setQuantity(String(Math.min(availableFromQty, 12)))}
                className="px-2 py-1 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded-md text-[11px] font-semibold text-[#1b1f1c] cursor-pointer"
              >
                1 Doz (12)
              </button>
              <button
                type="button"
                onClick={() => setQuantity(String(Math.min(availableFromQty, packSize)))}
                className="px-2 py-1 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded-md text-[11px] font-semibold text-primary cursor-pointer"
              >
                1 Ctn ({packSize})
              </button>
              {availableFromQty >= packSize * 2 && (
                <button
                  type="button"
                  onClick={() => setQuantity(String(Math.min(availableFromQty, packSize * 2)))}
                  className="px-2 py-1 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded-md text-[11px] font-semibold text-[#1b1f1c] cursor-pointer"
                >
                  2 Ctns ({packSize * 2})
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuantity(String(availableFromQty))}
                className="px-2 py-1 bg-white hover:bg-[#f2f5ef] border border-[#dde5dc] rounded-md text-[11px] font-semibold text-[#d97706] cursor-pointer"
              >
                Move All ({availableFromQty})
              </button>
            </div>
          );
        })()}

        {/* Live Before/After Preview (BRD §19) */}
        <div className="p-4 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl space-y-3">
          <h4 className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider">Projected Shelf Changes</h4>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-white border border-[#dde5dc] rounded-lg space-y-1">
              <div className="font-semibold text-[#6b7280]">{fromShelfObj?.shelfNumber || 'Source'} (From)</div>
              <div className="flex items-center gap-2 font-bold">
                <span className="text-[#1b1f1c]">{availableFromQty}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#6b7280]" />
                <span className="text-[#dc2626]">{afterFromQty} units</span>
              </div>
            </div>

            <div className="p-3 bg-white border border-[#dde5dc] rounded-lg space-y-1">
              <div className="font-semibold text-[#6b7280]">{toShelfObj?.shelfNumber || 'Destination'} (To)</div>
              <div className="flex items-center gap-2 font-bold">
                <span className="text-[#1b1f1c]">{currentToQty}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#6b7280]" />
                <span className="text-[#16a34a]">{afterToQty} units</span>
              </div>
            </div>
          </div>
        </div>



        {/* Notes */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5563]">
            Reason / Movement Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Restocked front display shelf from mezzanine bulk rack."
            className="w-full p-2.5 text-sm border border-[#dde5dc] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          />
        </div>
      </form>
    </Drawer>
  );
};
