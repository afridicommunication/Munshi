import React, { useState, useMemo, useEffect } from 'react';
import { Product, ProductPackagingUnit, MobileUnit, PtaStatus } from '../../types';
import { useApp } from '../../context/AppContext';
import { Plus, Smartphone, Package, ShoppingCart, PauseCircle, Check, X, Lock } from '../icons';
import { Tabs } from '../ui/Tabs';
import { Select } from '../ui/Select';
import { PtaBadge } from '../shared/PtaBadge';
import { LockBadge } from '../shared/FeatureGate';
import { formatMobileSpecs, formatMobileUnitTitle } from '../../lib/mobileHelpers';
import { getCatalogModuleLabel } from '../../lib/featureFlags';
import { useFeature } from '../../hooks/useFeature';

interface SplitPosPickerProps {
  mode?: 'phones' | 'accessories';
  onModeChange?: (mode: 'phones' | 'accessories') => void;
  onAddAccessory: (product: Product, unit: ProductPackagingUnit, count: number) => void;
  onRemoveAccessory?: (product: Product) => void;
  onAddMobileUnit: (unit: MobileUnit) => void;
  onRemoveMobileUnit?: (unit: MobileUnit) => void;
  cartProductIds: Record<string, number>;
  cartUnitIds: Set<string>;
  parkedUnitIds: Set<string>;
}

export const SplitPosPicker: React.FC<SplitPosPickerProps> = ({
  mode: controlledMode,
  onModeChange,
  onAddAccessory,
  onRemoveAccessory,
  onAddMobileUnit,
  onRemoveMobileUnit,
  cartProductIds,
  cartUnitIds,
  parkedUnitIds,
}) => {
  const { products, mobileUnits, categories, getProductStock, getProductShelves, resolvedFeatures } = useApp();
  const catalogLabel = getCatalogModuleLabel(resolvedFeatures);

  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const productsFeat = useFeature('inventory.products_catalog');
  const wholesalePackagingFeat = useFeature('inventory.wholesale_packaging');
  const racksFeat = useFeature('inventory.racks_shelves');

  const [internalMode, setInternalMode] = useState<'phones' | 'accessories'>(
    mobilesFeat.enabled ? 'phones' : 'accessories'
  );
  const [visibleCount, setVisibleCount] = useState(48);
  const rawMode = controlledMode ?? internalMode;
  const mode: 'phones' | 'accessories' =
    rawMode === 'phones' && !mobilesFeat.enabled && productsFeat.enabled
      ? 'accessories'
      : rawMode === 'accessories' && !productsFeat.enabled && mobilesFeat.enabled
        ? 'phones'
        : rawMode;

  const setMode = (next: 'phones' | 'accessories') => {
    if (next === 'phones' && !mobilesFeat.enabled) {
      if (mobilesFeat.locked) mobilesFeat.openUpgrade();
      return;
    }
    if (next === 'accessories' && !productsFeat.enabled) {
      if (productsFeat.locked) productsFeat.openUpgrade();
      return;
    }
    setInternalMode(next);
    onModeChange?.(next);
  };

  const [selectedModel, setSelectedModel] = useState<string>('all');
  const [selectedPta, setSelectedPta] = useState<'all' | PtaStatus>('all');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedUnit, setSelectedUnit] = useState<ProductPackagingUnit>('piece');

  useEffect(() => {
    if (!wholesalePackagingFeat.enabled && selectedUnit !== 'piece') {
      setSelectedUnit('piece');
    }
  }, [wholesalePackagingFeat.enabled, selectedUnit]);

  useEffect(() => {
    if (rawMode !== mode) {
      setInternalMode(mode);
      onModeChange?.(mode);
    }
  }, [rawMode, mode, onModeChange]);

  const availablePhones = useMemo(
    () => (mobileUnits || []).filter((u) => u.status === 'available'),
    [mobileUnits]
  );

  const phoneModels = useMemo(() => {
    const counts = new Map<string, number>();
    availablePhones.forEach((u) => {
      counts.set(u.modelName, (counts.get(u.modelName) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [availablePhones]);

  const filteredPhones = useMemo(() => {
    return availablePhones.filter((u) => {
      if (selectedModel !== 'all' && u.modelName !== selectedModel) return false;
      if (selectedPta !== 'all' && u.ptaStatus !== selectedPta) return false;
      return true;
    });
  }, [availablePhones, selectedModel, selectedPta]);

  const activeAccessories = useMemo(
    () => products.filter((p) => p.status === 'active' && p.trackingType !== 'serialized'),
    [products]
  );

  const accessoryCategories = useMemo(() => {
    return categories
      .filter((c) => c.status === 'active')
      .map((c) => ({
        ...c,
        count: activeAccessories.filter((p) => p.categoryId === c.id).length,
      }))
      .filter((c) => c.count > 0);
  }, [categories, activeAccessories]);

  const filteredAccessories = useMemo(() => {
    if (activeCategory === 'all') return activeAccessories;
    return activeAccessories.filter((p) => p.categoryId === activeCategory);
  }, [activeAccessories, activeCategory]);

  const phoneModelTabs = useMemo(
    () => [
      { id: 'all', label: 'All Models', count: availablePhones.length },
      ...phoneModels.map(([modelName, count]) => ({
        id: modelName,
        label: modelName.replace(/^Apple\s+/i, ''),
        count,
      })),
    ],
    [availablePhones.length, phoneModels]
  );

  const accessoryCategoryTabs = useMemo(
    () => [
      { id: 'all', label: 'All Categories', count: activeAccessories.length },
      ...accessoryCategories.map((cat) => ({
        id: cat.id,
        label: cat.name,
        count: cat.count,
      })),
    ],
    [activeAccessories.length, accessoryCategories]
  );

  if (!mobilesFeat.enabled && !productsFeat.enabled) {
    const anyLocked = mobilesFeat.locked || productsFeat.locked;
    return (
      <div className="bg-white p-6 rounded-xl border border-[#dde5dc] flex flex-col items-center justify-center text-center gap-3 lg:flex-1">
        <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h3 className="text-sm font-bold text-[#1b1f1c]">No Product Catalog Active</h3>
          <p className="text-xs text-[#6b7280]">
            {anyLocked
              ? 'Enable Serialized Mobile Phones or Warehouse & Stock Pack to pick items in POS.'
              : 'Both Phones (IMEI) and Accessories Catalog modules are disabled for this shop.'}
          </p>
        </div>
        {anyLocked && (
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {mobilesFeat.locked && (
              <button
                type="button"
                onClick={mobilesFeat.openUpgrade}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Unlock Phones</span>
                <LockBadge compact />
              </button>
            )}
            {productsFeat.locked && (
              <button
                type="button"
                onClick={productsFeat.openUpgrade}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Unlock {catalogLabel.title}</span>
                <LockBadge compact />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const showCatalogSwitcher = !mobilesFeat.disabled && !productsFeat.disabled;

  return (
    <div className="bg-white p-4 rounded-xl border border-[#dde5dc] flex flex-col gap-3.5 lg:flex-1 lg:min-h-0 lg:overflow-hidden">
      {/* Main Switcher: Phones vs Accessories */}
      <div className="space-y-2.5 pb-3 border-b border-[#dde5dc] shrink-0">
        {showCatalogSwitcher && (
          <div className="grid grid-cols-2 gap-1.5 bg-[#f2f5ef] p-1 rounded-xl" role="tablist" aria-label="Catalog type">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'phones' && mobilesFeat.enabled}
              onClick={() => setMode('phones')}
              className={`h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${mobilesFeat.locked
                  ? 'text-amber-800 hover:bg-amber-50'
                  : mode === 'phones'
                    ? 'bg-white text-primary shadow-2xs'
                    : 'text-[#4b5563] hover:text-[#1b1f1c]'
                }`}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Phones</span>
              {mobilesFeat.locked ? (
                <LockBadge compact />
              ) : (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f2f5ef] text-[#4b5563]">
                  {availablePhones.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'accessories' && productsFeat.enabled}
              onClick={() => setMode('accessories')}
              className={`h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${productsFeat.locked
                  ? 'text-amber-800 hover:bg-amber-50'
                  : mode === 'accessories'
                    ? 'bg-white text-primary shadow-2xs'
                    : 'text-[#4b5563] hover:text-[#1b1f1c]'
                }`}
            >
              <Package className="w-4 h-4 shrink-0" />
              <span>{catalogLabel.shortTitle}</span>
              {productsFeat.locked ? (
                <LockBadge compact />
              ) : (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f2f5ef] text-[#4b5563]">
                  {activeAccessories.length}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Context Filter Row */}
        {mode === 'phones' && mobilesFeat.enabled ? (
          <div className="flex flex-wrap items-center gap-2">
            {/* PTA Status: 4 fixed options -> styled Select without search */}
            <Select
              inline
              selectSize="sm"
              searchable={false}
              aria-label="PTA status"
              value={selectedPta}
              onChange={(e) => setSelectedPta(e.target.value as 'all' | PtaStatus)}
              containerClassName="flex-1 sm:flex-none min-w-[140px]"
              className="bg-[#f7f8f4] font-semibold"
              options={[
                { value: 'all', label: 'All PTA' },
                { value: 'PTA Approved', label: 'PTA Approved' },
                { value: 'Non-PTA', label: 'Non-PTA' },
                { value: 'JV / Locked', label: 'JV / Locked' },
              ]}
            />

            {/* Phone Models: searchable Select */}
            <Select
              inline
              selectSize="sm"
              searchable
              searchPlaceholder="Search phone models..."
              aria-label="Phone model"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              containerClassName="flex-1 sm:flex-none min-w-[170px]"
              className="bg-[#f7f8f4] font-semibold"
              options={phoneModelTabs.map((t) => ({
                value: t.id,
                label: `${t.label} (${t.count})`,
              }))}
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {/* Accessory Categories: searchable Select */}
            <Select
              inline
              selectSize="sm"
              searchable
              searchPlaceholder="Search categories..."
              aria-label="Accessory category"
              value={activeCategory}
              onChange={(e) => setActiveCategory(e.target.value)}
              containerClassName="flex-1 sm:flex-none min-w-[180px]"
              className="bg-[#f7f8f4] font-semibold"
              options={accessoryCategoryTabs.map((t) => ({
                value: t.id,
                label: `${t.label} (${t.count})`,
              }))}
            />

            {/* Add Unit: gated by wholesale packaging flag */}
            {wholesalePackagingFeat.enabled && (
              <Tabs
                ariaLabel="Unit"
                size="sm"
                tone="surface"
                activeTab={selectedUnit}
                onChange={(u) => setSelectedUnit(u as ProductPackagingUnit)}
                tabs={[
                  { id: 'piece', label: '1 Pc' },
                  { id: 'dozen', label: '1 Doz' },
                  { id: 'carton', label: '1 Ctn' },
                ]}
              />
            )}
          </div>
        )}
      </div>

      {/* PHONES GRID */}
      {mode === 'phones' && mobilesFeat.enabled && (
        <>
          {filteredPhones.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6b7280] border border-dashed border-[#dde5dc] rounded-xl bg-[#fcfdfa]">
              No phones match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 lg:flex-1 lg:min-h-0 lg:overflow-y-auto content-start pr-1">
              {filteredPhones.slice(0, visibleCount).map((unit) => {
                const isInCart = cartUnitIds.has(unit.id);
                const isParked = parkedUnitIds.has(unit.id);
                const canAdd = !isInCart && !isParked;

                return (
                  <div
                    key={unit.id}
                    role={canAdd ? 'button' : undefined}
                    tabIndex={canAdd ? 0 : undefined}
                    onClick={() => {
                      if (canAdd) onAddMobileUnit(unit);
                    }}
                    onKeyDown={(e) => {
                      if (canAdd && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onAddMobileUnit(unit);
                      }
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2.5 select-none ${isInCart
                        ? 'bg-primary-light/40 border-primary cursor-default'
                        : isParked
                          ? 'bg-[#fffbeb] border-[#fde68a] opacity-80 cursor-not-allowed'
                          : 'bg-[#fcfdfa] border-[#dde5dc] hover:border-primary hover:bg-primary-light/20 cursor-pointer active:scale-[0.98]'
                      }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold text-[#1b1f1c] leading-snug">
                          {formatMobileUnitTitle(unit)}
                        </span>
                        {isInCart ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary shrink-0">
                            <Check className="w-3.5 h-3.5" />
                            Added
                          </span>
                        ) : isParked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#b45309] shrink-0">
                            <PauseCircle className="w-3.5 h-3.5" />
                            Parked
                          </span>
                        ) : null}
                      </div>

                      {(() => {
                        const specsText = formatMobileSpecs(unit, {
                          includePhoneType: unit.phoneType !== 'iphone',
                          includePta: false,
                          includeBhSuffix: false,
                        });
                        return specsText ? (
                          <div className="text-xs text-[#4b5563]">{specsText}</div>
                        ) : null;
                      })()}

                      <div className="text-xs font-mono tabular-nums text-[#6b7280] flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1b1f1c]">···{unit.imei.slice(-6)}</span>
                        <PtaBadge status={unit.ptaStatus} imgClassName="h-4 w-auto" />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#dde5dc]/80 flex items-center justify-between gap-2">
                      <div>
                        {unit.sellingPrice > 0 ? (
                          <div className="text-sm font-extrabold font-mono tabular-nums text-primary whitespace-nowrap">
                            Rs. {unit.sellingPrice.toLocaleString()}
                          </div>
                        ) : (
                          <div className="text-xs font-bold text-[#d97706] whitespace-nowrap">
                            Set Price at Sale
                          </div>
                        )}
                        <div className="text-[11px] text-[#6b7280] font-mono">{unit.lotNumber}</div>
                      </div>

                      {isInCart ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveMobileUnit?.(unit);
                          }}
                          title="Remove from cart"
                          aria-label={`Remove ${unit.modelName} from cart`}
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer bg-[#fef2f2] text-[#dc2626] border border-[#fecaca] hover:bg-[#dc2626] hover:text-white hover:border-[#dc2626] active:scale-95"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      ) : (
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${isParked
                              ? 'bg-[#fef3c7] text-[#b45309]'
                              : 'bg-primary text-white shadow-2xs'
                            }`}
                        >
                          {isParked ? (
                            <PauseCircle className="w-4 h-4" />
                          ) : (
                            <Plus className="w-4 h-4" />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredPhones.length > visibleCount && (
                <div className="col-span-full flex justify-center py-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 48)}
                    className="px-4 py-2 text-xs font-semibold text-primary bg-primary-light/30 hover:bg-primary-light/50 border border-primary/30 rounded-lg cursor-pointer transition-colors"
                  >
                    Show more ({filteredPhones.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ACCESSORIES GRID */}
      {mode === 'accessories' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 lg:flex-1 lg:min-h-0 lg:overflow-y-auto content-start pr-1">
          {filteredAccessories.slice(0, visibleCount).map((product) => {
            const totalStock = getProductStock(product.id);
            const shelves = getProductShelves(product.id);
            const primaryRack = shelves[0]?.shelfNumber || 'General';
            const isOutOfStock = totalStock <= 0;
            const isLowStock = totalStock > 0 && totalStock <= (product.minStockLevel || 10);
            const inCartCount = cartProductIds[product.id] ?? 0;

            const multiplier =
              selectedUnit === 'dozen' ? 12 : selectedUnit === 'carton' ? product.cartonPackSize || 50 : 1;
            const displayedPrice =
              selectedUnit === 'dozen' && product.dozenPrice
                ? product.dozenPrice
                : selectedUnit === 'carton' && product.cartonPrice
                  ? product.cartonPrice
                  : product.sellingPrice * multiplier;

            return (
              <div
                key={product.id}
                role={!isOutOfStock ? 'button' : undefined}
                tabIndex={!isOutOfStock ? 0 : undefined}
                onClick={() => {
                  if (!isOutOfStock) onAddAccessory(product, selectedUnit, 1);
                }}
                onKeyDown={(e) => {
                  if (!isOutOfStock && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onAddAccessory(product, selectedUnit, 1);
                  }
                }}
                className={`p-3.5 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2.5 select-none ${isOutOfStock
                    ? 'bg-[#f9fafb] border-[#e5e7eb] opacity-60 cursor-not-allowed'
                    : inCartCount > 0
                      ? 'bg-primary-light/25 border-primary hover:bg-primary-light/40 cursor-pointer active:scale-[0.98]'
                      : 'bg-[#fcfdfa] border-[#dde5dc] hover:border-primary hover:bg-primary-light/20 cursor-pointer active:scale-[0.98]'
                  }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#6b7280] truncate">
                      {product.brandName || 'Accessory'}{racksFeat.enabled ? ` · ${primaryRack}` : ''}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-bold shrink-0 ${isOutOfStock
                          ? 'text-[#dc2626]'
                          : isLowStock
                            ? 'text-[#d97706]'
                            : 'text-[#16a34a]'
                        }`}
                    >
                      {isOutOfStock ? 'Out' : `${totalStock}`}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-[#1b1f1c] line-clamp-2 leading-snug">
                    {product.name}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#dde5dc]/80 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                  <div className="flex items-baseline gap-0.5 shrink-0 whitespace-nowrap">
                    <span className="text-[13px] font-extrabold font-mono tabular-nums text-primary">
                      Rs. {displayedPrice.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-[#6b7280]">
                      /{selectedUnit === 'dozen' ? 'doz' : selectedUnit === 'carton' ? 'ctn' : 'pc'}
                    </span>
                  </div>

                  {inCartCount > 0 ? (
                    <div className="flex items-center gap-1 shrink-0 ml-auto">
                      <span
                        className="inline-flex items-center gap-0.5 text-[11px] font-bold font-mono tabular-nums text-primary pr-0.5"
                        title={`${inCartCount} in cart`}
                      >
                        <ShoppingCart className="w-3 h-3 shrink-0" />
                        <span>{inCartCount}</span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveAccessory?.(product);
                        }}
                        title="Remove from cart"
                        aria-label={`Remove ${product.name} from cart`}
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer bg-[#fef2f2] text-[#dc2626] border border-[#fecaca] hover:bg-[#dc2626] hover:text-white hover:border-[#dc2626] active:scale-95"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-primary text-white shadow-2xs"
                        aria-hidden="true"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  ) : (
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isOutOfStock ? 'bg-gray-200 text-gray-400' : 'bg-primary text-white shadow-2xs'
                        }`}
                    >
                      <Plus className="w-4 h-4" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {filteredAccessories.length > visibleCount && (
            <div className="col-span-full flex justify-center py-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 48)}
                className="px-4 py-2 text-xs font-semibold text-primary bg-primary-light/30 hover:bg-primary-light/50 border border-primary/30 rounded-lg cursor-pointer transition-colors"
              >
                Show more ({filteredAccessories.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
