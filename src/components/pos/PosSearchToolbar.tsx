import React from 'react';
import { Camera, Plus, Scan, X } from '../icons';
import { Button } from '../ui/Button';
import { PtaBadge } from '../shared/PtaBadge';
import { LockBadge } from '../shared/FeatureGate';
import { formatMobileSpecs, formatMobileUnitTitle } from '../../lib/mobileHelpers';
import { MobileUnit, Product } from '../../types';

interface PosSearchToolbarProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  isSearchFocused: boolean;
  onSearchFocusChange: (focused: boolean) => void;
  mobileSearchResults: MobileUnit[];
  searchResults: Product[];
  products: Product[];
  findMobileUnitByImei: (rawCodeOrImei: string) => MobileUnit | undefined;
  getProductStock: (productId: string) => number;
  onAddMobileUnit: (unit: MobileUnit) => void;
  onAddProduct: (product: Product, unit: 'piece' | 'dozen', count: number) => void;
  catalogMode: 'phones' | 'accessories';
  barcodeScannerEnabled: boolean;
  barcodeScannerLocked: boolean;
  onOpenCameraScanner: () => void;
  onOpenBarcodeUpgrade: () => void;
  canContextAdd: boolean;
  onContextAdd: () => void;
  wholesalePackagingEnabled: boolean;
}

export const PosSearchToolbar: React.FC<PosSearchToolbarProps> = ({
  searchInputRef,
  searchQuery,
  onSearchQueryChange,
  isSearchFocused,
  onSearchFocusChange,
  mobileSearchResults,
  searchResults,
  products,
  findMobileUnitByImei,
  getProductStock,
  onAddMobileUnit,
  onAddProduct,
  catalogMode,
  barcodeScannerEnabled,
  barcodeScannerLocked,
  onOpenCameraScanner,
  onOpenBarcodeUpgrade,
  canContextAdd,
  onContextAdd,
  wholesalePackagingEnabled,
}) => {
  const clearAndClose = () => {
    onSearchQueryChange('');
    onSearchFocusChange(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const exactMobile = findMobileUnitByImei(searchQuery);
      if (exactMobile) {
        onAddMobileUnit(exactMobile);
        clearAndClose();
      } else if (mobileSearchResults.length > 0 && searchResults.length === 0) {
        onAddMobileUnit(mobileSearchResults[0]);
        clearAndClose();
      } else if (searchResults.length > 0) {
        onAddProduct(searchResults[0], 'piece', 1);
        clearAndClose();
      } else if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const exact = products.find(
          (p) =>
            p.status === 'active' &&
            p.trackingType !== 'serialized' &&
            (p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q)
        );
        if (exact) {
          onAddProduct(exact, 'piece', 1);
          clearAndClose();
        }
      }
    } else if (e.key === 'Escape') {
      clearAndClose();
    }
  };

  return (
    <div className="bg-white p-3.5 rounded-xl border border-[#dde5dc] relative shrink-0">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Scan className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            onFocus={() => onSearchFocusChange(true)}
            onKeyDown={handleKeyDown}
            placeholder="Search or scan IMEI / barcode..."
            className="w-full h-10 pl-9 pr-8 text-sm bg-[#fcfdfa] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-[#1b1f1c]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              className="absolute inset-y-0 right-2 flex items-center text-[#9ca3af] hover:text-[#1b1f1c] cursor-pointer p-1"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {barcodeScannerEnabled ? (
          <Button
            variant="primary"
            size="md"
            onClick={onOpenCameraScanner}
            leftIcon={<Camera className="w-4 h-4" />}
            title="Camera Scanner (Alt + C)"
            aria-label="Camera Scanner"
            className="w-10 px-0 sm:w-auto sm:px-4"
          >
            <span className="hidden sm:inline">Camera</span>
          </Button>
        ) : barcodeScannerLocked ? (
          <button
            type="button"
            onClick={onOpenBarcodeUpgrade}
            title="Camera Scanner requires POS Pro Pack"
            className="h-10 px-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">Camera</span>
            <LockBadge compact />
          </button>
        ) : null}

        {canContextAdd && (
          <Button
            variant="secondary"
            size="md"
            onClick={onContextAdd}
            leftIcon={<Plus className="w-4 h-4 text-primary" />}
            title={catalogMode === 'phones' ? 'Add Phone (IMEI)' : 'Add Accessory'}
            aria-label={catalogMode === 'phones' ? 'Add Phone' : 'Add Product'}
            className="w-10 px-0 sm:w-auto sm:px-4"
          >
            <span className="hidden sm:inline">
              {catalogMode === 'phones' ? 'Add Phone' : 'Add Product'}
            </span>
          </Button>
        )}
      </div>

      {/* Live Search Autocomplete */}
      {isSearchFocused && searchQuery.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#dde5dc] rounded-xl shadow-xl z-20 max-h-80 overflow-y-auto divide-y divide-[#dde5dc]">
          {mobileSearchResults.length > 0 && (
            <div className="bg-[#f7f8f4] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
              Phones
            </div>
          )}
          {mobileSearchResults.map((unit) => {
            const specLabel = formatMobileSpecs(unit, {
              includePhoneType: unit.phoneType !== 'iphone',
              includePta: false,
              includeBhSuffix: false,
            });
            return (
              <div
                key={unit.id}
                onClick={() => {
                  onAddMobileUnit(unit);
                  clearAndClose();
                }}
                className="p-3 hover:bg-[#eef5ef] flex items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-[#1b1f1c] truncate">
                    {formatMobileUnitTitle(unit)}
                    {specLabel ? ` · ${specLabel}` : ''}
                  </div>
                  <div className="text-xs text-[#4b5563] font-mono tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>{unit.imei} ·</span>
                    <PtaBadge status={unit.ptaStatus} imgClassName="h-3.5 w-auto" />
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {unit.sellingPrice > 0 ? (
                    <span className="text-sm font-bold font-mono tabular-nums text-primary">
                      Rs. {unit.sellingPrice.toLocaleString()}
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-[#92400e] bg-[#fffbeb] border border-[#fde68a] px-2 py-0.5 rounded-md whitespace-nowrap">
                      Set Price
                    </span>
                  )}
                  <span className="px-2.5 py-1 text-xs font-bold rounded-lg bg-primary text-white">+</span>
                </div>
              </div>
            );
          })}

          {searchResults.length > 0 && mobileSearchResults.length > 0 && (
            <div className="bg-[#f7f8f4] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4b5563]">
              Accessories
            </div>
          )}

          {searchResults.length > 0 ? (
            searchResults.map((product) => {
              const stock = getProductStock(product.id);
              return (
                <div
                  key={product.id}
                  className="p-3 hover:bg-[#f2f5ef] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div
                    className="flex-1 min-w-0"
                    onClick={() => {
                      onAddProduct(product, 'piece', 1);
                      clearAndClose();
                    }}
                  >
                    <div className="font-bold text-sm text-[#1b1f1c] truncate">{product.name}</div>
                    <div className="text-xs text-[#6b7280]">
                      {product.brandName} · {stock > 0 ? `${stock} left` : 'Out'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-bold font-mono tabular-nums text-primary mr-1">
                      Rs. {product.sellingPrice.toLocaleString()}
                    </span>
                    {stock > 0 && (
                      <>
                        <Button
                          size="xs"
                          variant="primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddProduct(product, 'piece', 1);
                            clearAndClose();
                          }}
                        >
                          +Pc
                        </Button>
                        {wholesalePackagingEnabled && (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddProduct(product, 'dozen', 1);
                              clearAndClose();
                            }}
                          >
                            +Doz
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          ) : mobileSearchResults.length === 0 ? (
            <div className="p-4 text-center space-y-2">
              <p className="text-xs text-[#6b7280]">No match for &quot;{searchQuery}&quot;</p>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  onSearchFocusChange(false);
                  onContextAdd();
                }}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                {catalogMode === 'phones' ? 'Add Phone' : `Add "${searchQuery}"`}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
