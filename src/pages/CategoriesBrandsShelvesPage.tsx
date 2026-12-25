import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  PlusCircle,
  Edit2,
} from '../components/icons';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/Button';
import { Tabs, type TabItem } from '../components/ui/Tabs';
import { StatusBadge } from '../components/shared/StatusBadge';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { AddCategoryModal, AddBrandModal, AddShelfModal } from '../components/drawers/AddCategoryModal';
import { Category, Brand, Shelf } from '../types';
import { useFeature } from '../hooks/useFeature';
import { LockBadge } from '../components/shared/FeatureGate';

export const CategoriesBrandsShelvesPage: React.FC<{ initialTab?: string }> = ({
  initialTab = 'categories',
}) => {
  const {
    categories,
    brands,
    shelves,
    products,
    inventoryLocations,
    currentUser,
    deleteShelf,
    deleteCategory,
    deleteBrand,
  } = useApp();
  const catalogFeat = useFeature('catalog.categories_brands');
  const racksFeat = useFeature('inventory.racks_shelves');
  const canManageShelves = currentUser.role === 'owner' || currentUser.role === 'manager';

  const [activeTab, setActiveTab] = useState(initialTab);

  const tabConfigs = useMemo(
    () =>
      [
        {
          id: 'categories',
          label: 'Categories',
          count: categories.length,
          feature: catalogFeat,
        },
        {
          id: 'brands',
          label: 'Brands',
          count: brands.length,
          feature: catalogFeat,
        },
        {
          id: 'shelves',
          label: 'Racks',
          count: shelves.length,
          feature: racksFeat,
        },
      ].filter((t) => !t.feature.disabled),
    [categories.length, brands.length, shelves.length, catalogFeat, racksFeat]
  );

  useEffect(() => {
    const current = tabConfigs.find((t) => t.id === activeTab);
    if (!current || !current.feature.enabled) {
      const firstEnabled = tabConfigs.find((t) => t.feature.enabled);
      if (firstEnabled && firstEnabled.id !== activeTab) {
        setActiveTab(firstEnabled.id);
      }
    }
  }, [activeTab, tabConfigs]);

  // Modals state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

  const [isBrandModalOpen, setIsBrandModalOpen] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);

  const [isShelfModalOpen, setIsShelfModalOpen] = useState(false);
  const [selectedShelf, setSelectedShelf] = useState<Shelf | null>(null);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white px-4 sm:px-5 py-4 rounded-2xl border border-[#dde5dc]">
        <h1 className="text-lg sm:text-xl font-bold font-heading text-[#1b1f1c]">Catalog &amp; Racks</h1>

        <div className="flex items-center gap-2">
          {activeTab === 'categories' && catalogFeat.enabled && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setSelectedCategory(null);
                setIsCategoryModalOpen(true);
              }}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Add Category
            </Button>
          )}

          {activeTab === 'brands' && catalogFeat.enabled && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setSelectedBrand(null);
                setIsBrandModalOpen(true);
              }}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Add Brand
            </Button>
          )}

          {activeTab === 'shelves' && racksFeat.enabled && canManageShelves && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setSelectedShelf(null);
                setIsShelfModalOpen(true);
              }}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Add Shelf
            </Button>
          )}
        </div>
      </div>

      {/* Tabs (<= 3 stays inline segmented control) */}
      <Tabs
        tabs={tabConfigs.map(
          (t): TabItem => ({
            id: t.id,
            label: t.label,
            count: t.count,
            locked: t.feature.locked,
            badge: t.feature.locked ? <LockBadge compact /> : undefined,
          })
        )}
        activeTab={activeTab}
        onChange={(nextId) => {
          const target = tabConfigs.find((t) => t.id === nextId);
          if (target?.feature.locked) {
            target.feature.openUpgrade();
            return;
          }
          setActiveTab(nextId);
        }}
      />

      {/* Tab 1: Categories */}
      {activeTab === 'categories' && catalogFeat.enabled && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((c) => {
            const productCount = products.filter((p) => p.categoryId === c.id).length;
            return (
              <Card key={c.id} className="p-5 flex flex-col justify-between space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-[#1b1f1c]">{c.name}</h3>
                    <p className="text-xs text-[#6b7280] mt-0.5">{c.description || 'General accessory group'}</p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#dde5dc]/60 text-xs">
                  <span className="font-semibold text-primary">{productCount} Products</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setSelectedCategory(c);
                        setIsCategoryModalOpen(true);
                      }}
                      title="Edit category"
                      aria-label={`Edit ${c.name}`}
                      className="p-1.5 hover:bg-[#f2f5ef] text-[#4b5563] hover:text-[#1b1f1c] rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {canManageShelves && (
                      <ConfirmDeleteButton
                        ariaLabel={`Delete category ${c.name}`}
                        onConfirm={() => {
                          deleteCategory(c.id);
                        }}
                      />
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Tab 2: Brands */}
      {activeTab === 'brands' && catalogFeat.enabled && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {brands.map((b) => {
            const productCount = products.filter((p) => p.brandId === b.id).length;
            return (
              <Card key={b.id} className="p-5 flex flex-col justify-between space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-[#1b1f1c]">{b.name}</h3>
                    <span className="text-[11px] text-[#6b7280]">Accessories Partner</span>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#dde5dc]/60 text-xs">
                  <span className="font-semibold text-primary">{productCount} Products</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setSelectedBrand(b);
                        setIsBrandModalOpen(true);
                      }}
                      title="Edit brand"
                      aria-label={`Edit ${b.name}`}
                      className="p-1.5 hover:bg-[#f2f5ef] text-[#4b5563] hover:text-[#1b1f1c] rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {canManageShelves && (
                      <ConfirmDeleteButton
                        ariaLabel={`Delete brand ${b.name}`}
                        onConfirm={() => {
                          deleteBrand(b.id);
                        }}
                      />
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Tab 3: Shelves */}
      {activeTab === 'shelves' && racksFeat.enabled && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shelves.map((s) => {
            const units = inventoryLocations
              .filter((l) => l.shelfId === s.id)
              .reduce((sum, l) => sum + l.quantity, 0);
            return (
              <Card key={s.id} className="p-5 flex flex-col justify-between space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono font-bold text-xs text-primary bg-primary-light px-2 py-0.5 rounded border border-primary-border">
                      {s.shelfNumber}
                    </span>
                    <h3 className="font-bold text-sm text-[#1b1f1c] mt-2">{s.name}</h3>
                    <p className="text-xs text-[#6b7280]">{s.description || 'Warehouse bay'}</p>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#dde5dc]/60 text-xs">
                  <span className="font-bold text-[#1b1f1c]">{units.toLocaleString()} units stored</span>
                  {canManageShelves && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedShelf(s);
                          setIsShelfModalOpen(true);
                        }}
                        title="Edit shelf"
                        aria-label={`Edit ${s.shelfNumber}`}
                        className="p-1.5 hover:bg-[#f2f5ef] text-[#4b5563] hover:text-[#1b1f1c] rounded-lg transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <ConfirmDeleteButton
                        ariaLabel={`Delete shelf ${s.shelfNumber}`}
                        disabled={shelves.length <= 1}
                        onConfirm={() => {
                          deleteShelf(s.id);
                        }}
                      />
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <AddCategoryModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        category={selectedCategory}
      />

      <AddBrandModal
        isOpen={isBrandModalOpen}
        onClose={() => setIsBrandModalOpen(false)}
        brand={selectedBrand}
      />

      <AddShelfModal
        isOpen={isShelfModalOpen}
        onClose={() => setIsShelfModalOpen(false)}
        shelf={selectedShelf}
      />
    </div>
  );
};
