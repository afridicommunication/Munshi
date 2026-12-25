import { useEffect, useRef } from 'react';
import type React from 'react';
import {
  AppNotification,
  AuditLog,
  AuthServerConfig,
  BackendConnectionConfig,
  Brand,
  BusinessSettings,
  Category,
  CreditPolicySettings,
  DailyRegister,
  Dealer,
  DealerLoan,
  Expense,
  FeatureKey,
  InventoryLocation,
  MobileUnit,
  OfflineQueuedSale,
  OwnerCapitalEntry,
  Payment,
  Product,
  ResolvedFeatureMap,
  Sale,
  Shelf,
  ShopInvitation,
  ShopSummary,
  StockAdjustment,
  StockMovement,
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  TenantFeatureConfig,
  ToastMessage,
  User,
} from '../../types';
import { generateDynamicPayments, generateDynamicSales } from '../../data/mockData';
import { formatLocalDate } from '../../lib/dateUtils';
import { idbLoadWorkspaceSnapshot, idbSaveWorkspaceSnapshot } from '../../lib/indexedDb';
import { useMunshiStore } from '../../store/useMunshiStore';
import {
  STORAGE_KEY,
  WORKSPACE_IDB_SNAPSHOT_KEYS,
  applyIdbWorkspaceSnapshot,
} from '../storageHelpers';

interface UseWorkspacePersistenceParams {
  activeStoragePrefix: string | null;
  isCloudSession: boolean;
  isHydratingWorkspace: boolean;
  isAuthenticated: boolean;
  currentUser: User;
  allUsers: User[];
  authConfig: AuthServerConfig;
  needsWorkspaceSetup: boolean;
  activeShop: ShopSummary | null;
  userShops: ShopSummary[];
  pendingInvitations: ShopInvitation[];
  shopInvitations: ShopInvitation[];
  featureConfig: TenantFeatureConfig;
  resolvedFeatures: ResolvedFeatureMap;
  isPlatformAdmin: boolean;
  superAdminViewingShop: { shopId: string; shopName: string } | null;
  upgradeModalFeature: FeatureKey | null;
  dealers: Dealer[];
  categories: Category[];
  brands: Brand[];
  shelves: Shelf[];
  products: Product[];
  inventoryLocations: InventoryLocation[];
  sales: Sale[];
  payments: Payment[];
  dealerLoans: DealerLoan[];
  supplierPurchases: SupplierPurchase[];
  supplierPayments: SupplierPayment[];
  expenses: Expense[];
  ownerCapitalEntries: OwnerCapitalEntry[];
  mobileUnits: MobileUnit[];
  stockMovements: StockMovement[];
  stockAdjustments: StockAdjustment[];
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  businessSettings: BusinessSettings;
  creditPolicy: CreditPolicySettings;
  dailyRegisters: DailyRegister[];
  navigatorOnline: boolean;
  simulatedOffline: boolean;
  backendConfig: BackendConnectionConfig;
  isSyncingOutbox: boolean;
  isSyncDrawerOpen: boolean;
  offlineQueue: OfflineQueuedSale[];
  syncOutbox: SyncOutboxOperation[];
  activeRoute: string;
  selectedDealerId: string | null;
  selectedSaleId: string | null;
  selectedEmployeeId: string | null;
  sidebarCollapsed: boolean;
  globalSearchQuery: string;
  toasts: ToastMessage[];
  isLowStockDrawerOpen: boolean;
  selectedProductForAdjustment: Product | null;
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  setMobileUnits: React.Dispatch<React.SetStateAction<MobileUnit[]>>;
  setDealers: React.Dispatch<React.SetStateAction<Dealer[]>>;
  setShelves: React.Dispatch<React.SetStateAction<Shelf[]>>;
  setInventoryLocations: React.Dispatch<React.SetStateAction<InventoryLocation[]>>;
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  setDealerLoans: React.Dispatch<React.SetStateAction<DealerLoan[]>>;
  setSupplierPurchases: React.Dispatch<React.SetStateAction<SupplierPurchase[]>>;
  setSupplierPayments: React.Dispatch<React.SetStateAction<SupplierPayment[]>>;
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  setOwnerCapitalEntries: React.Dispatch<React.SetStateAction<OwnerCapitalEntry[]>>;
  setDailyRegisters: React.Dispatch<React.SetStateAction<DailyRegister[]>>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  setBrands: React.Dispatch<React.SetStateAction<Brand[]>>;
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  setStockAdjustments: React.Dispatch<React.SetStateAction<StockAdjustment[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  setCreditPolicy: React.Dispatch<React.SetStateAction<CreditPolicySettings>>;
}

export function useWorkspacePersistence(params: UseWorkspacePersistenceParams) {
  const {
    activeStoragePrefix,
    isCloudSession,
    isHydratingWorkspace,
    isAuthenticated,
    currentUser,
    allUsers,
    authConfig,
    needsWorkspaceSetup,
    activeShop,
    userShops,
    pendingInvitations,
    shopInvitations,
    featureConfig,
    resolvedFeatures,
    isPlatformAdmin,
    superAdminViewingShop,
    upgradeModalFeature,
    dealers,
    categories,
    brands,
    shelves,
    products,
    inventoryLocations,
    sales,
    payments,
    dealerLoans,
    supplierPurchases,
    supplierPayments,
    expenses,
    ownerCapitalEntries,
    mobileUnits,
    stockMovements,
    stockAdjustments,
    auditLogs,
    notifications,
    businessSettings,
    creditPolicy,
    dailyRegisters,
    navigatorOnline,
    simulatedOffline,
    backendConfig,
    isSyncingOutbox,
    isSyncDrawerOpen,
    offlineQueue,
    syncOutbox,
    activeRoute,
    selectedDealerId,
    selectedSaleId,
    selectedEmployeeId,
    sidebarCollapsed,
    globalSearchQuery,
    toasts,
    isLowStockDrawerOpen,
    selectedProductForAdjustment,
    setProducts,
    setSales,
    setMobileUnits,
    setDealers,
    setShelves,
    setInventoryLocations,
    setPayments,
    setDealerLoans,
    setSupplierPurchases,
    setSupplierPayments,
    setExpenses,
    setOwnerCapitalEntries,
    setDailyRegisters,
    setAllUsers,
    setCategories,
    setBrands,
    setStockMovements,
    setStockAdjustments,
    setAuditLogs,
    setNotifications,
    setBusinessSettings,
    setCreditPolicy,
  } = params;

  // Ensure dynamic today's demo sales/payments stay fresh ONLY in active local Demo Sandbox
  useEffect(() => {
    if (isCloudSession || !isAuthenticated) return;

    const syncDynamicTodayData = () => {
      if (isCloudSession || !isAuthenticated) return;
      const isZero = localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
      if (isZero) return;

      const todayStr = formatLocalDate(new Date());
      setSales((prev) => {
        const hasTodaySales = prev.some((s) => !s.isReversed && s.createdAt && s.createdAt.startsWith(todayStr));
        if (!hasTodaySales && prev.length > 0) {
          const userCreated = prev.filter(
            (s) => !s.id.startsWith('sal-today-') && !s.id.startsWith('sal-h-') && !s.id.startsWith('sal-1') && !s.id.startsWith('sal-2')
          );
          const fresh = generateDynamicSales(new Date());
          const updated = [...fresh.slice(0, 6), ...userCreated, ...fresh.slice(6)];
          try {
            localStorage.setItem(`${STORAGE_KEY}_sales`, JSON.stringify(updated));
          } catch {}
          return updated;
        }
        return prev;
      });

      setPayments((prev) => {
        const hasTodayPayments = prev.some((p) => !p.isReversed && p.receivedAt && p.receivedAt.startsWith(todayStr));
        if (!hasTodayPayments && prev.length > 0) {
          const userCreated = prev.filter(
            (p) => !p.id.startsWith('pay-today-') && !p.id.startsWith('pay-h-') && !p.id.startsWith('pay-1') && !p.id.startsWith('pay-2')
          );
          const fresh = generateDynamicPayments(new Date());
          const updated = [...fresh.slice(0, 6), ...userCreated, ...fresh.slice(6)];
          try {
            localStorage.setItem(`${STORAGE_KEY}_payments`, JSON.stringify(updated));
          } catch {}
          return updated;
        }
        return prev;
      });
    };

    syncDynamicTodayData();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncDynamicTodayData();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    const interval = setInterval(syncDynamicTodayData, 5 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, [isCloudSession, isAuthenticated, setSales, setPayments]);

  // Hydrate from IndexedDB on workspace mount (strictly isolated by activeStoragePrefix)
  useEffect(() => {
    if (!activeStoragePrefix || !isAuthenticated || isHydratingWorkspace) return;
    let active = true;
    const targetPrefix = activeStoragePrefix;

    idbLoadWorkspaceSnapshot(targetPrefix, WORKSPACE_IDB_SNAPSHOT_KEYS).then((snap) => {
      if (!active) return;
      if (
        typeof localStorage !== 'undefined' &&
        localStorage.getItem(`${targetPrefix}_is_zero`) === 'true'
      ) {
        return;
      }
      applyIdbWorkspaceSnapshot(
        snap,
        {
          setAllUsers,
          setDealers,
          setCategories,
          setBrands,
          setShelves,
          setProducts,
          setInventoryLocations,
          setSales,
          setPayments,
          setDealerLoans,
          setSupplierPurchases,
          setSupplierPayments,
          setExpenses,
          setOwnerCapitalEntries,
          setMobileUnits,
          setStockMovements,
          setStockAdjustments,
          setAuditLogs,
          setNotifications,
          setDailyRegisters,
          setBusinessSettings,
          setCreditPolicy,
        },
        targetPrefix
      );
    });

    return () => {
      active = false;
    };
  }, [
    activeStoragePrefix,
    isAuthenticated,
    isHydratingWorkspace,
    setAllUsers,
    setProducts,
    setSales,
    setMobileUnits,
    setDealers,
    setCategories,
    setBrands,
    setShelves,
    setInventoryLocations,
    setPayments,
    setDealerLoans,
    setSupplierPurchases,
    setSupplierPayments,
    setExpenses,
    setOwnerCapitalEntries,
    setStockMovements,
    setStockAdjustments,
    setAuditLogs,
    setNotifications,
    setDailyRegisters,
    setBusinessSettings,
    setCreditPolicy,
  ]);

  // Debounced IndexedDB workspace snapshot + cleanup of legacy bulk localStorage keys
  const idbSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleanedStoragePrefixRef = useRef<string | null>(null);

  useEffect(() => {
    if (isHydratingWorkspace || !isAuthenticated || !activeStoragePrefix) return;

    if (cleanedStoragePrefixRef.current !== activeStoragePrefix) {
      cleanedStoragePrefixRef.current = activeStoragePrefix;
      const bulkSuffixes = [
        'users',
        'dealers',
        'categories',
        'brands',
        'shelves',
        'products',
        'inventory',
        'sales',
        'payments',
        'dealer_loans',
        'supplier_purchases',
        'supplier_payments',
        'expenses',
        'owner_capital_entries',
        'mobile_units',
        'movements',
        'adjustments',
        'audit',
        'notifications',
        'biz',
        'credit',
        'daily_registers',
      ];
      for (const suffix of bulkSuffixes) {
        try {
          localStorage.removeItem(`${activeStoragePrefix}_${suffix}`);
        } catch {
          // ignore storage access errors
        }
      }
    }

    if (!isCloudSession) {
      try {
        localStorage.setItem(`${STORAGE_KEY}_auth_status`, String(isAuthenticated));
      } catch {
        // ignore quota errors
      }
    }

    if (idbSaveTimerRef.current) {
      clearTimeout(idbSaveTimerRef.current);
    }
    idbSaveTimerRef.current = setTimeout(() => {
      idbSaveTimerRef.current = null;
      void idbSaveWorkspaceSnapshot(activeStoragePrefix, {
        users: allUsers,
        dealers,
        categories,
        brands,
        shelves,
        products,
        inventory: inventoryLocations,
        sales,
        payments,
        dealer_loans: dealerLoans,
        supplier_purchases: supplierPurchases,
        supplier_payments: supplierPayments,
        expenses,
        owner_capital_entries: ownerCapitalEntries,
        mobile_units: mobileUnits,
        movements: stockMovements,
        adjustments: stockAdjustments,
        audit: auditLogs,
        notifications,
        biz: businessSettings,
        credit: creditPolicy,
        daily_registers: dailyRegisters,
        offline_queue: offlineQueue,
        sync_outbox: syncOutbox,
      });
    }, 500);

    return () => {
      if (idbSaveTimerRef.current) {
        clearTimeout(idbSaveTimerRef.current);
        idbSaveTimerRef.current = null;
      }
    };
  }, [
    isHydratingWorkspace,
    isCloudSession,
    activeStoragePrefix,
    isAuthenticated,
    allUsers,
    dealers,
    categories,
    brands,
    shelves,
    products,
    inventoryLocations,
    sales,
    payments,
    dealerLoans,
    supplierPurchases,
    supplierPayments,
    expenses,
    ownerCapitalEntries,
    mobileUnits,
    stockMovements,
    stockAdjustments,
    auditLogs,
    notifications,
    businessSettings,
    creditPolicy,
    dailyRegisters,
    offlineQueue,
    syncOutbox,
  ]);
}
