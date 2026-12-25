import React, { useState } from 'react';
import { Product, ProductPackagingUnit } from '../../types';
import { useApp } from '../../context/AppContext';
import { Plus, Star, ShoppingCart } from '../icons';

interface QuickPicksGridProps {
  onQuickAdd: (product: Product, unit: ProductPackagingUnit, count: number) => void;
  cartProductIds?: Record<string, number>;
}

export const QuickPicksGrid: React.FC<QuickPicksGridProps> = ({ onQuickAdd, cartProductIds = {} }) => {
  const { products, getProductStock, categories } = useApp();
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedUnit, setSelectedUnit] = useState<ProductPackagingUnit>('piece');

  // Filter top selling items
  const activeProducts = products.filter((p) => p.status === 'active');

  const filteredProducts = activeProducts.filter((p) => {
    if (activeCategory === 'all') return true;
    return p.categoryId === activeCategory;
  });

  return (
    <div className="bg-white p-4 rounded-xl border border-[#dde5dc] shadow-xs space-y-3">
      {/* Header with Unit Selector & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-[#dde5dc]">
        <div className="flex items-center gap-2">
          <div className="p-1 bg-primary-light text-primary rounded-md">
            <Star className="w-3.5 h-3.5 fill-primary text-primary" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#1b1f1c] font-heading flex items-center gap-1.5">
              <span>Top-Selling Fast Picks</span>
            </h3>
          </div>
        </div>

        {/* Quick Packaging Unit Switcher */}
        <div className="flex items-center gap-1 bg-[#f2f5ef] p-1 rounded-lg border border-[#dde5dc] self-start sm:self-auto">
          <span className="text-[10px] font-semibold text-[#4b5563] px-1.5 hidden md:inline">Add as:</span>
          {(['piece', 'dozen', 'carton'] as ProductPackagingUnit[]).map((unit) => (
            <button
              key={unit}
              type="button"
              onClick={() => setSelectedUnit(unit)}
              className={`px-2 py-0.5 text-[10px] font-bold rounded capitalize transition-colors cursor-pointer ${
                selectedUnit === unit
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-[#4b5563] hover:text-[#1b1f1c] hover:bg-white/60'
              }`}
            >
              {unit === 'piece' ? '1 Pc' : unit === 'dozen' ? '1 Doz (12)' : '1 Ctn (Cotton)'}
            </button>
          ))}
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[11px]">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            activeCategory === 'all'
              ? 'bg-primary text-white'
              : 'bg-[#f7f8f4] text-[#4b5563] hover:bg-[#e7eee6]'
          }`}
        >
          All Accessories ({activeProducts.length})
        </button>
        {categories
          .filter((c) => c.status === 'active')
          .map((cat) => {
            const count = activeProducts.filter((p) => p.categoryId === cat.id).length;
            if (count === 0) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  activeCategory === cat.id
                    ? 'bg-primary text-white'
                    : 'bg-[#f7f8f4] text-[#4b5563] hover:bg-[#e7eee6]'
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
      </div>

      {/* Product Cards Grid (Clean responsive columns: 2 on mobile/small-tablet, 3 on tablet/laptop, 4 on xl monitors) */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
        {filteredProducts.slice(0, 12).map((product) => {
          const totalStock = getProductStock(product.id);
          const isOutOfStock = totalStock <= 0;
          const isLowStock = totalStock > 0 && totalStock <= (product.minStockLevel || 10);
          const inCartCount = cartProductIds[product.id] ?? 0;

          // Calculate price display based on selected unit
          const multiplier = selectedUnit === 'dozen' ? 12 : selectedUnit === 'carton' ? (product.cartonPackSize || 50) : 1;
          const displayedPrice =
            selectedUnit === 'dozen' && product.dozenPrice
              ? product.dozenPrice
              : selectedUnit === 'carton' && product.cartonPrice
              ? product.cartonPrice
              : product.sellingPrice * multiplier;

          return (
            <div
              key={product.id}
              onClick={() => {
                if (!isOutOfStock) {
                  onQuickAdd(product, selectedUnit, 1);
                }
              }}
              className={`group p-2.5 rounded-xl border text-left transition-all duration-150 relative flex flex-col justify-between active:scale-[0.98] select-none ${
                isOutOfStock
                  ? 'bg-[#f9fafb] border-[#e5e7eb] opacity-60 cursor-not-allowed'
                  : inCartCount > 0
                  ? 'bg-primary-light/15 border-primary shadow-2xs hover:border-primary-hover hover:bg-primary-light/25 cursor-pointer'
                  : 'bg-[#fcfdfa] border-[#dde5dc] hover:border-primary hover:bg-primary-light/30 hover:shadow-xs cursor-pointer'
              }`}
            >
              <div>
                {/* Brand & Badges Header (Top right: In-Cart Count icon pill beside Stock badge) */}
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <span className="text-[10px] font-bold text-[#6b7280] uppercase truncate flex-1 min-w-0" title={product.brandName || 'Brand'}>
                    {product.brandName || 'Brand'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {inCartCount > 0 && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-primary text-white shadow-2xs"
                        title={`${inCartCount} in cart`}
                      >
                        <ShoppingCart className="w-2.5 h-2.5" />
                        <span>{inCartCount}</span>
                      </span>
                    )}
                    {isOutOfStock ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#fee2e2] text-[#dc2626]">
                        Out
                      </span>
                    ) : isLowStock ? (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#fef3c7] text-[#92400e]">
                        {totalStock} left
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#dcfce7] text-[#16a34a]">
                        {totalStock}
                      </span>
                    )}
                  </div>
                </div>

                {/* Name */}
                <h4 className="text-xs font-bold text-[#1b1f1c] line-clamp-2 leading-tight group-hover:text-primary">
                  {product.name}
                </h4>
              </div>

              {/* Price & Add Action */}
              <div className="mt-2.5 pt-2 border-t border-[#dde5dc]/60 flex items-center justify-between gap-1">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-primary truncate">
                    Rs. {displayedPrice.toLocaleString()}
                  </div>
                  <div className="text-[9px] text-[#6b7280] truncate">
                    per {selectedUnit === 'dozen' ? 'dozen (12)' : selectedUnit === 'carton' ? `carton (${product.cartonPackSize || 50})` : 'piece'}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isOutOfStock}
                  className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                    isOutOfStock
                      ? 'bg-gray-200 text-gray-400'
                      : 'bg-primary text-white group-hover:bg-primary-hover shadow-2xs'
                  }`}
                  aria-label={`Add ${product.name}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
