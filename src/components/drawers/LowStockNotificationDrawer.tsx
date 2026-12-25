import React, { useState, useMemo } from 'react';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { useApp } from '../../context/AppContext';
import { Product } from '../../types';
import { useFeature } from '../../hooks/useFeature';
import {
  AlertTriangle,
  AlertOctagon,
  TrendingDown,
  PackagePlus,
  ArrowLeftRight,
  Search,
  MapPin,
  Package,
} from '../icons';
import { RestockProductModal } from '../modals/RestockProductModal';

export interface LowStockNotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenMoveStock?: (product: Product) => void;
}

export const LowStockNotificationDrawer: React.FC<LowStockNotificationDrawerProps> = ({
  isOpen,
  onClose,
  onOpenMoveStock,
}) => {
  const {
    getLowStockProducts,
    getProductShelves,
  } = useApp();
  const racksFeat = useFeature('inventory.racks_shelves');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'out_of_stock' | 'critical' | 'low'>('all');
  const [sortBy, setSortBy] = useState<'deficit' | 'stock_asc' | 'name'>('deficit');
  const [restockProductTarget, setRestockProductTarget] = useState<Product | null>(null);

  const lowStockItems = getLowStockProducts();

  // Metrics
  const outOfStockCount = lowStockItems.filter((p) => p.currentStock === 0).length;
  const criticalCount = lowStockItems.filter((p) => p.urgency === 'critical').length;
  const lowCount = lowStockItems.filter((p) => p.urgency === 'low').length;
  const totalDeficitUnits = lowStockItems.reduce((sum, p) => sum + p.deficit, 0);

  // Filtered & Sorted items
  const filteredItems = useMemo(() => {
    return lowStockItems
      .filter((p) => {
        const q = searchQuery.toLowerCase().trim();
        const matchesQuery =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.brandName.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.barcode.includes(q);

        const matchesFilter =
          filterMode === 'all' ||
          (filterMode === 'out_of_stock' && p.currentStock === 0) ||
          (filterMode === 'critical' && p.urgency === 'critical') ||
          (filterMode === 'low' && p.urgency === 'low');

        return matchesQuery && matchesFilter;
      })
      .sort((a, b) => {
        if (sortBy === 'deficit') {
          return b.deficit - a.deficit;
        }
        if (sortBy === 'stock_asc') {
          return a.currentStock - b.currentStock;
        }
        return a.name.localeCompare(b.name);
      });
  }, [lowStockItems, searchQuery, filterMode, sortBy]);

  return (
    <>
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title="Reorder Alerts"
      footer={
        <div className="flex items-center justify-end w-full">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Top Summary Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div
            onClick={() => setFilterMode(filterMode === 'out_of_stock' ? 'all' : 'out_of_stock')}
            className={`p-3 rounded-xl border transition-all cursor-pointer ${
              filterMode === 'out_of_stock'
                ? 'bg-white border-[#dc2626] ring-1 ring-[#dc2626] shadow-xs'
                : 'bg-white border-[#dde5dc] hover:border-[#cbd5e1]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#6b7280] uppercase tracking-wider">Out of Stock</span>
              <AlertOctagon className="w-3.5 h-3.5 text-[#dc2626]" />
            </div>
            <div className="text-xl font-bold font-heading text-[#dc2626] mt-1">
              {outOfStockCount} <span className="text-xs font-normal text-[#6b7280]">items</span>
            </div>
          </div>

          <div
            onClick={() => setFilterMode(filterMode === 'critical' ? 'all' : 'critical')}
            className={`p-3 rounded-xl border transition-all cursor-pointer ${
              filterMode === 'critical'
                ? 'bg-white border-primary ring-1 ring-primary shadow-xs'
                : 'bg-white border-[#dde5dc] hover:border-[#cbd5e1]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#6b7280] uppercase tracking-wider">Critical</span>
              <AlertTriangle className="w-3.5 h-3.5 text-[#d97706]" />
            </div>
            <div className="text-xl font-bold font-heading text-[#1b1f1c] mt-1">
              {criticalCount} <span className="text-xs font-normal text-[#6b7280]">items</span>
            </div>
          </div>

          <div className="p-3 rounded-xl border bg-white border-[#dde5dc]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#6b7280] uppercase tracking-wider">Needed</span>
              <TrendingDown className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="text-xl font-bold font-heading text-[#1b1f1c] mt-1">
              {totalDeficitUnits} <span className="text-xs font-normal text-[#6b7280]">pcs</span>
            </div>
          </div>
        </div>

        {/* Search and Filters Bar */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9ca3af]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search low stock products..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#f7f8f4] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#9ca3af] hover:text-[#1b1f1c]"
              >
                ×
              </button>
            )}
          </div>

          {/* Quick Filter Segmented Control and Sort */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 bg-[#f2f5ef] p-1 rounded-lg">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-white text-[#1b1f1c] shadow-2xs font-bold'
                    : 'text-[#4b5563] hover:text-[#1b1f1c]'
                }`}
              >
                All Low ({lowStockItems.length})
              </button>
              <button
                onClick={() => setFilterMode('out_of_stock')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  filterMode === 'out_of_stock'
                    ? 'bg-white text-[#dc2626] shadow-2xs font-bold'
                    : 'text-[#4b5563] hover:text-[#1b1f1c]'
                }`}
              >
                Out of Stock ({outOfStockCount})
              </button>
              <button
                onClick={() => setFilterMode('critical')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  filterMode === 'critical'
                    ? 'bg-white text-[#d97706] shadow-2xs font-bold'
                    : 'text-[#4b5563] hover:text-[#1b1f1c]'
                }`}
              >
                Critical ({criticalCount})
              </button>
              <button
                onClick={() => setFilterMode('low')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  filterMode === 'low'
                    ? 'bg-white text-[#1b1f1c] shadow-2xs font-bold'
                    : 'text-[#4b5563] hover:text-[#1b1f1c]'
                }`}
              >
                At Threshold ({lowCount})
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[#6b7280]">
              <span>Sort:</span>
              <Select
                inline
                selectSize="xs"
                searchable={false}
                align="right"
                aria-label="Sort low stock items"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                containerClassName="w-[155px]"
                options={[
                  { value: 'deficit', label: 'Largest Deficit' },
                  { value: 'stock_asc', label: 'Lowest Stock First' },
                  { value: 'name', label: 'Product Name (A-Z)' },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Low Stock Product List */}
        <div className="space-y-3">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center bg-[#f7f8f4] border border-[#dde5dc] rounded-xl space-y-2">
              <Package className="w-8 h-8 text-[#9ca3af] mx-auto" />
              <div className="text-xs font-bold text-[#1b1f1c]">No matching reorder items</div>
              <p className="text-[11px] text-[#6b7280]">
                {searchQuery || filterMode !== 'all'
                  ? 'Try clearing your search query or filter chips.'
                  : 'All catalog items have sufficient stock levels above their reorder points.'}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const shelves = getProductShelves(item.id);
              const percentage = item.minStockLevel > 0
                ? Math.min(100, Math.round((item.currentStock / item.minStockLevel) * 100))
                : 0;

              const isOutOfStock = item.currentStock === 0;

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-[#dde5dc] bg-white shadow-2xs hover:border-[#cbd5e1] transition-all space-y-3"
                >
                  {/* Top Bar: Title, Urgency Badge, and Stock Numbers */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-bold text-[#1b1f1c]">{item.name}</h4>
                        {isOutOfStock ? (
                          <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#fee2e2] text-[#dc2626] rounded">
                            Out of Stock
                          </span>
                        ) : item.urgency === 'critical' ? (
                          <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#fef3c7] text-[#b45309] rounded">
                            Critical
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Stock Numbers */}
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono text-[#1b1f1c]">
                        <span className={isOutOfStock ? 'text-[#dc2626]' : item.urgency === 'critical' ? 'text-[#d97706]' : 'text-[#1b1f1c]'}>
                          {item.currentStock}
                        </span>
                        <span className="text-xs font-normal text-[#6b7280]"> / {item.minStockLevel} min</span>
                      </div>
                    </div>
                  </div>

                  {/* Stock Level Progress Bar */}
                  <div className="space-y-1">
                    <div className="w-full h-1.5 bg-[#f2f5ef] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isOutOfStock
                            ? 'bg-[#dc2626] w-0'
                            : item.urgency === 'critical'
                            ? 'bg-[#d97706]'
                            : 'bg-primary'
                        }`}
                        style={{ width: `${Math.max(4, percentage)}%` }}
                      />
                    </div>
                  </div>

                  {/* Shelves & Price & Action */}
                  <div className="pt-2 border-t border-[#dde5dc]/60 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-4 text-xs">
                      {racksFeat.enabled && (
                        <div className="flex items-center gap-1.5 text-[#4b5563]">
                          <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>Shelf: <strong className="text-[#1b1f1c]">{shelves.map(s => s.shelfNumber).join(', ') || 'Unassigned'}</strong></span>
                        </div>
                      )}
                      <div className="text-[#6b7280]">
                        Price: <strong className="text-[#1b1f1c]">Rs. {item.sellingPrice.toLocaleString()}</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {onOpenMoveStock && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            onOpenMoveStock(item);
                            onClose();
                          }}
                          leftIcon={<ArrowLeftRight className="w-3 h-3 text-[#4b5563]" />}
                          className="text-xs"
                        >
                          Move
                        </Button>
                      )}

                      <Button
                        size="xs"
                        variant="primary"
                        onClick={() => setRestockProductTarget(item)}
                        leftIcon={<PackagePlus className="w-3 h-3" />}
                        className="text-xs font-semibold"
                      >
                        Update Stock
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Drawer>

    <RestockProductModal
      isOpen={!!restockProductTarget}
      onClose={() => setRestockProductTarget(null)}
      product={restockProductTarget}
    />
    </>
  );
};
