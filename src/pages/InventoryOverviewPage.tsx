import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeftRight,
  SlidersHorizontal,
  AlertTriangle,
  PlusCircle,
  Edit2,
  Trash2,
} from '../components/icons';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { StatCard } from '../components/ui/StatCard';
import { MoveStockDrawer } from '../components/drawers/MoveStockDrawer';
import { AdjustStockDrawer } from '../components/drawers/AdjustStockDrawer';
import { AddShelfModal } from '../components/drawers/AddCategoryModal';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { InventoryQuickJump } from '../components/shared/InventoryQuickJump';
import { Product, Shelf } from '../types';
import { useFeature } from '../hooks/useFeature';
import { FeatureGate } from '../components/shared/FeatureGate';
import { computeShelfStockValuation, computeStockValuation } from '../lib/financialEngine';
import { canUserViewBranchFinancials } from '../config/ownerPortal';

export const InventoryOverviewPage: React.FC = () => {
  const {
    shelves,
    products,
    inventoryLocations,
    mobileUnits,
    currentUser,
    openLowStockDrawer,
    getLowStockProducts,
    getProductStock,
    setActiveRoute,
    deleteShelf,
  } = useApp();

  const lowStockAlerts = useFeature('inventory.low_stock_alerts');
  const stockMovements = useFeature('inventory.stock_movements');
  const productsCatalog = useFeature('inventory.products_catalog');
  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const racksFeat = useFeature('inventory.racks_shelves');

  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const canViewCost =
    canViewFinancials &&
    (currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canViewProfit);
  const canManageShelves =
    (currentUser.role === 'owner' || currentUser.role === 'manager') && racksFeat.enabled;

  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [rackFilter, setRackFilter] = useState<'all' | 'stocked'>('all');

  const [isShelfModalOpen, setIsShelfModalOpen] = useState(false);
  const [shelfToEdit, setShelfToEdit] = useState<Shelf | null>(null);
  const [shelfToDelete, setShelfToDelete] = useState<Shelf | null>(null);

  const lowStockItems = getLowStockProducts ? getLowStockProducts() : [];

  const shelfData = shelves.map((shelf) => {
    const locationsOnShelf = inventoryLocations.filter((l) => l.shelfId === shelf.id && l.quantity > 0);
    const items = locationsOnShelf
      .map((l) => ({
        ...l,
        product: products.find((p) => p.id === l.productId),
      }))
      .filter((it) => it.product?.trackingType !== 'serialized');
    const shelfValuation = computeShelfStockValuation({
      shelfId: shelf.id,
      products,
      inventoryLocations,
      mobileUnits,
    });

    return {
      shelf,
      totalUnits: shelfValuation.totalAccessories,
      serializedCount: shelfValuation.availablePhones,
      skuCount: items.length,
      costValue: shelfValuation.costValue,
      sellingValue: shelfValuation.sellingValue,
      items,
    };
  });

  const stockValuation = computeStockValuation({
    products,
    getProductStock,
    mobileUnits,
    includeAccessories: productsCatalog.enabled,
    includeSerialized: mobilesFeat.enabled,
  });

  const totalInventoryUnits = stockValuation.total.totalUnits;

  const handleRequestDelete = (shelf: Shelf, totalUnits: number, serializedCount: number) => {
    if (shelves.length <= 1 || totalUnits > 0 || serializedCount > 0) {
      // Trigger the context guard directly to display the clear, actionable reason
      deleteShelf(shelf.id);
      return;
    }
    setShelfToDelete(shelf);
  };

  return (
    <div className="space-y-5">
      <InventoryQuickJump />

      <PageHeader
        title="Racks & Shelves"
        actions={
          <>
            {lowStockAlerts.enabled && lowStockItems.length > 0 && (
              <Button
                size="sm"
                variant="warning"
                onClick={openLowStockDrawer}
                leftIcon={<AlertTriangle className="w-4 h-4 text-[#d97706]" />}
              >
                Low Stock ({lowStockItems.length})
              </Button>
            )}
            {canManageShelves && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setShelfToEdit(null);
                  setIsShelfModalOpen(true);
                }}
                leftIcon={<PlusCircle className="w-4 h-4 text-primary" />}
              >
                Add Shelf
              </Button>
            )}
            {(currentUser.role === 'owner' || currentUser.role === 'manager') && (
              <FeatureGate
                feature="inventory.stock_adjustments"
                lockedBehavior="lock-button"
                lockedLabel="Adjust Stock"
              >
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedProduct(null);
                    setIsAdjustOpen(true);
                  }}
                  leftIcon={<SlidersHorizontal className="w-4 h-4 text-[#d97706]" />}
                >
                  Adjust Stock
                </Button>
              </FeatureGate>
            )}
            <FeatureGate
              feature="inventory.stock_movements"
              lockedBehavior="lock-button"
              lockedLabel="Move Stock"
            >
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setSelectedProduct(null);
                  setIsMoveOpen(true);
                }}
                leftIcon={<ArrowLeftRight className="w-4 h-4" />}
              >
                Move Stock
              </Button>
            </FeatureGate>
          </>
        }
      />

      <div className={`grid gap-3 sm:gap-4 ${canViewFinancials ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
        <StatCard
          label="Total Shelves"
          value={shelves.length}
          active={rackFilter === 'all'}
          onClick={() => setRackFilter('all')}
        />
        <StatCard
          label="Total Units"
          value={totalInventoryUnits}
          hint={`${stockValuation.accessories.totalPieces.toLocaleString()} pcs · ${stockValuation.mobiles.unitCount.toLocaleString()} phones`}
          tone="primary"
          active={rackFilter === 'stocked'}
          onClick={() =>
            setRackFilter((prev) => (prev === 'stocked' ? 'all' : 'stocked'))
          }
        />
        <StatCard
          label="Total SKUs"
          value={stockValuation.accessories.skuCount}
          onClick={productsCatalog.enabled ? () => setActiveRoute('/products') : undefined}
        />
        {canViewFinancials && (
          <StatCard
            label={canViewCost ? 'Stock Cost (Buy)' : 'Stock Selling Value'}
            value={canViewCost ? stockValuation.total.costValue : stockValuation.total.sellingValue}
            hint={
              canViewCost
                ? `Sell: Rs. ${stockValuation.total.sellingValue.toLocaleString()}`
                : undefined
            }
            isCurrency
            tone="success"
          />
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {shelfData
          .filter((r) => (rackFilter === 'stocked' ? r.totalUnits > 0 || r.serializedCount > 0 : true))
          .map(({ shelf, totalUnits, serializedCount, skuCount, costValue, sellingValue, items }) => (
          <Card
            key={shelf.id}
            className="p-4 flex flex-col justify-between space-y-3 hover:border-primary/40 transition-colors"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-primary bg-primary-light px-2 py-0.5 rounded-md border border-primary-border font-mono">
                  {shelf.shelfNumber}
                </span>
                <span className="text-xs font-mono tabular-nums font-bold text-[#1b1f1c]">
                  {[
                    totalUnits > 0 ? `${totalUnits.toLocaleString()} pcs` : '',
                    serializedCount > 0 ? `${serializedCount} phones` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Empty'}{' '}
                  · {skuCount} SKUs
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-2">
                <h3 className="font-bold text-sm text-[#1b1f1c] truncate">{shelf.name}</h3>
                {canViewFinancials && (costValue > 0 || sellingValue > 0) && (
                  <span
                    className="text-xs font-mono font-bold tabular-nums text-primary shrink-0"
                    title={
                      canViewCost
                        ? `Selling Value: Rs. ${sellingValue.toLocaleString()}`
                        : undefined
                    }
                  >
                    Rs. {(canViewCost ? costValue : sellingValue).toLocaleString()}
                  </span>
                )}
              </div>
              {shelf.description && (
                <p className="text-xs text-[#6b7280] mt-0.5 line-clamp-1">{shelf.description}</p>
              )}
            </div>

            <div className="space-y-1.5 border-t border-b border-[#dde5dc]/60 py-2.5">
              {items.length === 0 ? (
                <div className="text-xs text-[#9ca3af] py-2 text-center">Empty shelf</div>
              ) : (
                items.slice(0, 4).map((it) => (
                  <div key={it.id} className="flex items-center justify-between text-xs py-0.5 gap-2">
                    <span className="font-medium text-[#1b1f1c] truncate">
                      {it.product?.name || 'Product'}
                    </span>
                    <span className="font-bold text-[#1b1f1c] font-mono tabular-nums shrink-0">
                      {it.quantity}
                    </span>
                  </div>
                ))
              )}
              {items.length > 4 && (
                <div className="text-[11px] text-primary font-semibold pt-0.5">
                  +{items.length - 4} more
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {stockMovements.enabled && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setSelectedProduct(null);
                      setIsMoveOpen(true);
                    }}
                    leftIcon={<ArrowLeftRight className="w-3.5 h-3.5" />}
                  >
                    Move
                  </Button>
                )}
                <span className="text-[11px] text-[#6b7280] capitalize">{shelf.status}</span>
              </div>

              {canManageShelves && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShelfToEdit(shelf);
                      setIsShelfModalOpen(true);
                    }}
                    title="Edit shelf"
                    aria-label={`Edit ${shelf.shelfNumber}`}
                    className="p-1.5 rounded-lg text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRequestDelete(shelf, totalUnits, serializedCount)}
                    title={
                      totalUnits > 0
                        ? 'Move stock off this shelf before deleting'
                        : 'Delete shelf'
                    }
                    aria-label={`Delete ${shelf.shelfNumber}`}
                    className="p-1.5 rounded-lg text-[#6b7280] hover:text-[#dc2626] hover:bg-[#fee2e2] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>

      <MoveStockDrawer
        isOpen={isMoveOpen}
        onClose={() => setIsMoveOpen(false)}
        product={selectedProduct}
      />

      <AdjustStockDrawer
        isOpen={isAdjustOpen}
        onClose={() => setIsAdjustOpen(false)}
        product={selectedProduct}
      />

      <AddShelfModal
        isOpen={isShelfModalOpen}
        onClose={() => setIsShelfModalOpen(false)}
        shelf={shelfToEdit}
      />

      <ConfirmDialog
        isOpen={Boolean(shelfToDelete)}
        onClose={() => setShelfToDelete(null)}
        onConfirm={() => {
          if (shelfToDelete) {
            deleteShelf(shelfToDelete.id);
          }
          setShelfToDelete(null);
        }}
        title="Delete Shelf"
        message={
          shelfToDelete
            ? `Are you sure you want to permanently delete "${shelfToDelete.shelfNumber} - ${shelfToDelete.name}"?`
            : ''
        }
        confirmLabel="Delete Shelf"
        variant="danger"
      />
    </div>
  );
};

