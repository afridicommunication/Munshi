import React from 'react';
import { Package, ShoppingCart } from '../icons';

interface PosMobileTabBarProps {
  mobileTab: 'products' | 'cart';
  onSwitchTab: (tab: 'products' | 'cart') => void;
  cartLength: number;
  finalTotal: number;
}

export const PosMobileTabBar: React.FC<PosMobileTabBarProps> = ({
  mobileTab,
  onSwitchTab,
  cartLength,
  finalTotal,
}) => {
  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#dde5dc] px-3 py-2 shadow-lg">
      <div className="grid grid-cols-2 gap-2 max-w-xl mx-auto">
        <button
          type="button"
          onClick={() => onSwitchTab('products')}
          className={`h-11 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-colors cursor-pointer ${
            mobileTab === 'products'
              ? 'bg-primary text-white'
              : 'bg-[#f2f5ef] text-[#4b5563] hover:text-[#1b1f1c]'
          }`}
        >
          <Package className="w-4 h-4 shrink-0" />
          <span>Products</span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('cart')}
          className={`h-11 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-colors cursor-pointer px-2 ${
            mobileTab === 'cart'
              ? 'bg-primary text-white'
              : 'bg-[#f2f5ef] text-[#1b1f1c] hover:bg-[#e5ede6]'
          }`}
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          <span className="truncate">
            Cart ({cartLength})
            {finalTotal > 0 ? ` · Rs. ${finalTotal.toLocaleString()}` : ''}
          </span>
        </button>
      </div>
    </div>
  );
};
