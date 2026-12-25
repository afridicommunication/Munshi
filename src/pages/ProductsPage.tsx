import React, { useState, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { getCatalogModuleLabel } from '../lib/featureFlags';
import {
  PlusCircle,
  Edit2,
  ArrowLeftRight,
  SlidersHorizontal,
  AlertTriangle,
  ShoppingCart,
  PackagePlus,
} from '../components/icons';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageSection';
import { StatCard } from '../components/ui/StatCard';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { StatusBadge } from '../components/shared/StatusBadge';
import { InventoryQuickJump } from '../components/shared/InventoryQuickJump';
import { AddEditProductDrawer } from '../components/drawers/AddEditProductDrawer';
import { MoveStockDrawer } from '../components/drawers/MoveStockDrawer';
import { AdjustStockDrawer } from '../components/drawers/AdjustStockDrawer';
import { RestockProductModal } from '../components/modals/RestockProductModal';
import { Product } from '../types';
import { computeStockValuation } from '../lib/financialEngine';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
} from '../components/shared/DateRangeFilter';
import { useDebouncedValue } from '../hooks/useHardening';
import { matchesSearch } from '../lib/hardening';
import { useFeature } from '../hooks/useFeature';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import {
  fetchPaginatedProductsApi,
  PaginatedProductItem,
} from '../lib/apiAdapter';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';
import {
  canUserViewBranchFinancials,
  isRestrictedBranchStaff,
} from '../config/ownerPortal';

export const ProductsPage: React.FC = () => {
  const {
    products,
    categories,
    brands,
    getProductStock,
    getProductShelves,
    deleteProduct,
    currentUser,
    openLowStockDrawer,
    getLowStockProducts,
    setActiveRoute,
    resolvedFeatures,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();
  const catalogLabel = getCatalogModuleLabel(resolvedFeatures);

  const lowStockAlerts = useFeature('inventory.low_stock_alerts');
  const wholesalePackaging = useFeature('inventory.wholesale_packaging');
  const racksShelves = useFeature('inventory.racks_shelves');
  const posCheckout = useFeature('pos.checkout');
  const stockMovements = useFeature('inventory.stock_movements');
  const stockAdjustments = useFeature('inventory.stock_adjustments');
  const categoriesBrands = useFeature('catalog.categories_brands');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });

  const lowStockItems = getLowStockProducts ? getLowStockProducts() : [];

  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [productToEdit, setProductToEdit] = useState<Product | null>(null);
  const [productToMove, setProductToMove] = useState<Product | null>(null);
  const [productToAdjust, setProductToAdjust] = useState<Product | null>(null);

  const [restockTarget, setRestockTarget] = useState<Product | null>(null);

  const openQuickRestock = (product: Product) => {
    setRestockTarget(product);
  };

  const isStaff = isRestrictedBranchStaff(currentUser.role);
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const canViewCost =
    canViewFinancials &&
    (currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canViewProfit);

  const debouncedQuery = useDebouncedValue(searchQuery, 150);

  const canUseServerProducts =
    isCloudSession &&
    isOnline &&
    backendConfig.mode === 'hybrid' &&
    stockFilter === 'all' &&
    dateFilter.preset === 'all';

  const fetchServerProducts = useCallback(
    (page: number) =>
      fetchPaginatedProductsApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        categoryId: categoryFilter !== 'all' ? categoryFilter : undefined,
        brandId: brandFilter !== 'all' ? brandFilter : undefined,
        shopId: activeShop?.shopId,
      }),
    [
      backendConfig.apiBaseUrl,
      debouncedQuery,
      categoryFilter,
      brandFilter,
      activeShop?.shopId,
    ]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (p.trackingType === 'serialized') return false;

      const stock = getProductStock(p.id);
      const isMatch = matchesSearch(
        debouncedQuery,
        p.name,
        p.sku,
        p.barcode,
        p.brandName,
        p.categoryName
      );

      const matchesCat = categoryFilter === 'all' || p.categoryId === categoryFilter;
      const matchesBrand = brandFilter === 'all' || p.brandId === brandFilter;

      let matchesStock = true;
      if (stockFilter === 'low') matchesStock = stock <= p.minStockLevel;
      if (stockFilter === 'out') matchesStock = stock === 0;
      if (stockFilter === 'in_stock') matchesStock = stock > p.minStockLevel;

      const matchesDate =
        dateFilter.preset === 'all' ||
        isDateInRange(p.updatedAt, dateFilter) ||
        isDateInRange(p.createdAt, dateFilter);

      return isMatch && matchesCat && matchesBrand && matchesStock && matchesDate;
    });
  }, [products, debouncedQuery, categoryFilter, brandFilter, stockFilter, dateFilter, getProductStock]);

  const optimisticProducts = useMemo<PaginatedProductItem[]>(
    () =>
      filteredProducts.map((p) => ({
        ...p,
        totalStock: getProductStock(p.id),
        shelves: getProductShelves(p.id),
      })),
    [filteredProducts, getProductStock, getProductShelves]
  );

  const serverProducts = useServerPaginatedQuery<PaginatedProductItem>({
    canFetch: canUseServerProducts,
    fetcher: fetchServerProducts,
    cachePrefix: 'products',
    defaultServerMode: true,
    optimisticItems: optimisticProducts,
    getId: (p) => p.id,
    deps: [debouncedQuery, categoryFilter, brandFilter, activeShop?.shopId],
  });

  const usingServerProducts = canUseServerProducts && serverProducts.serverMode;

  const overallValuation = useMemo(
    () =>
      computeStockValuation({
        products,
        getProductStock,
        includeSerialized: false,
      }),
    [products, getProductStock]
  );

  const filteredValuation = useMemo(
    () =>
      computeStockValuation({
        products: filteredProducts,
        getProductStock,
        includeSerialized: false,
      }),
    [filteredProducts, getProductStock]
  );

  const hasActiveFilters =
    categoryFilter !== 'all' ||
    brandFilter !== 'all' ||
    stockFilter !== 'all' ||
    dateFilter.preset !== 'all' ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setBrandFilter('all');
    setStockFilter('all');
    setDateFilter({ preset: 'all' });
  };

  const columns: Column<Product>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Item',
        sortable: true,
        render: (p) => (
          <div className="min-w-0 max-w-[260px]">
            <div
              dir="auto"
              title={p.name}
              className="font-bold text-xs sm:text-sm text-[#1b1f1c] truncate"
            >
              {p.name}
            </div>
            <div className="text-[11px] text-[#6b7280] mt-0.5 flex items-center gap-1.5 flex-wrap">
              {p.brandName && <span className="font-medium text-[#4b5563]">{p.brandName}</span>}
              {p.brandName && <span>·</span>}
              <span>{p.categoryName}</span>
              {wholesalePackaging.enabled && (
                <>
                  <span>·</span>
                  <span className="font-mono text-[#4b5563]">1 Ctn = {p.cartonPackSize || 50}</span>
                </>
              )}
            </div>
          </div>
        ),
      },
      ...(racksShelves.enabled
        ? [
          {
            key: 'shelves',
            header: 'Racks',
            sortable: true,
            sortValue: (p: Product) =>
              getProductShelves(p.id)
                .map((s) => s.shelfNumber)
                .join(','),
            render: (p: Product) => {
              const assignedShelves = getProductShelves(p.id);
              if (assignedShelves.length === 0) {
                return <span className="text-xs text-[#9ca3af]">—</span>;
              }
              return (
                <div className="text-xs font-mono tabular-nums text-[#374151]">
                  {assignedShelves.map((s) => `${s.shelfNumber} (${s.quantity})`).join(' · ')}
                </div>
              );
            },
          },
        ]
        : []),
      ...(canViewCost
        ? [
          {
            key: 'purchaseCost',
            header: 'Cost',
            align: 'right' as const,
            sortable: true,
            sortValue: (p: Product) => p.purchaseCost,
            render: (p: Product) => (
              <span className="text-xs text-[#6b7280] font-mono tabular-nums whitespace-nowrap">
                Rs. {p.purchaseCost.toLocaleString()}
              </span>
            ),
          },
        ]
        : []),
      {
        key: 'sellingPrice',
        header: 'Rates',
        align: 'right',
        sortable: true,
        sortValue: (p) => p.sellingPrice,
        render: (p) => {
          const pack = p.cartonPackSize || 50;
          const dozPrice = p.dozenPrice || p.sellingPrice * 12;
          const ctnPrice = p.cartonPrice || p.sellingPrice * pack;
          return (
            <div className="text-right space-y-0.5 font-mono tabular-nums whitespace-nowrap">
              <div className="font-bold text-xs text-[#1b1f1c]">
                Rs. {p.sellingPrice.toLocaleString()}{' '}
                <span className="text-[10px] font-sans text-[#6b7280] font-normal">/ pc</span>
              </div>
              {wholesalePackaging.enabled && (
                <div className="text-[11px] text-[#4b5563]">
                  Rs. {dozPrice.toLocaleString()} <span className="font-sans text-[#9ca3af]">/ doz</span>
                  {' · '}
                  <span className="text-primary font-semibold">Rs. {ctnPrice.toLocaleString()}</span>
                  <span className="font-sans text-[#9ca3af]"> / ctn</span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        key: 'totalStock',
        header: 'Stock',
        align: 'right',
        sortable: true,
        sortValue: (p) => getProductStock(p.id),
        render: (p) => {
          const stock = getProductStock(p.id);
          const isLow = stock <= p.minStockLevel;
          const pack = p.cartonPackSize || 50;
          const cartons = Math.floor(stock / pack);
          const remainderAfterCartons = stock % pack;
          const dozens = Math.floor(remainderAfterCartons / 12);
          const pieces = remainderAfterCartons % 12;

          return (
            <div className="text-right space-y-0.5 whitespace-nowrap">
              <div className="flex items-center justify-end gap-1.5">
                <span
                  className={`font-bold font-mono tabular-nums text-xs sm:text-sm ${stock === 0 ? 'text-[#dc2626]' : isLow ? 'text-[#d97706]' : 'text-[#15803d]'
                    }`}
                >
                  {stock} pcs
                </span>
                {lowStockAlerts.enabled && isLow && (
                  <span className="text-[10px] text-[#dc2626] font-bold">LOW</span>
                )}
              </div>
              {wholesalePackaging.enabled && (
                <div className="text-[11px] text-[#6b7280] font-mono tabular-nums">
                  {cartons} Ctn · {dozens} Doz · {pieces} Pc
                </div>
              )}
            </div>
          );
        },
      },
      ...(canViewFinancials
        ? [
            {
              key: 'stockValue',
              header: 'Stock Value',
              align: 'right' as const,
              sortable: true,
              sortValue: (p: Product) => {
                const stock = getProductStock(p.id);
                return stock * (canViewCost ? p.purchaseCost : p.sellingPrice);
              },
              render: (p: Product) => {
                const stock = getProductStock(p.id);
                const costTotal = Math.round(stock * (p.purchaseCost || 0));
                const sellTotal = Math.round(stock * (p.sellingPrice || 0));
                return (
                  <div className="text-right space-y-0.5 font-mono tabular-nums whitespace-nowrap">
                    <div className="font-bold text-xs text-[#1b1f1c]">
                      Rs. {(canViewCost ? costTotal : sellTotal).toLocaleString()}
                    </div>
                    {canViewCost && (
                      <div className="text-[11px] text-[#6b7280]">
                        Sell: Rs. {sellTotal.toLocaleString()}
                      </div>
                    )}
                  </div>
                );
              },
            },
          ]
        : []),
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        sortable: true,
        render: (p) => <StatusBadge status={p.status} />,
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        sortable: false,
        render: (p) => (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => openQuickRestock(p)}
              leftIcon={<PackagePlus className="w-3.5 h-3.5" />}
            >
              + Stock
            </Button>
            {posCheckout.enabled && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setActiveRoute('/sales/new')}
                title="Sell in POS"
                aria-label="Sell in POS"
              >
                <ShoppingCart className="w-4 h-4 text-primary" />
              </Button>
            )}
            {stockMovements.enabled && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setProductToMove(p)}
                title="Move Stock"
                aria-label="Move Stock"
              >
                <ArrowLeftRight className="w-4 h-4 text-[#4b5563]" />
              </Button>
            )}
            {stockAdjustments.enabled &&
              (currentUser.role === 'owner' || currentUser.role === 'manager') && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setProductToAdjust(p)}
                  title="Adjust Stock"
                  aria-label="Adjust Stock"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#d97706]" />
                </Button>
              )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setProductToEdit(p);
                setIsAddEditOpen(true);
              }}
              title="Edit"
              aria-label="Edit item"
            >
              <Edit2 className="w-4 h-4 text-[#1b1f1c]" />
            </Button>
            {!isStaff &&
              (currentUser.role === 'owner' ||
                currentUser.role === 'manager' ||
                currentUser.permissionOverrides?.canDeleteOrReverse) && (
                <ConfirmDeleteButton
                  ariaLabel={`Delete ${p.name}`}
                  onConfirm={() => {
                    deleteProduct(p.id);
                  }}
                />
              )}
          </div>
        ),
      },
    ],
    [
      currentUser.role,
      isStaff,
      canViewFinancials,
      canViewCost,
      getProductShelves,
      getProductStock,
      setActiveRoute,
      wholesalePackaging.enabled,
      racksShelves.enabled,
      lowStockAlerts.enabled,
      posCheckout.enabled,
      stockMovements.enabled,
      stockAdjustments.enabled,
    ]
  );

  const { visibleColumns, columnControl } = useTableColumns('accessories', columns);

  return (
    <div className="space-y-5">
      <InventoryQuickJump />

      <PageHeader
        title={catalogLabel.title}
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
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setProductToEdit(null);
                setIsAddEditOpen(true);
              }}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              Add Item
            </Button>
          </>
        }
      />

      <div
        className={`grid gap-3 sm:gap-4 ${canViewCost
          ? 'grid-cols-2 lg:grid-cols-4'
          : 'grid-cols-1 sm:grid-cols-3'
          }`}
      >
        <StatCard
          label="Total Items"
          value={overallValuation.accessories.skuCount}
          hint={`${overallValuation.accessories.inStockSkuCount} in stock · ${overallValuation.accessories.outOfStockSkuCount} out`}
          active={stockFilter === 'all'}
          onClick={() => setStockFilter('all')}
        />
        <StatCard
          label="Total Pieces"
          value={
            hasActiveFilters
              ? filteredValuation.accessories.totalPieces
              : overallValuation.accessories.totalPieces
          }
          hint={
            hasActiveFilters
              ? `All stock: ${overallValuation.accessories.totalPieces.toLocaleString()} pcs`
              : 'Available units'
          }
          tone="primary"
          active={stockFilter === 'in_stock'}
          onClick={() =>
            setStockFilter((prev) => (prev === 'in_stock' ? 'all' : 'in_stock'))
          }
        />
        {canViewCost ? (
          <>
            <StatCard
              label="Stock Cost (Buy)"
              value={
                hasActiveFilters
                  ? filteredValuation.accessories.costValue
                  : overallValuation.accessories.costValue
              }
              hint={
                hasActiveFilters
                  ? `All stock: Rs. ${overallValuation.accessories.costValue.toLocaleString()}`
                  : `Retail/Sell: Rs. ${overallValuation.accessories.sellingValue.toLocaleString()}`
              }
              isCurrency
              tone="primary"
            />
            <StatCard
              label="Selling Value"
              value={
                hasActiveFilters
                  ? filteredValuation.accessories.sellingValue
                  : overallValuation.accessories.sellingValue
              }
              hint={`Margin: Rs. ${(hasActiveFilters
                ? filteredValuation.accessories.projectedProfit
                : overallValuation.accessories.projectedProfit
              ).toLocaleString()}`}
              isCurrency
              tone="success"
            />
          </>
        ) : canViewFinancials ? (
          <StatCard
            label="Selling Value"
            value={
              hasActiveFilters
                ? filteredValuation.accessories.sellingValue
                : overallValuation.accessories.sellingValue
            }
            hint={
              hasActiveFilters
                ? `All stock: Rs. ${overallValuation.accessories.sellingValue.toLocaleString()}`
                : undefined
            }
            isCurrency
            tone="primary"
          />
        ) : (
          <StatCard
            label="Low Stock Items"
            value={lowStockItems.length}
            hint={lowStockItems.length === 0 ? 'All stock healthy' : 'Needs restock'}
            tone={lowStockItems.length > 0 ? 'warning' : 'success'}
            active={stockFilter === 'low'}
            onClick={() => setStockFilter((prev) => (prev === 'low' ? 'all' : 'low'))}
          />
        )}
      </div>

      <FilterBar
        searchPlaceholder="Search name, brand, SKU, barcode..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filters={[
          ...(categoriesBrands.enabled
            ? [
              {
                key: 'category',
                label: 'Categories',
                value: categoryFilter,
                searchable: true,
                searchPlaceholder: 'Search categories...',
                options: [
                  { label: 'All Categories', value: 'all' },
                  ...categories.map((c) => ({ label: c.name, value: c.id })),
                ],
                onChange: setCategoryFilter,
              },
              {
                key: 'brand',
                label: 'Brands',
                value: brandFilter,
                searchable: true,
                searchPlaceholder: 'Search brands...',
                options: [
                  { label: 'All Brands', value: 'all' },
                  ...brands.map((b) => ({ label: b.name, value: b.id })),
                ],
                onChange: setBrandFilter,
              },
            ]
            : []),
          {
            key: 'stock',
            label: 'Stock',
            value: stockFilter,
            searchable: false,
            options: [
              { label: 'All Stock', value: 'all' },
              { label: 'In Stock', value: 'in_stock' },
              ...(lowStockAlerts.enabled ? [{ label: 'Low Stock', value: 'low' }] : []),
              { label: 'Out of Stock', value: 'out' },
            ],
            onChange: setStockFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={usingServerProducts ? serverProducts.total : filteredProducts.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerProducts}
        serverMode={serverProducts.serverMode}
        onToggleServerMode={serverProducts.setServerMode}
        page={serverProducts.page}
        totalPages={serverProducts.totalPages}
        total={serverProducts.total}
        isLoading={serverProducts.isLoading}
        error={serverProducts.error}
        onPageChange={serverProducts.setPage}
        onRefresh={serverProducts.refresh}
        label={catalogLabel.title}
      />

      <DataTable
        columns={visibleColumns}
        data={usingServerProducts ? serverProducts.items : filteredProducts}
        isLoading={usingServerProducts && serverProducts.isLoading}
        pageSize={15}
        keyExtractor={(p) => p.id}
        emptyTitle={`No ${catalogLabel.title.toLowerCase()} found`}
        emptyActionLabel="Add Item"
        onEmptyAction={() => {
          setProductToEdit(null);
          setIsAddEditOpen(true);
        }}
        onRowClick={(p) => {
          setProductToEdit(p);
          setIsAddEditOpen(true);
        }}
      />

      <RestockProductModal
        isOpen={!!restockTarget}
        onClose={() => setRestockTarget(null)}
        product={restockTarget}
      />

      <AddEditProductDrawer
        isOpen={isAddEditOpen}
        onClose={() => {
          setIsAddEditOpen(false);
          setProductToEdit(null);
        }}
        product={productToEdit}
      />

      <MoveStockDrawer
        isOpen={!!productToMove}
        onClose={() => setProductToMove(null)}
        product={productToMove}
      />

      <AdjustStockDrawer
        isOpen={!!productToAdjust}
        onClose={() => setProductToAdjust(null)}
        product={productToAdjust}
      />
    </div>
  );
};
