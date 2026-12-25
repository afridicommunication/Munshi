import React from 'react';
import { ShoppingCart } from '../icons';
import { Button } from '../ui';
import { InlineCartItemRow, CartItemDraft } from './InlineCartItemRow';
import { Product, ProductPackagingUnit } from '../../types';

interface PosCartItemsPanelProps {
  cart: CartItemDraft[];
  products: Product[];
  cartPulseFlash: boolean;
  onBrowseProducts: () => void;
  onUpdateUnit: (index: number, newUnit: ProductPackagingUnit) => void;
  onUpdateUnitCount: (index: number, newCount: number) => void;
  onUpdateUnitPrice: (index: number, newPrice: number) => void;
  onUpdateDiscount: (index: number, newDiscount: number) => void;
  onRemoveItem: (index: number) => void;
}

export const PosCartItemsPanel: React.FC<PosCartItemsPanelProps> = ({
  cart,
  products,
  cartPulseFlash,
  onBrowseProducts,
  onUpdateUnit,
  onUpdateUnitCount,
  onUpdateUnitPrice,
  onUpdateDiscount,
  onRemoveItem,
}) => {
  return (
    <div
      className={`bg-white p-4 rounded-xl border transition-all duration-300 space-y-3 ${
        cartPulseFlash
          ? 'border-primary ring-2 ring-primary/25 shadow-[0_0_20px_-4px_rgba(32,163,134,0.3)]'
          : 'border-[#dde5dc]'
      }`}
    >
      <div className="flex items-center justify-between pb-2 border-b border-[#dde5dc]">
        <h2 className="text-sm font-bold text-[#1b1f1c] font-heading flex items-center gap-1.5">
          <ShoppingCart
            className={`w-4 h-4 text-primary transition-transform duration-200 ${
              cartPulseFlash ? 'scale-125' : ''
            }`}
          />
          <span>Current Bill ({cart.length})</span>
          {cartPulseFlash && (
            <span
              className="inline-block w-2 h-2 rounded-full bg-primary animate-ping ml-1"
              aria-hidden="true"
            />
          )}
        </h2>
        <span className="text-xs font-mono tabular-nums text-[#6b7280]">
          {cart.reduce((sum, item) => sum + item.quantity, 0)} pcs
        </span>
      </div>

      {cart.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#6b7280] space-y-2">
          <p className="font-semibold text-[#1b1f1c]">Cart is empty</p>
          <div className="lg:hidden">
            <Button size="sm" variant="outline" onClick={onBrowseProducts}>
              Browse Products
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {cart.map((item, idx) => {
            const product = products.find((p) => p.id === item.productId);
            return (
              <InlineCartItemRow
                key={`${item.productId}-${item.shelfId}-${item.imeis?.[0]?.unitId || idx}`}
                item={item}
                index={idx}
                onUpdateUnit={onUpdateUnit}
                onUpdateUnitCount={onUpdateUnitCount}
                onUpdateUnitPrice={onUpdateUnitPrice}
                onUpdateDiscount={onUpdateDiscount}
                onRemove={onRemoveItem}
                cartonPackSize={product?.cartonPackSize || 50}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
