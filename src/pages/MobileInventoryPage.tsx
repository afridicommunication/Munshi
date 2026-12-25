import React, { useState, useMemo, useCallback } from 'react';
import {
  QrCode,
  ShoppingCart,
  FileText,
  Copy,
  Check,
  Edit3,
  User,
  ShieldCheck,
} from '../components/icons';
import { useApp } from '../context/AppContext';
import { MobilePhoneType, MobileUnit, PtaStatus, Sale } from '../types';
import {
  MOBILE_PHONE_TYPE_OPTIONS,
  formatMobileSpecs,
  formatMobileUnitTitle,
  getMobilePhoneTypeLabel,
  normalizePhoneType,
} from '../lib/mobileHelpers';
import { Button } from '../components/ui/Button';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import { PageHeader } from '../components/ui/PageSection';
import { StatCard } from '../components/ui/StatCard';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { MobileLotScanModal } from '../components/drawers/MobileLotScanModal';
import { PrintInvoiceModal } from '../components/drawers/PrintInvoiceModal';
import { InventoryQuickJump } from '../components/shared/InventoryQuickJump';
import { PtaBadge } from '../components/shared/PtaBadge';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
  resolveDateRangeBounds,
} from '../components/shared/DateRangeFilter';
import { useDebouncedValue } from '../hooks/useHardening';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedMobileUnitsApi } from '../lib/apiAdapter';
import { matchesSearch } from '../lib/hardening';
import { useFeature } from '../hooks/useFeature';
import { FeatureGate } from '../components/shared/FeatureGate';
import { computeStockValuation } from '../lib/financialEngine';
import {
  canUserViewBranchFinancials,
  isRestrictedBranchStaff,
} from '../config/ownerPortal';

export const MobileInventoryPage: React.FC = () => {
  const {
    mobileUnits,
    sales,
    currentUser,
    deleteMobileUnit,
    setActiveRoute,
    showToast,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();

  const posCheckout = useFeature('pos.checkout');
  const lotQrIntake = useFeature('mobiles.lot_qr_intake');
  const invoicePrinting = useFeature('pos.invoice_printing');
  const racksFeat = useFeature('inventory.racks_shelves');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'sold'>('all');
  const [phoneTypeFilter, setPhoneTypeFilter] = useState<'all' | MobilePhoneType>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'wholesale_lot' | 'customer_purchase'>('all');
  const [cplcFilter, setCplcFilter] = useState<'all' | 'clear' | 'pending'>('all');
  const [ptaFilter, setPtaFilter] = useState<'all' | PtaStatus>('all');
  const [lotFilter, setLotFilter] = useState<string>('all');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });

  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [scanModalInitialMode] = useState<'wholesale_lot' | 'customer_purchase'>('wholesale_lot');
  const [invoiceToView, setInvoiceToView] = useState<Sale | null>(null);
  const [copiedImei, setCopiedImei] = useState<string | null>(null);

  const [editingUnit, setEditingUnit] = useState<MobileUnit | null>(null);
  const [copyingUnit, setCopyingUnit] = useState<MobileUnit | null>(null);

  const isStaff = isRestrictedBranchStaff(currentUser.role);
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const canManageStock =
    currentUser.role !== 'sales_worker' || !!currentUser.permissionOverrides?.canAdjustInventory;
  const canViewCost =
    canViewFinancials &&
    (currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canViewProfit);
  const canDeleteMobile =
    !isStaff &&
    (currentUser.role === 'owner' ||
      currentUser.role === 'manager' ||
      !!currentUser.permissionOverrides?.canDeleteOrReverse);

  const uniqueBrands = useMemo(() => {
    const map = new Map<string, string>();
    mobileUnits.forEach((u) => {
      const clean = (u.brandName || '').trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [mobileUnits]);

  const uniqueLots = useMemo(() => {
    const set = new Set<string>();
    mobileUnits.forEach((u) => {
      if (u.lotNumber) set.add(u.lotNumber);
    });
    return Array.from(set).sort().reverse();
  }, [mobileUnits]);

  const modelOptions = useMemo(() => {
    const map = new Map<string, { avail: number; total: number }>();
    mobileUnits.forEach((u) => {
      const cur = map.get(u.modelName) || { avail: 0, total: 0 };
      cur.total += 1;
      if (u.status === 'available') cur.avail += 1;
      map.set(u.modelName, cur);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1].avail - a[1].avail)
      .map(([name, c]) => ({ label: `${name} (${c.avail}/${c.total})`, value: name }));
  }, [mobileUnits]);

  const dateScopedUnits = useMemo(() => {
    if (dateFilter.preset === 'all') return mobileUnits;
    return mobileUnits.filter((u) => {
      if (isDateInRange(u.addedAt, dateFilter)) return true;
      if (u.status === 'sold' && u.soldAt && isDateInRange(u.soldAt, dateFilter)) return true;
      return false;
    });
  }, [mobileUnits, dateFilter]);

  const overallValuation = useMemo(
    () => computeStockValuation({ mobileUnits: dateScopedUnits, includeAccessories: false }),
    [dateScopedUnits]
  );

  const kpis = useMemo(() => {
    let sold = 0;
    let soldRevenue = 0;
    const lotSet = new Set<string>();
    dateScopedUnits.forEach((u) => {
      if (u.lotNumber) lotSet.add(u.lotNumber);
      if (u.status === 'sold') {
        sold += 1;
        soldRevenue += u.soldPrice ?? u.sellingPrice;
      }
    });
    return {
      total: dateScopedUnits.length,
      available: overallValuation.mobiles.unitCount,
      sold,
      availableCostValue: overallValuation.mobiles.costValue,
      availableSellingValue: overallValuation.mobiles.sellingValue,
      projectedProfit: overallValuation.mobiles.projectedProfit,
      unpricedCount: overallValuation.mobiles.unpricedCount,
      soldRevenue,
      lotCount: lotSet.size,
    };
  }, [dateScopedUnits, overallValuation]);

  const debouncedQuery = useDebouncedValue(searchQuery, 150);
  const dateBounds = useMemo(() => resolveDateRangeBounds(dateFilter), [dateFilter]);
  const canUseServerPhones = isCloudSession && isOnline && backendConfig.mode === 'hybrid';

  const fetchServerPhones = useCallback(
    (page: number) =>
      fetchPaginatedMobileUnitsApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        status: statusFilter,
        brand: brandFilter,
        lotNumber: lotFilter,
        phoneType: phoneTypeFilter,
        sourceType: sourceFilter,
        cplc: cplcFilter,
        ptaStatus: ptaFilter,
        model: modelFilter,
        dateFrom: dateBounds.dateFrom,
        dateTo: dateBounds.dateTo,
        shopId: activeShop?.shopId,
      }),
    [
      backendConfig.apiBaseUrl,
      debouncedQuery,
      statusFilter,
      brandFilter,
      lotFilter,
      phoneTypeFilter,
      sourceFilter,
      cplcFilter,
      ptaFilter,
      modelFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      activeShop?.shopId,
    ]
  );

  const filteredUnits = useMemo(() => {
    return dateScopedUnits.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (sourceFilter === 'customer_purchase' && u.sourceType !== 'customer_purchase') return false;
      if (sourceFilter === 'wholesale_lot' && u.sourceType === 'customer_purchase') return false;
      if (cplcFilter === 'clear' && !u.isCplcClear) return false;
      if (cplcFilter === 'pending' && u.isCplcClear) return false;
      if (ptaFilter !== 'all' && u.ptaStatus !== ptaFilter) return false;
      if (lotFilter !== 'all' && u.lotNumber !== lotFilter) return false;
      if (modelFilter !== 'all' && u.modelName !== modelFilter) return false;
      if (phoneTypeFilter !== 'all' && normalizePhoneType(u.phoneType) !== phoneTypeFilter) return false;
      if (
        brandFilter !== 'all' &&
        (u.brandName || '').trim().toLowerCase() !== brandFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (
        debouncedQuery.trim() &&
        !matchesSearch(
          debouncedQuery,
          u.imei,
          u.modelName,
          u.brandName,
          getMobilePhoneTypeLabel(u.phoneType),
          u.ram,
          u.storage,
          u.color,
          u.ptaStatus,
          u.lotNumber,
          u.supplier,
          u.supplierPhone,
          u.shelfNumber,
          u.soldToDealerName,
          u.soldInvoiceNumber,
          u.sellerName,
          u.sellerCnic,
          u.sellerPhone
        )
      ) {
        return false;
      }
      return true;
    });
  }, [
    dateScopedUnits,
    debouncedQuery,
    statusFilter,
    sourceFilter,
    cplcFilter,
    ptaFilter,
    lotFilter,
    modelFilter,
    phoneTypeFilter,
    brandFilter,
  ]);

  const serverPhones = useServerPaginatedQuery<MobileUnit>({
    canFetch: canUseServerPhones,
    fetcher: fetchServerPhones,
    cachePrefix: 'mobiles',
    defaultServerMode: true,
    optimisticItems: filteredUnits,
    getId: (u) => u.id,
    deps: [
      debouncedQuery,
      statusFilter,
      brandFilter,
      lotFilter,
      phoneTypeFilter,
      sourceFilter,
      cplcFilter,
      ptaFilter,
      modelFilter,
      dateBounds.dateFrom,
      dateBounds.dateTo,
      activeShop?.shopId,
    ],
  });

  const filteredValuation = useMemo(
    () => computeStockValuation({ mobileUnits: filteredUnits, includeAccessories: false }),
    [filteredUnits]
  );

  const hasActiveFilters =
    statusFilter !== 'all' ||
    phoneTypeFilter !== 'all' ||
    brandFilter !== 'all' ||
    sourceFilter !== 'all' ||
    cplcFilter !== 'all' ||
    modelFilter !== 'all' ||
    ptaFilter !== 'all' ||
    lotFilter !== 'all' ||
    dateFilter.preset !== 'all' ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPhoneTypeFilter('all');
    setBrandFilter('all');
    setSourceFilter('all');
    setCplcFilter('all');
    setModelFilter('all');
    setPtaFilter('all');
    setLotFilter('all');
    setDateFilter({ preset: 'all' });
  };

  const handleCopyImei = (imei: string) => {
    navigator.clipboard?.writeText(imei).catch(() => {});
    setCopiedImei(imei);
    setTimeout(() => setCopiedImei(null), 1500);
  };

  const handleOpenInvoice = (saleId?: string) => {
    if (!saleId) return;
    const found = sales.find((s) => s.id === saleId);
    if (found) {
      setInvoiceToView(found);
    } else {
      showToast({ type: 'info', title: 'Invoice not found' });
    }
  };

  const handleQuickSellInPos = (unit: MobileUnit) => {
    try {
      sessionStorage.setItem('munshi_pos_preselect_imei', unit.imei);
    } catch {}
    setActiveRoute('/sales/new');
  };

  const openEditUnit = (unit: MobileUnit) => {
    setCopyingUnit(null);
    setEditingUnit(unit);
  };

  const openCopyUnit = (unit: MobileUnit) => {
    setEditingUnit(null);
    setIsScanModalOpen(false);
    setCopyingUnit(unit);
  };

  const columns: Column<MobileUnit>[] = useMemo(
    () => [
      {
        key: 'imei',
        header: 'IMEI',
        sortable: true,
        render: (unit) => (
          <div>
            <div className="flex items-center gap-1">
              <span className="font-mono font-bold tabular-nums text-xs text-[#1b1f1c]">
                {unit.imei}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopyImei(unit.imei);
                }}
                className="p-1 text-[#6b7280] hover:text-primary rounded cursor-pointer"
                title="Copy IMEI"
              >
                {copiedImei === unit.imei ? (
                  <Check className="w-3.5 h-3.5 text-[#15803d]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <div className="text-[10px] text-[#6b7280] font-mono">{unit.addedAt.split(' ')[0]}</div>
          </div>
        ),
      },
      {
        key: 'modelName',
        header: 'Model & Specs',
        sortable: true,
        render: (unit) => {
          const specText = formatMobileSpecs(unit, { includePta: false });
          const typeLabel = getMobilePhoneTypeLabel(unit.phoneType, true);
          return (
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-xs text-[#1b1f1c]">
                  {formatMobileUnitTitle(unit)}
                </span>
                {unit.phoneType && unit.phoneType !== 'iphone' && (
                  <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-[#f2f5ef] text-[#4b5563] border border-[#dde5dc]">
                    {typeLabel}
                  </span>
                )}
                {unit.isCplcClear && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="w-2.5 h-2.5 text-emerald-600" />
                    CPLC Clear
                  </span>
                )}
                {unit.sourceType === 'customer_purchase' && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    <User className="w-2.5 h-2.5 text-blue-600" />
                    Customer Buyback
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#4b5563] mt-0.5 flex items-center flex-wrap gap-1">
                {specText && <span>{specText} ·</span>}
                <PtaBadge status={unit.ptaStatus} imgClassName="h-3.5 w-auto" />
              </div>
              {unit.sourceType === 'customer_purchase' && unit.sellerName ? (
                <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1">
                  <span>Seller: {unit.sellerName}</span>
                  {unit.sellerPhone && <span className="font-mono text-slate-500">({unit.sellerPhone})</span>}
                  {unit.sellerCnic && <span className="font-mono text-slate-400">· {unit.sellerCnic}</span>}
                </div>
              ) : (unit.supplier || unit.supplierPhone) ? (
                <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1">
                  <span>Supplier: {unit.supplier || '—'}</span>
                  {unit.supplierPhone && (
                    <span className="font-mono text-slate-500">({unit.supplierPhone})</span>
                  )}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        key: 'lotNumber',
        header: racksFeat.enabled ? 'Lot & Rack' : 'Lot #',
        sortable: true,
        render: (unit) => (
          <div>
            <div className="font-mono font-semibold text-xs text-[#1b1f1c]">{unit.lotNumber}</div>
            {racksFeat.enabled && unit.shelfNumber && (
              <div className="text-[10px] text-[#6b7280]">{unit.shelfNumber}</div>
            )}
          </div>
        ),
      },
      {
        key: 'sellingPrice',
        header: 'Price',
        align: 'right',
        sortable: true,
        sortValue: (unit) =>
          unit.status === 'sold' ? unit.soldPrice ?? unit.sellingPrice : unit.sellingPrice,
        render: (unit) => {
          const effectivePrice =
            unit.status === 'sold' ? unit.soldPrice ?? unit.sellingPrice : unit.sellingPrice;
          return (
            <div className="font-mono tabular-nums whitespace-nowrap">
              {unit.status !== 'sold' && effectivePrice <= 0 ? (
                <div className="font-sans font-medium text-xs text-[#6b7280]">Set at sale</div>
              ) : (
                <div className="font-bold text-xs text-[#1b1f1c]">
                  Rs. {effectivePrice.toLocaleString()}
                </div>
              )}
              {canViewCost && (
                <div className="text-[10px] text-[#6b7280]">
                  Cost: Rs. {unit.purchaseCost.toLocaleString()}
                </div>
              )}
            </div>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        render: (unit) =>
          unit.status === 'available' ? (
            <span className="text-xs font-bold text-[#15803d]">Available</span>
          ) : (
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#4b5563]">Sold</span>
                {unit.soldInvoiceNumber &&
                  (invoicePrinting.enabled ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenInvoice(unit.soldSaleId);
                      }}
                      className="inline-flex items-center gap-1 font-mono font-bold text-[11px] text-primary hover:underline cursor-pointer"
                    >
                      <FileText className="w-3 h-3" />
                      {unit.soldInvoiceNumber}
                    </button>
                  ) : (
                    <span className="font-mono font-bold text-[11px] text-[#4b5563]">
                      {unit.soldInvoiceNumber}
                    </span>
                  ))}
              </div>
              <div className="text-[10px] text-[#6b7280]">
                {unit.soldToDealerName || 'Walk-in'} ·{' '}
                <span className="font-mono">{unit.soldAt?.split(' ')[0] || ''}</span>
              </div>
            </div>
          ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        sortable: false,
        render: (unit) => (
          <div className="inline-flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            {posCheckout.enabled && unit.status === 'available' && (
              <Button
                variant="primary"
                size="xs"
                onClick={() => handleQuickSellInPos(unit)}
                leftIcon={<ShoppingCart className="w-3 h-3" />}
              >
                Sell
              </Button>
            )}
            {invoicePrinting.enabled && unit.status === 'sold' && unit.soldSaleId && (
              <Button
                variant="outline"
                size="xs"
                onClick={() => handleOpenInvoice(unit.soldSaleId)}
                leftIcon={<FileText className="w-3 h-3" />}
              >
                Bill
              </Button>
            )}
            {canManageStock && lotQrIntake.enabled && (
              <Button
                variant="outline"
                size="xs"
                onClick={() => openCopyUnit(unit)}
                title="Copy phone details to add another IMEI"
                aria-label={`Copy ${unit.modelName} to add new IMEI`}
                leftIcon={<Copy className="w-3 h-3" />}
              >
                Copy
              </Button>
            )}
            {canManageStock && unit.status === 'available' && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => openEditUnit(unit)}
                title="Edit"
                aria-label="Edit phone"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#4b5563]" />
              </Button>
            )}
            {canDeleteMobile && (
              <ConfirmDeleteButton
                ariaLabel={`Delete IMEI ${unit.imei}`}
                onConfirm={() => {
                  deleteMobileUnit(unit.id);
                }}
              />
            )}
          </div>
        ),
      },
    ],
    [
      copiedImei,
      canViewCost,
      canManageStock,
      canDeleteMobile,
      sales,
      posCheckout.enabled,
      invoicePrinting.enabled,
      lotQrIntake.enabled,
    ]
  );

  const { visibleColumns, columnControl } = useTableColumns('mobile_imei', columns);

  return (
    <div className="space-y-5">
      <InventoryQuickJump />

      <PageHeader
        title="Phones"
        actions={
          <div className="flex items-center gap-2">
            <FeatureGate feature="pos.checkout" lockedBehavior="lock-button" lockedLabel="Open POS">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveRoute('/sales/new')}
                leftIcon={<ShoppingCart className="w-4 h-4" />}
              >
                Open POS
              </Button>
            </FeatureGate>
            {canManageStock && (
              <FeatureGate
                feature="mobiles.lot_qr_intake"
                lockedBehavior="lock-button"
                lockedLabel="Add Phones"
              >
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingUnit(null);
                    setCopyingUnit(null);
                    setIsScanModalOpen(true);
                  }}
                  leftIcon={<QrCode className="w-4 h-4" />}
                >
                  Add Phones
                </Button>
              </FeatureGate>
            )}
          </div>
        }
      />

      {/* Full-Number Single-Line Interactive Stat Cards */}
      <div
        className={
          canViewCost
            ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1'
            : 'grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4'
        }
      >
        <StatCard
          label="Total Units"
          value={kpis.total}
          hint={`${kpis.lotCount} lots`}
          active={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
        />
        <StatCard
          label="Available"
          value={kpis.available}
          hint={
            hasActiveFilters
              ? `Matching: ${filteredValuation.mobiles.unitCount}`
              : kpis.unpricedCount > 0
                ? `${kpis.unpricedCount} rate pending`
                : 'Ready to sell'
          }
          tone="success"
          active={statusFilter === 'available'}
          onClick={() =>
            setStatusFilter((prev) => (prev === 'available' ? 'all' : 'available'))
          }
        />
        <StatCard
          label="Sold"
          value={kpis.sold}
          hint={canViewFinancials ? `Rs. ${kpis.soldRevenue.toLocaleString()}` : 'Sold units'}
          active={statusFilter === 'sold'}
          onClick={() => setStatusFilter((prev) => (prev === 'sold' ? 'all' : 'sold'))}
        />
        {canViewCost ? (
          <>
            <StatCard
              label="Stock Cost (Buy)"
              value={
                hasActiveFilters
                  ? filteredValuation.mobiles.costValue
                  : kpis.availableCostValue
              }
              hint={
                hasActiveFilters
                  ? `All stock: Rs. ${kpis.availableCostValue.toLocaleString()}`
                  : `${kpis.available} available units`
              }
              isCurrency
              tone="primary"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'available' ? 'all' : 'available'))
              }
            />
            <StatCard
              label="Selling Value"
              value={
                hasActiveFilters
                  ? filteredValuation.mobiles.sellingValue
                  : kpis.availableSellingValue
              }
              hint={(() => {
                const margin = hasActiveFilters
                  ? filteredValuation.mobiles.projectedProfit
                  : kpis.projectedProfit;
                const unpriced = hasActiveFilters
                  ? filteredValuation.mobiles.unpricedCount
                  : kpis.unpricedCount;
                return unpriced > 0
                  ? `Profit: Rs. ${margin.toLocaleString()} · ${unpriced} unpriced`
                  : `Profit: Rs. ${margin.toLocaleString()}`;
              })()}
              isCurrency
              tone="success"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'available' ? 'all' : 'available'))
              }
            />
          </>
        ) : canViewFinancials ? (
          <StatCard
            label="Selling Value"
            value={
              hasActiveFilters
                ? filteredValuation.mobiles.sellingValue
                : kpis.availableSellingValue
            }
            hint={
              hasActiveFilters
                ? `All stock: Rs. ${kpis.availableSellingValue.toLocaleString()}`
                : undefined
            }
            isCurrency
            tone="primary"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'available' ? 'all' : 'available'))
            }
          />
        ) : (
          <StatCard
            label="Active Lots"
            value={kpis.lotCount}
            hint="Wholesale & buyback lots"
            tone="primary"
            onClick={() => setStatusFilter('all')}
          />
        )}
      </div>

      {/* Filter Bar + Date Filter + Column View */}
      <FilterBar
        searchPlaceholder="Search IMEI, brand, model, supplier, phone, lot..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        filters={[
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            searchable: false,
            options: [
              { label: `All (${kpis.total})`, value: 'all' },
              { label: `Available (${kpis.available})`, value: 'available' },
              { label: `Sold (${kpis.sold})`, value: 'sold' },
            ],
            onChange: (v) => setStatusFilter(v as any),
          },
          {
            key: 'phoneType',
            label: 'Type',
            value: phoneTypeFilter,
            searchable: false,
            options: [
              { label: 'All Phone Types', value: 'all' },
              ...MOBILE_PHONE_TYPE_OPTIONS.map((o) => ({ label: o.label, value: o.value })),
            ],
            onChange: (v) => setPhoneTypeFilter(v as any),
          },
          {
            key: 'brand',
            label: 'Brand',
            value: brandFilter,
            searchable: true,
            searchPlaceholder: 'Search brands...',
            options: [
              { label: 'All Brands', value: 'all' },
              ...uniqueBrands.map((b) => ({ label: b, value: b })),
            ],
            onChange: setBrandFilter,
          },
          {
            key: 'source',
            label: 'Source',
            value: sourceFilter,
            searchable: false,
            options: [
              { label: 'All Sources', value: 'all' },
              { label: 'Customer Buyback', value: 'customer_purchase' },
              { label: 'Wholesale Lots', value: 'wholesale_lot' },
            ],
            onChange: (v) => setSourceFilter(v as any),
          },
          {
            key: 'cplc',
            label: 'CPLC',
            value: cplcFilter,
            searchable: false,
            options: [
              { label: 'All CPLC', value: 'all' },
              { label: 'CPLC Clear', value: 'clear' },
              { label: 'Unverified / Pending', value: 'pending' },
            ],
            onChange: (v) => setCplcFilter(v as any),
          },
          {
            key: 'model',
            label: 'Models',
            value: modelFilter,
            searchable: true,
            searchPlaceholder: 'Search models...',
            options: [{ label: 'All Models', value: 'all' }, ...modelOptions],
            onChange: setModelFilter,
          },
          {
            key: 'pta',
            label: 'PTA',
            value: ptaFilter,
            searchable: false,
            options: [
              { label: 'All PTA', value: 'all' },
              { label: 'PTA Approved', value: 'PTA Approved' },
              { label: 'Non-PTA', value: 'Non-PTA' },
              { label: 'JV / Locked', value: 'JV / Locked' },
            ],
            onChange: (v) => setPtaFilter(v as any),
          },
          {
            key: 'lot',
            label: 'Lots',
            value: lotFilter,
            searchable: true,
            searchPlaceholder: 'Search lot #...',
            options: [
              { label: `All Lots (${uniqueLots.length})`, value: 'all' },
              ...uniqueLots.map((lot) => ({ label: lot, value: lot })),
            ],
            onChange: setLotFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={serverPhones.serverMode ? serverPhones.total : filteredUnits.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerPhones}
        serverMode={serverPhones.serverMode}
        onToggleServerMode={serverPhones.setServerMode}
        page={serverPhones.page}
        totalPages={serverPhones.totalPages}
        total={serverPhones.total}
        isLoading={serverPhones.isLoading}
        error={serverPhones.error}
        onPageChange={serverPhones.setPage}
        onRefresh={serverPhones.refresh}
        label="Full Phone Archive"
      />

      <DataTable
        columns={visibleColumns}
        data={serverPhones.serverMode ? serverPhones.items : filteredUnits}
        isLoading={serverPhones.serverMode && serverPhones.isLoading}
        pageSize={serverPhones.serverMode ? 50 : 15}
        keyExtractor={(u) => u.id}
        emptyTitle="No phones found"
        emptyActionLabel={canManageStock && lotQrIntake.enabled ? 'Add Phone Lot' : undefined}
        onEmptyAction={
          canManageStock && lotQrIntake.enabled
            ? () => {
                setEditingUnit(null);
                setCopyingUnit(null);
                setIsScanModalOpen(true);
              }
            : undefined
        }
      />

      <MobileLotScanModal
        isOpen={isScanModalOpen || !!editingUnit || !!copyingUnit}
        onClose={() => {
          setIsScanModalOpen(false);
          setEditingUnit(null);
          setCopyingUnit(null);
        }}
        initialMode={scanModalInitialMode}
        unitToEdit={editingUnit}
        unitToCopy={copyingUnit}
      />

      <PrintInvoiceModal
        isOpen={!!invoiceToView}
        onClose={() => setInvoiceToView(null)}
        sale={invoiceToView}
      />
    </div>
  );
};
