import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppNotification,
  AuditLog,
  AuthServerConfig,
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
  TenantFeatureConfig,
  ToastMessage,
  User,
} from '../types';
import {
  createDefaultTenantFeatureConfig,
  DEFAULT_RESOLVED_FEATURES,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
} from '../lib/featureFlags';
import {
  generateDynamicPayments,
  generateDynamicSales,
  generateInitialDealerLoans,
  generateInitialExpenses,
  generateInitialMobileDemoSales,
  generateInitialMobileUnits,
  generateInitialOwnerCapitalEntries,
  generateInitialSupplierPayments,
  generateInitialSupplierPurchases,
  initialAuditLogs,
  initialBrands,
  initialBusinessSettings,
  initialCategories,
  initialCreditPolicySettings,
  initialDealers,
  initialInventoryLocations,
  initialMobileInventoryLocations,
  initialMobileProducts,
  initialNotifications,
  initialProducts,
  initialShelves,
  initialStockAdjustments,
  initialStockMovements,
  initialUsers,
  mobileCategory,
  mobileShelf,
} from '../data/mockData';
import { formatLocalDate, formatLocalTimestamp } from '../lib/dateUtils';
import { getRuntimeApiToken } from '../lib/apiAdapter';
import { canUserReverseOrDeleteTransactions } from '../lib/hardening';
import { playAppleSound } from '../lib/soundEngine';

import type { AppContextType } from './appContextTypes';
import {
  ACTIVE_ROUTE_KEY,
  type CachedCloudSessionMeta,
  checkAndCleanExpiredDemoStorageOnBoot,
  getWorkspaceStorageKeys,
  isDemoSeedUpgradeNeeded,
  loadCachedCloudMeta,
  loadInitialArray,
  loadInitialObject,
  loadInitialUsers,
  mergeByMissingId,
  NEUTRAL_BUSINESS_SETTINGS,
  NEUTRAL_CREDIT_POLICY,
  NEUTRAL_USER,
  STORAGE_KEY,
} from './storageHelpers';
import { useOutboxSyncEngine } from './hooks/useOutboxSyncEngine';
import { useDemoAndResetData } from './hooks/useDemoAndResetData';
import { useAuthAndCloudSession } from './hooks/useAuthAndCloudSession';
import { useWorkspacePersistence } from './hooks/useWorkspacePersistence';
import { useRegisterAndFinanceActions } from './hooks/useRegisterAndFinanceActions';
import { useSupplierAndMobileActions } from './hooks/useSupplierAndMobileActions';
import { useSalesAndDealerActions } from './hooks/useSalesAndDealerActions';
import { useCatalogAndSettingsActions } from './hooks/useCatalogAndSettingsActions';
import { useEntityDeleteActions } from './hooks/useEntityDeleteActions';

export type { AppContextType };

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialBootToken] = useState<string | null>(() => getRuntimeApiToken());
  const [initialCachedMeta] = useState<CachedCloudSessionMeta | null>(() =>
    getRuntimeApiToken() ? loadCachedCloudMeta() : null
  );
  const initialCloudActive = Boolean(initialBootToken);
  const initialDemoActive =
    !initialCloudActive &&
    typeof window !== 'undefined' &&
    window.localStorage.getItem(`${STORAGE_KEY}_auth_status`) === 'true';

  // Auto-reset expired demo data ONLY in offline Demo sandbox
  useState(() => {
    if (initialDemoActive) {
      checkAndCleanExpiredDemoStorageOnBoot(false);
    }
  });

  const initialShopId = initialCachedMeta?.activeShop?.shopId || null;
  const initialKeys = getWorkspaceStorageKeys(
    initialCloudActive,
    initialCloudActive || initialDemoActive,
    initialShopId
  );
  const initialShopStoragePrefix = initialKeys.storagePrefix;

  // Core session, workspace, and domain collections state (strictly neutral outside active Demo/Shop)
  const [allUsers, setAllUsers] = useState<User[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix ? loadInitialArray('users', [], initialShopStoragePrefix) : [];
    }
    return initialDemoActive ? loadInitialUsers() : [];
  });
  const [currentUser, setCurrentUser] = useState<User>(() => {
    if (initialCloudActive) {
      return initialCachedMeta?.user || NEUTRAL_USER;
    }
    return initialDemoActive ? loadInitialUsers()[0] || initialUsers[0] : NEUTRAL_USER;
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    () => initialCloudActive || initialDemoActive
  );
  const [authConfig, setAuthConfig] = useState<AuthServerConfig>({
    authMode: 'password',
    databaseConfigured: false,
    multiShopEnabled: true,
  });
  const [isCloudSession, setIsCloudSession] = useState<boolean>(initialCloudActive);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(
    () => Boolean(initialBootToken && !initialCachedMeta)
  );
  const [isHydratingWorkspace, setIsHydratingWorkspace] = useState<boolean>(
    () => initialCloudActive && Boolean(initialShopId)
  );
  const [needsWorkspaceSetup, setNeedsWorkspaceSetup] = useState<boolean>(false);
  const [activeShop, setActiveShop] = useState<ShopSummary | null>(
    () => initialCachedMeta?.activeShop || null
  );
  const [userShops, setUserShops] = useState<ShopSummary[]>(() => initialCachedMeta?.shops || []);
  const [pendingInvitations, setPendingInvitations] = useState<ShopInvitation[]>(
    () => initialCachedMeta?.pendingInvitations || []
  );
  const [shopInvitations, setShopInvitations] = useState<ShopInvitation[]>([]);
  const [featureConfig, setFeatureConfig] = useState<TenantFeatureConfig>(() => {
    if (initialCloudActive && initialCachedMeta?.featureConfig) {
      return normalizeTenantFeatureConfig(initialCachedMeta.featureConfig);
    }
    if (initialDemoActive) {
      try {
        const saved = localStorage.getItem(`${STORAGE_KEY}_demo_features`);
        if (saved) return normalizeTenantFeatureConfig(JSON.parse(saved));
      } catch {
        // Ignore parse error
      }
    }
    return createDefaultTenantFeatureConfig();
  });
  const [resolvedFeatures, setResolvedFeatures] = useState<ResolvedFeatureMap>(() => {
    if (initialCloudActive && initialCachedMeta?.resolvedFeatures) {
      return initialCachedMeta.resolvedFeatures;
    }
    if (initialDemoActive) {
      try {
        const saved = localStorage.getItem(`${STORAGE_KEY}_demo_features`);
        if (saved) return resolveTenantFeatures(normalizeTenantFeatureConfig(JSON.parse(saved)));
      } catch {
        // Ignore parse error
      }
    }
    return DEFAULT_RESOLVED_FEATURES;
  });
  const [isPlatformAdmin, setIsPlatformAdmin] = useState<boolean>(
    () => Boolean(initialCachedMeta?.isPlatformAdmin)
  );
  const [upgradeModalFeature, setUpgradeModalFeature] = useState<FeatureKey | null>(null);
  const shouldUpgradeDemoSeed = initialDemoActive && isDemoSeedUpgradeNeeded();

  const [dealers, setDealers] = useState<Dealer[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix ? loadInitialArray('dealers', [], initialShopStoragePrefix) : [];
    }
    if (!initialDemoActive) return [];
    let loaded = loadInitialArray('dealers', initialDealers);
    if (!loaded.some((d) => d.id === 'dlr-cash')) {
      loaded = [initialDealers[0], ...loaded];
    }
    if (shouldUpgradeDemoSeed) {
      const seedById = new Map(initialDealers.map((d) => [d.id, d]));
      loaded = loaded.map((d) => {
        const seedMatch = seedById.get(d.id);
        if (seedMatch && seedMatch.accountType && !d.accountType) {
          return { ...d, accountType: seedMatch.accountType };
        }
        return d;
      });
      loaded = mergeByMissingId(loaded, initialDealers);
    }
    return loaded;
  });
  const [categories, setCategories] = useState<Category[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('categories', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    const loaded = loadInitialArray('categories', [...initialCategories, mobileCategory]);
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (!isZero && !loaded.some((c) => c.id === mobileCategory.id)) {
      return [...loaded, mobileCategory];
    }
    return loaded;
  });
  const [brands, setBrands] = useState<Brand[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix ? loadInitialArray('brands', [], initialShopStoragePrefix) : [];
    }
    if (!initialDemoActive) return [];
    const loaded = loadInitialArray('brands', initialBrands);
    if (shouldUpgradeDemoSeed) {
      const existingNames = new Set(loaded.map((b) => b.name.trim().toLowerCase()));
      const missing = initialBrands.filter(
        (b) => !loaded.some((eb) => eb.id === b.id) && !existingNames.has(b.name.trim().toLowerCase())
      );
      return missing.length > 0 ? [...loaded, ...missing] : loaded;
    }
    return loaded;
  });
  const [shelves, setShelves] = useState<Shelf[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix ? loadInitialArray('shelves', [], initialShopStoragePrefix) : [];
    }
    if (!initialDemoActive) return [];
    const loaded = loadInitialArray('shelves', [...initialShelves, mobileShelf]);
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (!isZero && !loaded.some((s) => s.id === mobileShelf.id)) {
      return [...loaded, mobileShelf];
    }
    return loaded;
  });
  const [products, setProducts] = useState<Product[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('products', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    let loaded = loadInitialArray('products', [...initialProducts, ...initialMobileProducts]);
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (!isZero && !loaded.some((p) => p.trackingType === 'serialized')) {
      loaded = [...loaded, ...initialMobileProducts];
    } else if (shouldUpgradeDemoSeed) {
      loaded = mergeByMissingId(loaded, initialMobileProducts);
    }
    return loaded;
  });
  const [inventoryLocations, setInventoryLocations] = useState<InventoryLocation[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('inventory', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    let loaded = loadInitialArray('inventory', [
      ...initialInventoryLocations,
      ...initialMobileInventoryLocations,
    ]);
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (!isZero && !loaded.some((l) => l.shelfId === mobileShelf.id)) {
      loaded = [...loaded, ...initialMobileInventoryLocations];
    } else if (shouldUpgradeDemoSeed) {
      if (!loaded.some((l) => l.id === 'inv-mob-5')) {
        loaded = loaded.map((l) =>
          l.id === 'inv-mob-1' && l.quantity === 4 ? { ...l, quantity: 5 } : l
        );
      }
      loaded = mergeByMissingId(loaded, initialMobileInventoryLocations);
    }
    return loaded;
  });
  const [mobileUnits, setMobileUnits] = useState<MobileUnit[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('mobile_units', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (isZero) return [];
    const seedUnits = generateInitialMobileUnits(new Date());
    const loaded = loadInitialArray('mobile_units', seedUnits);
    if (shouldUpgradeDemoSeed) {
      const seedById = new Map(seedUnits.map((u) => [u.id, u]));
      const existingImeis = new Set(loaded.map((u) => u.imei));
      const enriched = loaded.map((u) => {
        const seedMatch = seedById.get(u.id);
        if (!seedMatch) return u;
        return {
          ...u,
          phoneType: u.phoneType || seedMatch.phoneType,
          ram: u.ram || seedMatch.ram,
          supplierDealerId: u.supplierDealerId || seedMatch.supplierDealerId,
          supplierPhone: u.supplierPhone || seedMatch.supplierPhone,
        };
      });
      const additions = seedUnits.filter(
        (su) => !enriched.some((u) => u.id === su.id) && !existingImeis.has(su.imei)
      );
      return additions.length > 0 ? [...enriched, ...additions] : enriched;
    }
    return loaded;
  });
  const [dealerLoans, setDealerLoans] = useState<DealerLoan[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('dealer_loans', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (isZero) return [];
    return loadInitialArray('dealer_loans', generateInitialDealerLoans(new Date()));
  });
  const [supplierPurchases, setSupplierPurchases] = useState<SupplierPurchase[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('supplier_purchases', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (isZero) return [];
    const seedPurchases = generateInitialSupplierPurchases(new Date());
    const loaded = loadInitialArray('supplier_purchases', seedPurchases);
    return shouldUpgradeDemoSeed ? mergeByMissingId(loaded, seedPurchases) : loaded;
  });
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('supplier_payments', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (isZero) return [];
    const seedPayments = generateInitialSupplierPayments(new Date());
    const loaded = loadInitialArray('supplier_payments', seedPayments);
    return shouldUpgradeDemoSeed ? mergeByMissingId(loaded, seedPayments) : loaded;
  });
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('expenses', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (isZero) return [];
    const seedExpenses = generateInitialExpenses(new Date());
    const loaded = loadInitialArray('expenses', seedExpenses);
    return shouldUpgradeDemoSeed ? mergeByMissingId(loaded, seedExpenses) : loaded;
  });
  const [ownerCapitalEntries, setOwnerCapitalEntries] = useState<OwnerCapitalEntry[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('owner_capital_entries', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    const isZero =
      typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true';
    if (isZero) return [];
    const seedOwnerEntries = generateInitialOwnerCapitalEntries(new Date());
    const loaded = loadInitialArray('owner_capital_entries', seedOwnerEntries);
    return shouldUpgradeDemoSeed ? mergeByMissingId(loaded, seedOwnerEntries) : loaded;
  });

  const dealersRef = useRef(dealers);
  dealersRef.current = dealers;
  const supplierPurchasesRef = useRef(supplierPurchases);
  supplierPurchasesRef.current = supplierPurchases;
  const supplierPaymentsRef = useRef(supplierPayments);
  supplierPaymentsRef.current = supplierPayments;
  const expensesRef = useRef(expenses);
  expensesRef.current = expenses;
  const ownerCapitalRef = useRef(ownerCapitalEntries);
  ownerCapitalRef.current = ownerCapitalEntries;

  const [sales, setSales] = useState<Sale[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix ? loadInitialArray('sales', [], initialShopStoragePrefix) : [];
    }
    if (!initialDemoActive) return [];
    try {
      if (typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true') {
        return [];
      }
      const raw = typeof window !== 'undefined' ? localStorage.getItem(`${STORAGE_KEY}_sales`) : null;
      const todayStr = formatLocalDate(new Date());

      if (!raw) {
        const fresh = [...generateInitialMobileDemoSales(new Date()), ...generateDynamicSales(new Date())];
        try {
          localStorage.setItem(`${STORAGE_KEY}_sales`, JSON.stringify(fresh));
        } catch { }
        return fresh;
      }

      const parsed: Sale[] = JSON.parse(raw);
      const hasMobileDemo = parsed.some((s) => s.id === 'sal-mob-demo-1');
      const withMobileDemo = hasMobileDemo
        ? parsed
        : [...generateInitialMobileDemoSales(new Date()), ...parsed];
      const hasTodaySale = withMobileDemo.some(
        (s) => !s.isReversed && s.createdAt && s.createdAt.startsWith(todayStr)
      );

      if (!hasTodaySale) {
        const userCreatedSales = withMobileDemo.filter(
          (s) => !s.id.startsWith('sal-today-') && !s.id.startsWith('sal-h-') && !s.id.startsWith('sal-1') && !s.id.startsWith('sal-2')
        );
        const freshDemoSales = generateDynamicSales(new Date());
        const combined = [...freshDemoSales.slice(0, 6), ...userCreatedSales, ...freshDemoSales.slice(6)];
        try {
          localStorage.setItem(`${STORAGE_KEY}_sales`, JSON.stringify(combined));
        } catch { }
        return combined;
      }
      return withMobileDemo;
    } catch {
      return [...generateInitialMobileDemoSales(new Date()), ...generateDynamicSales(new Date())];
    }
  });

  const [payments, setPayments] = useState<Payment[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('payments', [], initialShopStoragePrefix)
        : [];
    }
    if (!initialDemoActive) return [];
    try {
      if (typeof window !== 'undefined' && localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true') {
        return [];
      }
      const raw = typeof window !== 'undefined' ? localStorage.getItem(`${STORAGE_KEY}_payments`) : null;
      const todayStr = formatLocalDate(new Date());

      if (!raw) {
        const fresh = generateDynamicPayments(new Date());
        try {
          localStorage.setItem(`${STORAGE_KEY}_payments`, JSON.stringify(fresh));
        } catch { }
        return fresh;
      }

      const parsed: Payment[] = JSON.parse(raw);
      const hasTodayPayment = parsed.some(
        (p) => !p.isReversed && p.receivedAt && p.receivedAt.startsWith(todayStr)
      );
      if (!hasTodayPayment) {
        const userCreatedPayments = parsed.filter(
          (p) => !p.id.startsWith('pay-today-') && !p.id.startsWith('pay-h-') && !p.id.startsWith('pay-1') && !p.id.startsWith('pay-2')
        );
        const freshDemoPayments = generateDynamicPayments(new Date());
        const combined = [...freshDemoPayments.slice(0, 6), ...userCreatedPayments, ...freshDemoPayments.slice(6)];
        try {
          localStorage.setItem(`${STORAGE_KEY}_payments`, JSON.stringify(combined));
        } catch { }
        return combined;
      }
      return parsed;
    } catch {
      return generateDynamicPayments(new Date());
    }
  });

  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('movements', [], initialShopStoragePrefix)
        : [];
    }
    return initialDemoActive ? loadInitialArray('movements', initialStockMovements) : [];
  });
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('adjustments', [], initialShopStoragePrefix)
        : [];
    }
    return initialDemoActive ? loadInitialArray('adjustments', initialStockAdjustments) : [];
  });
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('audit', [], initialShopStoragePrefix)
        : [];
    }
    return initialDemoActive ? loadInitialArray('audit', initialAuditLogs) : [];
  });
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('notifications', [], initialShopStoragePrefix)
        : [];
    }
    return initialDemoActive ? loadInitialArray('notifications', initialNotifications) : [];
  });
  const [businessSettings, setBusinessSettings] = useState<BusinessSettings>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialObject('biz', NEUTRAL_BUSINESS_SETTINGS, initialShopStoragePrefix)
        : NEUTRAL_BUSINESS_SETTINGS;
    }
    return initialDemoActive
      ? loadInitialObject('biz', initialBusinessSettings, STORAGE_KEY)
      : NEUTRAL_BUSINESS_SETTINGS;
  });
  const [creditPolicy, setCreditPolicy] = useState<CreditPolicySettings>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialObject('credit', NEUTRAL_CREDIT_POLICY, initialShopStoragePrefix)
        : NEUTRAL_CREDIT_POLICY;
    }
    return initialDemoActive
      ? loadInitialObject('credit', initialCreditPolicySettings, STORAGE_KEY)
      : NEUTRAL_CREDIT_POLICY;
  });
  const [dailyRegisters, setDailyRegisters] = useState<DailyRegister[]>(() => {
    if (initialCloudActive) {
      return initialShopStoragePrefix
        ? loadInitialArray('daily_registers', [], initialShopStoragePrefix)
        : [];
    }
    return initialDemoActive ? loadInitialArray('daily_registers', [], STORAGE_KEY) : [];
  });
  const dailyRegistersRef = useRef(dailyRegisters);
  dailyRegistersRef.current = dailyRegisters;

  // UI & Navigation state
  const [superAdminViewingShop, setSuperAdminViewingShop] = useState<{
    shopId: string;
    shopName: string;
  } | null>(() => initialCachedMeta?.superAdminViewingShop || null);
  const [activeRoute, setActiveRouteState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname || '/';
      if (p === '/admin' || p.startsWith('/admin/')) return p;
      try {
        const savedRoute = window.localStorage.getItem(ACTIVE_ROUTE_KEY);
        if (savedRoute && savedRoute !== '/login' && savedRoute.startsWith('/')) {
          return savedRoute;
        }
      } catch { }
    }
    return '/dashboard';
  });

  const setActiveRoute = useCallback((nextRoute: string) => {
    setActiveRouteState(nextRoute);
    if (typeof window !== 'undefined') {
      try {
        if (nextRoute && nextRoute !== '/login') {
          window.localStorage.setItem(ACTIVE_ROUTE_KEY, nextRoute);
        }
      } catch { }
      const currentPath = window.location.pathname;
      if (nextRoute === '/admin' || nextRoute.startsWith('/admin/')) {
        if (currentPath !== nextRoute) window.history.pushState({}, '', nextRoute);
      } else if (currentPath === '/admin' || currentPath.startsWith('/admin/')) {
        window.history.pushState({}, '', '/');
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const p = window.location.pathname || '/';
      if (p === '/admin' || p.startsWith('/admin/')) {
        setActiveRouteState(p);
      } else {
        setActiveRouteState((prev) => (prev.startsWith('/admin') ? '/dashboard' : prev));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const workspaceKeys = getWorkspaceStorageKeys(isCloudSession, isAuthenticated, activeShop?.shopId);
  const activeStoragePrefix = workspaceKeys.storagePrefix;
  const activeOfflineQueueKey = workspaceKeys.offlineQueueKey;
  const activeOutboxKey = workspaceKeys.outboxKey;
  const activePosTargetDealerKey = workspaceKeys.posTargetDealerKey;

  const [selectedDealerId, setSelectedDealerIdState] = useState<string | null>(() => {
    if (!initialKeys.posTargetDealerKey) return null;
    try {
      return localStorage.getItem(initialKeys.posTargetDealerKey);
    } catch {
      return null;
    }
  });
  const setSelectedDealerId = useCallback(
    (id: string | null) => {
      setSelectedDealerIdState(id);
      if (!activePosTargetDealerKey) return;
      try {
        if (id) localStorage.setItem(activePosTargetDealerKey, id);
        else localStorage.removeItem(activePosTargetDealerKey);
      } catch { }
    },
    [activePosTargetDealerKey]
  );
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isLowStockDrawerOpen, setIsLowStockDrawerOpen] = useState<boolean>(false);
  const [selectedProductForAdjustment, setSelectedProductForAdjustment] =
    useState<Product | null>(null);

  const openLowStockDrawer = useCallback(() => setIsLowStockDrawerOpen(true), []);
  const openStockAdjustmentForProduct = useCallback(
    (product: Product) => {
      setSelectedProductForAdjustment(product);
      setIsLowStockDrawerOpen(false);
      setActiveRoute('/inventory/adjustments');
    },
    [setActiveRoute]
  );

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      if (toast.type === 'error') playAppleSound('error');
      else if (toast.type === 'warning') playAppleSound('warning');
      else if (toast.type === 'success') playAppleSound('success');
      else playAppleSound('tap');

      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => removeToast(id), 4500);
    },
    [removeToast]
  );

  const logAudit = useCallback(
    (
      actionVerb: AuditLog['actionVerb'],
      entityType: AuditLog['entityType'],
      entityId: string,
      summary: string,
      beforeState?: string,
      afterState?: string
    ) => {
      const newAudit: AuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        timestamp: formatLocalTimestamp(new Date(), true),
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        actionVerb,
        entityType,
        entityId,
        summary,
        beforeState,
        afterState,
      };
      setAuditLogs((prev) => [newAudit, ...prev]);
    },
    [currentUser]
  );

  const canDeleteEntity = useCallback(
    () => canUserReverseOrDeleteTransactions(currentUser),
    [currentUser]
  );

  const purgeLocalHistory = useCallback((tokens: Array<string | undefined | null>) => {
    const clean = tokens.map((t) => (t || '').trim().toLowerCase()).filter((t) => t.length >= 3);
    if (clean.length === 0) return;

    setAuditLogs((prev) =>
      prev.filter((log) => {
        const hay = `${log.entityId || ''} ${log.summary || ''} ${log.beforeState || ''} ${log.afterState || ''}`.toLowerCase();
        return !clean.some((tok) => hay.includes(tok));
      })
    );
    setNotifications((prev) =>
      prev.filter((n) => {
        const hay = `${n.linkUrl || ''} ${n.title || ''} ${n.message || ''}`.toLowerCase();
        return !clean.some((tok) => hay.includes(tok));
      })
    );
  }, []);

  // Modular domain hooks
  const outbox = useOutboxSyncEngine({
    isAuthenticated,
    isCloudSession,
    isHydratingWorkspace,
    initialOfflineQueueKey: initialKeys.offlineQueueKey,
    initialOutboxKey: initialKeys.outboxKey,
    activeOfflineQueueKey,
    activeOutboxKey,
    showToast,
    logAudit,
    setSales,
    setPayments,
    setDealerLoans,
    setSupplierPurchases,
    setSupplierPayments,
    setExpenses,
    setOwnerCapitalEntries,
  });

  const demoReset = useDemoAndResetData({
    isAuthenticated,
    isCloudSession,
    isOnline: outbox.isOnline,
    activeStoragePrefix,
    activeOfflineQueueKey,
    activeOutboxKey,
    currentUser,
    backendConfig: outbox.backendConfig,
    showToast,
    setAllUsers,
    setDealers,
    setCategories,
    setBrands,
    setShelves,
    setProducts,
    setInventoryLocations,
    setMobileUnits,
    setDealerLoans,
    setSupplierPurchases,
    setSupplierPayments,
    setExpenses,
    setOwnerCapitalEntries,
    setSales,
    setPayments,
    setStockMovements,
    setStockAdjustments,
    setAuditLogs,
    setNotifications,
    setDailyRegisters,
    setBusinessSettings,
    setCreditPolicy,
    setOfflineQueue: outbox.setOfflineQueue,
    setSyncOutbox: outbox.setSyncOutbox,
  });

  const auth = useAuthAndCloudSession({
    initialBootToken,
    initialCachedMeta,
    allUsers,
    setAllUsers,
    currentUser,
    setCurrentUser,
    setIsAuthenticated,
    setAuthConfig,
    isCloudSession,
    setIsCloudSession,
    setIsRestoringSession,
    setIsHydratingWorkspace,
    setNeedsWorkspaceSetup,
    activeShop,
    setActiveShop,
    setUserShops,
    setPendingInvitations,
    setShopInvitations,
    setFeatureConfig,
    resolvedFeatures,
    setResolvedFeatures,
    isPlatformAdmin,
    setIsPlatformAdmin,
    setSuperAdminViewingShop,
    setUpgradeModalFeature,
    activeRoute,
    setActiveRoute,
    backendConfig: outbox.backendConfig,
    updateBackendConfig: outbox.updateBackendConfig,
    showToast,
    seedDemoData: demoReset.seedDemoData,
    setSyncOutbox: outbox.setSyncOutbox,
    setOfflineQueue: outbox.setOfflineQueue,
    setDealers,
    setCategories,
    setBrands,
    setShelves,
    setProducts,
    setInventoryLocations,
    setMobileUnits,
    setDealerLoans,
    setSupplierPurchases,
    setSupplierPayments,
    setExpenses,
    setOwnerCapitalEntries,
    setDailyRegisters,
    setSales,
    setPayments,
    setStockMovements,
    setStockAdjustments,
    setAuditLogs,
    setNotifications,
    setBusinessSettings,
    setCreditPolicy,
    setSelectedDealerId,
    setSelectedSaleId,
    setSelectedEmployeeId,
    setSelectedProductForAdjustment,
  });

  useWorkspacePersistence({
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
    navigatorOnline: outbox.navigatorOnline,
    simulatedOffline: outbox.simulatedOffline,
    backendConfig: outbox.backendConfig,
    isSyncingOutbox: outbox.isSyncingOutbox,
    isSyncDrawerOpen: outbox.isSyncDrawerOpen,
    offlineQueue: outbox.offlineQueue,
    syncOutbox: outbox.syncOutbox,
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
  });

  const registerFinance = useRegisterAndFinanceActions({
    currentUser,
    isCloudSession,
    isOnline: outbox.isOnline,
    backendConfig: outbox.backendConfig,
    resolvedFeatures,
    isFeatureEnabled: auth.isFeatureEnabled,
    openUpgradeModal: auth.openUpgradeModal,
    showToast,
    logAudit,
    enqueueOutboxOperation: outbox.enqueueOutboxOperation,
    canDeleteEntity,
    purgeLocalHistory,
    dealers,
    sales,
    dealerLoans,
    payments,
    mobileUnits,
    products,
    inventoryLocations,
    supplierPurchases,
    supplierPayments,
    supplierPaymentsRef,
    expenses,
    expensesRef,
    setExpenses,
    ownerCapitalEntries,
    ownerCapitalRef,
    setOwnerCapitalEntries,
    dailyRegistersRef,
    setDailyRegisters,
    setAuditLogs,
  });

  const supplierMobile = useSupplierAndMobileActions({
    currentUser,
    isOnline: outbox.isOnline,
    backendConfig: outbox.backendConfig,
    showToast,
    canDeleteEntity,
    resolveTransactionTimestamp: registerFinance.resolveTransactionTimestamp,
    enqueueOutboxOperation: outbox.enqueueOutboxOperation,
    dealers,
    dealersRef,
    setDealers,
    supplierPurchases,
    supplierPurchasesRef,
    setSupplierPurchases,
    supplierPayments,
    supplierPaymentsRef,
    setSupplierPayments,
    mobileUnits,
    setMobileUnits,
    products,
    setProducts,
    brands,
    setBrands,
    categories,
    setCategories,
    shelves,
    setInventoryLocations,
    setAuditLogs,
  });

  const salesDealer = useSalesAndDealerActions({
    currentUser,
    isCloudSession,
    isOnline: outbox.isOnline,
    activeStoragePrefix: activeStoragePrefix || STORAGE_KEY,
    backendConfig: outbox.backendConfig,
    creditPolicy,
    showToast,
    logAudit,
    resolveTransactionTimestamp: registerFinance.resolveTransactionTimestamp,
    enqueueOutboxOperation: outbox.enqueueOutboxOperation,
    dealers,
    sales,
    setSales,
    payments,
    setPayments,
    dealerLoans,
    setDealerLoans,
    supplierPurchases,
    supplierPayments,
    products,
    mobileUnits,
    setMobileUnits,
    inventoryLocations,
    setInventoryLocations,
    dailyRegisters,
    setDailyRegisters,
    setAuditLogs,
    setNotifications,
    setOfflineQueue: outbox.setOfflineQueue,
  });

  const catalogSettings = useCatalogAndSettingsActions({
    currentUser,
    setCurrentUser,
    isCloudSession,
    isOnline: outbox.isOnline,
    backendConfig: outbox.backendConfig,
    isFeatureEnabled: auth.isFeatureEnabled,
    setActiveShop,
    showToast,
    logAudit,
    enqueueOutboxOperation: outbox.enqueueOutboxOperation,
    purgeLocalHistory,
    allUsers,
    setAllUsers,
    dealers,
    dealersRef,
    setDealers,
    products,
    setProducts,
    categories,
    setCategories,
    brands,
    setBrands,
    shelves,
    setShelves,
    inventoryLocations,
    setInventoryLocations,
    mobileUnits,
    setMobileUnits,
    setSales,
    setDealerLoans,
    setPayments,
    setSupplierPurchases,
    setSupplierPayments,
    setStockMovements,
    setStockAdjustments,
    setAuditLogs,
    setNotifications,
    setBusinessSettings,
    setCreditPolicy,
  });

  const deletes = useEntityDeleteActions({
    currentUser,
    isCloudSession,
    isOnline: outbox.isOnline,
    backendConfig: outbox.backendConfig,
    showToast,
    canDeleteEntity,
    purgeLocalHistory,
    enqueueOutboxOperation: outbox.enqueueOutboxOperation,
    allUsers,
    setAllUsers,
    dealers,
    setDealers,
    products,
    setProducts,
    categories,
    setCategories,
    brands,
    setBrands,
    sales,
    setSales,
    payments,
    setPayments,
    dealerLoans,
    setDealerLoans,
    supplierPurchases,
    setSupplierPurchases,
    supplierPayments,
    setSupplierPayments,
    mobileUnits,
    setMobileUnits,
    setInventoryLocations,
    stockMovements,
    setStockMovements,
    stockAdjustments,
    setStockAdjustments,
    setAuditLogs,
  });

  const isZeroState = products.length === 0 && sales.length === 0 && mobileUnits.length === 0;

  const contextValue = useMemo(
    () => ({
      isAuthenticated,
      setIsAuthenticated,
      login: auth.login,
      loginDemoUser: auth.loginDemoUser,
      logout: auth.logout,
      registerUser: auth.registerUser,
      sendPasswordResetOtp: auth.sendPasswordResetOtp,
      verifyPasswordResetOtp: auth.verifyPasswordResetOtp,
      resetPasswordWithOtp: auth.resetPasswordWithOtp,
      currentUser,
      setCurrentUser,
      switchRole: auth.switchRole,
      allUsers,
      authConfig,
      isCloudSession,
      isRestoringSession,
      isHydratingWorkspace,
      needsWorkspaceSetup,
      setNeedsWorkspaceSetup,
      activeShop,
      userShops,
      pendingInvitations,
      shopInvitations,
      signInCloud: auth.signInCloud,
      registerCloudAccount: auth.registerCloudAccount,
      changeCloudPassword: auth.changeCloudPassword,
      createShopWorkspace: auth.createShopWorkspace,
      switchShopWorkspace: auth.switchShopWorkspace,
      acceptShopInvitation: auth.acceptShopInvitation,
      refreshWorkspaceFromServer: auth.refreshWorkspaceFromServer,
      inviteEmployee: auth.inviteEmployee,
      revokeShopInvitation: auth.revokeShopInvitation,
      featureConfig,
      resolvedFeatures,
      isPlatformAdmin,
      setIsPlatformAdmin,
      superAdminViewingShop,
      signInSuperAdmin: auth.signInSuperAdmin,
      claimSuperAdmin: auth.claimSuperAdmin,
      replaceSuperAdmin: auth.replaceSuperAdmin,
      openShopPosAsSuperAdmin: auth.openShopPosAsSuperAdmin,
      returnToSuperAdminPortal: auth.returnToSuperAdminPortal,
      isFeatureEnabled: auth.isFeatureEnabled,
      getFeatureState: auth.getFeatureState,
      upgradeModalFeature,
      openUpgradeModal: auth.openUpgradeModal,
      closeUpgradeModal: auth.closeUpgradeModal,
      refreshShopFeatures: auth.refreshShopFeatures,
      updateDemoFeatureConfig: auth.updateDemoFeatureConfig,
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
      logAudit,
      isOnline: outbox.isOnline,
      simulatedOffline: outbox.simulatedOffline,
      setSimulatedOffline: outbox.setSimulatedOffline,
      offlineQueue: outbox.offlineQueue,
      syncOutbox: outbox.syncOutbox,
      pendingSyncCount: outbox.pendingSyncCount,
      isSyncingOutbox: outbox.isSyncingOutbox,
      backendConfig: outbox.backendConfig,
      updateBackendConfig: outbox.updateBackendConfig,
      testBackendConnection: outbox.testBackendConnection,
      syncOfflineSales: outbox.syncOfflineSales,
      syncOutboxNow: outbox.syncOutboxNow,
      clearSyncedOutbox: outbox.clearSyncedOutbox,
      runFinancialIntegrityCheck: registerFinance.runFinancialIntegrityCheck,
      queueOfflineSale: salesDealer.queueOfflineSale,
      getProductStock: catalogSettings.getProductStock,
      getProductShelves: catalogSettings.getProductShelves,
      getDealerBalance: salesDealer.getDealerBalance,
      getDealerLedger: salesDealer.getDealerLedger,
      getDealerTotalSales: salesDealer.getDealerTotalSales,
      getDealerTotalLoans: salesDealer.getDealerTotalLoans,
      getDealerTotalPaid: salesDealer.getDealerTotalPaid,
      getDealerPayableBalance: salesDealer.getDealerPayableBalance,
      getDealerTotalTaken: salesDealer.getDealerTotalTaken,
      getDealerTotalPaidToShop: salesDealer.getDealerTotalPaidToShop,
      getDealerPayableLedger: salesDealer.getDealerPayableLedger,
      findMobileUnitByImei: supplierMobile.findMobileUnitByImei,
      createSale: salesDealer.createSale,
      recordPayment: salesDealer.recordPayment,
      giveDealerLoan: salesDealer.giveDealerLoan,
      recordSupplierPurchase: supplierMobile.recordSupplierPurchase,
      recordSupplierPayment: supplierMobile.recordSupplierPayment,
      reverseDealerLoan: salesDealer.reverseDealerLoan,
      reverseSale: salesDealer.reverseSale,
      reversePayment: salesDealer.reversePayment,
      updateTransactionPaymentMethod: salesDealer.updateTransactionPaymentMethod,
      returnSaleItems: salesDealer.returnSaleItems,
      reverseSupplierPurchase: supplierMobile.reverseSupplierPurchase,
      reverseSupplierPayment: supplierMobile.reverseSupplierPayment,
      addExpense: registerFinance.addExpense,
      reverseExpense: registerFinance.reverseExpense,
      deleteExpense: registerFinance.deleteExpense,
      addOwnerCapitalEntry: registerFinance.addOwnerCapitalEntry,
      reverseOwnerCapitalEntry: registerFinance.reverseOwnerCapitalEntry,
      deleteOwnerCapitalEntry: registerFinance.deleteOwnerCapitalEntry,
      deleteSale: deletes.deleteSale,
      deletePayment: deletes.deletePayment,
      deleteDealerLoan: deletes.deleteDealerLoan,
      deleteSupplierPurchase: deletes.deleteSupplierPurchase,
      deleteSupplierPayment: deletes.deleteSupplierPayment,
      addMobileUnitsBatch: supplierMobile.addMobileUnitsBatch,
      updateMobileUnit: supplierMobile.updateMobileUnit,
      deleteMobileUnit: deletes.deleteMobileUnit,
      moveStock: catalogSettings.moveStock,
      adjustStock: catalogSettings.adjustStock,
      restockProduct: catalogSettings.restockProduct,
      deleteStockMovement: deletes.deleteStockMovement,
      deleteStockAdjustment: deletes.deleteStockAdjustment,
      addDealer: catalogSettings.addDealer,
      updateDealer: catalogSettings.updateDealer,
      deleteDealer: deletes.deleteDealer,
      addProduct: catalogSettings.addProduct,
      updateProduct: catalogSettings.updateProduct,
      deleteProduct: deletes.deleteProduct,
      addCategory: catalogSettings.addCategory,
      updateCategory: catalogSettings.updateCategory,
      deleteCategory: deletes.deleteCategory,
      addBrand: catalogSettings.addBrand,
      updateBrand: catalogSettings.updateBrand,
      deleteBrand: deletes.deleteBrand,
      addShelf: catalogSettings.addShelf,
      updateShelf: catalogSettings.updateShelf,
      deleteShelf: catalogSettings.deleteShelf,
      addEmployee: catalogSettings.addEmployee,
      updateEmployee: catalogSettings.updateEmployee,
      deleteEmployee: deletes.deleteEmployee,
      deleteAuditLog: deletes.deleteAuditLog,
      clearAuditLogs: deletes.clearAuditLogs,
      dailyRegisters,
      getClosedRegisterForDate: registerFinance.getClosedRegisterForDate,
      openDailyRegister: registerFinance.openDailyRegister,
      updateDailyRegisterOpening: registerFinance.updateDailyRegisterOpening,
      closeDailyRegister: registerFinance.closeDailyRegister,
      reopenDailyRegister: registerFinance.reopenDailyRegister,
      deleteDailyRegister: registerFinance.deleteDailyRegister,
      updateBusinessSettings: catalogSettings.updateBusinessSettings,
      updateCreditPolicy: catalogSettings.updateCreditPolicy,
      markNotificationAsRead: catalogSettings.markNotificationAsRead,
      markAllNotificationsAsRead: catalogSettings.markAllNotificationsAsRead,
      toasts,
      showToast,
      removeToast,
      activeRoute,
      setActiveRoute,
      selectedDealerId,
      setSelectedDealerId,
      selectedSaleId,
      setSelectedSaleId,
      selectedEmployeeId,
      setSelectedEmployeeId,
      sidebarCollapsed,
      setSidebarCollapsed,
      globalSearchQuery,
      setGlobalSearchQuery,
      isLowStockDrawerOpen,
      setIsLowStockDrawerOpen,
      openLowStockDrawer,
      isSyncDrawerOpen: outbox.isSyncDrawerOpen,
      setIsSyncDrawerOpen: outbox.setIsSyncDrawerOpen,
      selectedProductForAdjustment,
      setSelectedProductForAdjustment,
      openStockAdjustmentForProduct,
      getLowStockProducts: catalogSettings.getLowStockProducts,
      users: allUsers,
      resetAllData: demoReset.resetAllData,
      resetToDemoData: demoReset.seedDemoData,
      resetDataToZero: demoReset.resetDataToZero,
      seedDemoData: demoReset.seedDemoData,
      loadStressTestData: demoReset.loadStressTestData,
      isZeroState,
    }),
    [
      isAuthenticated,
      auth,
      currentUser,
      allUsers,
      authConfig,
      isCloudSession,
      isRestoringSession,
      isHydratingWorkspace,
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
      logAudit,
      outbox,
      registerFinance,
      salesDealer,
      catalogSettings,
      supplierMobile,
      deletes,
      dailyRegisters,
      toasts,
      showToast,
      removeToast,
      activeRoute,
      setActiveRoute,
      selectedDealerId,
      selectedSaleId,
      selectedEmployeeId,
      sidebarCollapsed,
      globalSearchQuery,
      isLowStockDrawerOpen,
      openLowStockDrawer,
      selectedProductForAdjustment,
      openStockAdjustmentForProduct,
      demoReset,
      isZeroState,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
