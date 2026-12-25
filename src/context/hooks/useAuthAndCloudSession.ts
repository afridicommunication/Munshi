import { useCallback, useEffect, useState } from 'react';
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
  FeatureAccessState,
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
  UserPermissionOverrides,
  UserRole,
} from '../../types';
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
} from '../../data/mockData';
import { formatLocalDate, formatLocalTimestamp } from '../../lib/dateUtils';
import { sha256 } from '../../lib/utils';
import {
  createDefaultTenantFeatureConfig,
  getFirstAccessibleRoute,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
} from '../../lib/featureFlags';
import {
  getDemoConfigSignature,
  resolveDemoPresetFromUrl,
} from '../../lib/demoSandbox';
import {
  acceptShopInviteApi,
  AuthSessionResponse,
  BootstrapSnapshotResponse,
  changePasswordApi,
  claimSuperAdminApi,
  createShopApi,
  fetchAuthConfig,
  fetchAuthMeApi,
  fetchBootstrapApi,
  fetchShopFeaturesApi,
  inviteEmployeeApi,
  isRecoverableNetworkError,
  loginSuperAdminApi,
  loginWithPasswordApi,
  registerWithPasswordApi,
  replaceSuperAdminApi,
  revokeInvitationApi,
  setRuntimeApiToken,
  setRuntimePlatformAdminKey,
  setRuntimeShopId,
  switchShopApi,
} from '../../lib/apiAdapter';
import { idbLoadWorkspaceSnapshot } from '../../lib/indexedDb';
import { useMunshiStore } from '../../store/useMunshiStore';
import { clearQueryCache } from '../../store/useQueryCacheStore';
import {
  ACTIVE_ROUTE_KEY,
  CachedCloudSessionMeta,
  DEMO_EXPIRATION_MS,
  DEMO_SESSION_TIMESTAMP_KEY,
  NEUTRAL_BUSINESS_SETTINGS,
  NEUTRAL_CREDIT_POLICY,
  NEUTRAL_USER,
  STORAGE_KEY,
  WORKSPACE_IDB_SNAPSHOT_KEYS,
  applyIdbWorkspaceSnapshot,
  loadCachedCloudMeta,
  loadInitialArray,
  loadInitialObject,
  loadInitialUsers,
  saveCachedCloudMeta,
} from '../storageHelpers';

interface UseAuthAndCloudSessionParams {
  initialBootToken: string | null;
  initialCachedMeta: CachedCloudSessionMeta | null;
  allUsers: User[];
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  currentUser: User;
  setCurrentUser: React.Dispatch<React.SetStateAction<User>>;
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  setAuthConfig: React.Dispatch<React.SetStateAction<AuthServerConfig>>;
  isCloudSession: boolean;
  setIsCloudSession: React.Dispatch<React.SetStateAction<boolean>>;
  setIsRestoringSession: React.Dispatch<React.SetStateAction<boolean>>;
  setIsHydratingWorkspace: React.Dispatch<React.SetStateAction<boolean>>;
  setNeedsWorkspaceSetup: React.Dispatch<React.SetStateAction<boolean>>;
  activeShop: ShopSummary | null;
  setActiveShop: React.Dispatch<React.SetStateAction<ShopSummary | null>>;
  setUserShops: React.Dispatch<React.SetStateAction<ShopSummary[]>>;
  setPendingInvitations: React.Dispatch<React.SetStateAction<ShopInvitation[]>>;
  setShopInvitations: React.Dispatch<React.SetStateAction<ShopInvitation[]>>;
  setFeatureConfig: React.Dispatch<React.SetStateAction<TenantFeatureConfig>>;
  resolvedFeatures: ResolvedFeatureMap;
  setResolvedFeatures: React.Dispatch<React.SetStateAction<ResolvedFeatureMap>>;
  isPlatformAdmin: boolean;
  setIsPlatformAdmin: React.Dispatch<React.SetStateAction<boolean>>;
  setSuperAdminViewingShop: React.Dispatch<
    React.SetStateAction<{ shopId: string; shopName: string } | null>
  >;
  setUpgradeModalFeature: React.Dispatch<React.SetStateAction<FeatureKey | null>>;
  activeRoute: string;
  setActiveRoute: (nextRoute: string) => void;
  backendConfig: BackendConnectionConfig;
  updateBackendConfig: (partial: Partial<BackendConnectionConfig>) => void;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  seedDemoData: () => void;
  setSyncOutbox: React.Dispatch<React.SetStateAction<SyncOutboxOperation[]>>;
  setOfflineQueue: React.Dispatch<React.SetStateAction<OfflineQueuedSale[]>>;
  setDealers: React.Dispatch<React.SetStateAction<Dealer[]>>;
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  setBrands: React.Dispatch<React.SetStateAction<Brand[]>>;
  setShelves: React.Dispatch<React.SetStateAction<Shelf[]>>;
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  setInventoryLocations: React.Dispatch<React.SetStateAction<InventoryLocation[]>>;
  setMobileUnits: React.Dispatch<React.SetStateAction<MobileUnit[]>>;
  setDealerLoans: React.Dispatch<React.SetStateAction<DealerLoan[]>>;
  setSupplierPurchases: React.Dispatch<React.SetStateAction<SupplierPurchase[]>>;
  setSupplierPayments: React.Dispatch<React.SetStateAction<SupplierPayment[]>>;
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  setOwnerCapitalEntries: React.Dispatch<React.SetStateAction<OwnerCapitalEntry[]>>;
  setDailyRegisters: React.Dispatch<React.SetStateAction<DailyRegister[]>>;
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  setStockAdjustments: React.Dispatch<React.SetStateAction<StockAdjustment[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  setCreditPolicy: React.Dispatch<React.SetStateAction<CreditPolicySettings>>;
  setSelectedDealerId: (id: string | null) => void;
  setSelectedSaleId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedEmployeeId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedProductForAdjustment: React.Dispatch<React.SetStateAction<Product | null>>;
}

function mergePendingWithServer<T extends { id: string; syncStatus?: string }>(
  prev: T[],
  serverItems?: T[],
  cachedShopItems?: T[]
): T[] {
  const combinedLocal = [...prev, ...(cachedShopItems || [])];
  const pendingById = new Map<string, T>();
  for (const item of combinedLocal) {
    if (item.syncStatus === 'pending_sync' && !pendingById.has(item.id)) {
      pendingById.set(item.id, item);
    }
  }
  if (pendingById.size === 0) return serverItems || [];
  const serverIds = new Set((serverItems || []).map((item) => item.id));
  const unsynced = Array.from(pendingById.values()).filter((item) => !serverIds.has(item.id));
  return [...unsynced, ...(serverItems || [])];
}

export function useAuthAndCloudSession(params: UseAuthAndCloudSessionParams) {
  const {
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
    backendConfig,
    updateBackendConfig,
    showToast,
    seedDemoData,
    setSyncOutbox,
    setOfflineQueue,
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
  } = params;

  const [activeOtps, setActiveOtps] = useState<
    Record<string, { code: string; expiresAt: number; attempts: number }>
  >({});

  // Atomically wipe all tenant/demo workspace state so cross-tenant or mock flashes never happen
  const clearWorkspaceData = useCallback(
    (options?: { keepUser?: boolean }) => {
      if (!options?.keepUser) {
        setCurrentUser(NEUTRAL_USER);
      }
      setAllUsers([]);
      setShopInvitations([]);
      setDealers([]);
      setCategories([]);
      setBrands([]);
      setShelves([]);
      setProducts([]);
      setInventoryLocations([]);
      setMobileUnits([]);
      setDealerLoans([]);
      setSupplierPurchases([]);
      setSupplierPayments([]);
      setExpenses([]);
      setOwnerCapitalEntries([]);
      setDailyRegisters([]);
      setSales([]);
      setPayments([]);
      setStockMovements([]);
      setStockAdjustments([]);
      setAuditLogs([]);
      setNotifications([]);
      setBusinessSettings(NEUTRAL_BUSINESS_SETTINGS);
      setCreditPolicy(NEUTRAL_CREDIT_POLICY);
      setSyncOutbox([]);
      setOfflineQueue([]);
      setSelectedDealerId(null);
      setSelectedSaleId(null);
      setSelectedEmployeeId(null);
      setSelectedProductForAdjustment(null);
      useMunshiStore.getState().resetWorkspaceData();
    },
    [
      setCurrentUser,
      setAllUsers,
      setShopInvitations,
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
      setSyncOutbox,
      setOfflineQueue,
      setSelectedDealerId,
      setSelectedSaleId,
      setSelectedEmployeeId,
      setSelectedProductForAdjustment,
    ]
  );

  // Explicit Demo Sandbox loader: ONLY invoked when entering offline Demo Mode
  const loadDemoWorkspaceData = useCallback(() => {
    let activeDemoConfig = createDefaultTenantFeatureConfig();
    try {
      const urlPreset = resolveDemoPresetFromUrl();
      const savedDemoFeatures = localStorage.getItem(`${STORAGE_KEY}_demo_features`);
      activeDemoConfig = urlPreset
        ? normalizeTenantFeatureConfig(urlPreset.featureConfig)
        : savedDemoFeatures
          ? normalizeTenantFeatureConfig(JSON.parse(savedDemoFeatures))
          : createDefaultTenantFeatureConfig();
      if (urlPreset) {
        localStorage.setItem(`${STORAGE_KEY}_demo_features`, JSON.stringify(activeDemoConfig));
      }
      setFeatureConfig(activeDemoConfig);
      setResolvedFeatures(resolveTenantFeatures(activeDemoConfig));
    } catch {
      const demoDefault = createDefaultTenantFeatureConfig();
      activeDemoConfig = demoDefault;
      setFeatureConfig(demoDefault);
      setResolvedFeatures(resolveTenantFeatures(demoDefault));
    }

    const expectedSig = getDemoConfigSignature(activeDemoConfig);
    const savedSig = localStorage.getItem(`${STORAGE_KEY}_demo_features_sig`);
    if (savedSig !== expectedSig) {
      seedDemoData();
      return;
    }

    const demoUsers = loadInitialUsers();
    setAllUsers(demoUsers);
    setDealers(loadInitialArray('dealers', initialDealers, STORAGE_KEY));
    setCategories(
      loadInitialArray('categories', [...initialCategories, mobileCategory], STORAGE_KEY)
    );
    setBrands(loadInitialArray('brands', initialBrands, STORAGE_KEY));
    setShelves(loadInitialArray('shelves', [...initialShelves, mobileShelf], STORAGE_KEY));
    setProducts(
      loadInitialArray('products', [...initialProducts, ...initialMobileProducts], STORAGE_KEY)
    );
    setInventoryLocations(
      loadInitialArray(
        'inventory',
        [...initialInventoryLocations, ...initialMobileInventoryLocations],
        STORAGE_KEY
      )
    );
    setMobileUnits(
      loadInitialArray('mobile_units', generateInitialMobileUnits(new Date()), STORAGE_KEY)
    );
    setDealerLoans(
      loadInitialArray('dealer_loans', generateInitialDealerLoans(new Date()), STORAGE_KEY)
    );
    setSupplierPurchases(
      loadInitialArray(
        'supplier_purchases',
        generateInitialSupplierPurchases(new Date()),
        STORAGE_KEY
      )
    );
    setSupplierPayments(
      loadInitialArray('supplier_payments', generateInitialSupplierPayments(new Date()), STORAGE_KEY)
    );
    setExpenses(loadInitialArray('expenses', generateInitialExpenses(new Date()), STORAGE_KEY));
    setOwnerCapitalEntries(
      loadInitialArray(
        'owner_capital_entries',
        generateInitialOwnerCapitalEntries(new Date()),
        STORAGE_KEY
      )
    );
    setDailyRegisters(loadInitialArray('daily_registers', [], STORAGE_KEY));
    setSales(
      loadInitialArray(
        'sales',
        [...generateInitialMobileDemoSales(new Date()), ...generateDynamicSales(new Date())],
        STORAGE_KEY
      )
    );
    setPayments(loadInitialArray('payments', generateDynamicPayments(new Date()), STORAGE_KEY));
    setStockMovements(loadInitialArray('movements', initialStockMovements, STORAGE_KEY));
    setStockAdjustments(loadInitialArray('adjustments', initialStockAdjustments, STORAGE_KEY));
    setAuditLogs(loadInitialArray('audit', initialAuditLogs, STORAGE_KEY));
    setNotifications(loadInitialArray('notifications', initialNotifications, STORAGE_KEY));
    setBusinessSettings(loadInitialObject('biz', initialBusinessSettings, STORAGE_KEY));
    setCreditPolicy(loadInitialObject('credit', initialCreditPolicySettings, STORAGE_KEY));
    try {
      const demoOutbox = localStorage.getItem('munshi_sync_outbox_demo_v1');
      setSyncOutbox(demoOutbox ? JSON.parse(demoOutbox) : []);
    } catch {
      setSyncOutbox([]);
    }
    try {
      const demoQueue = localStorage.getItem('wholesale_offline_sales_queue_demo_v1');
      setOfflineQueue(demoQueue ? JSON.parse(demoQueue) : []);
    } catch {
      setOfflineQueue([]);
    }
  }, [
    setFeatureConfig,
    setResolvedFeatures,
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
    setDailyRegisters,
    setSales,
    setPayments,
    setStockMovements,
    setStockAdjustments,
    setAuditLogs,
    setNotifications,
    setBusinessSettings,
    setCreditPolicy,
    setSyncOutbox,
    setOfflineQueue,
    seedDemoData,
  ]);

  // Probe built-in server auth & Neon DB configuration on mount
  useEffect(() => {
    let active = true;
    fetchAuthConfig(backendConfig.apiBaseUrl).then((cfg) => {
      if (!active || !cfg) return;
      setAuthConfig({
        authMode: cfg.authMode || 'password',
        databaseConfigured: cfg.databaseConfigured,
        multiShopEnabled: cfg.multiShopEnabled,
      });
    });
    return () => {
      active = false;
    };
  }, [backendConfig.apiBaseUrl, setAuthConfig]);

  const matchUserAccount = (u: User, cleanId: string) => {
    const email = u.email.toLowerCase();
    const username = u.username.toLowerCase();
    if (email === cleanId || username === cleanId) return true;
    const emailPrefix = email.split('@')[0];
    const usernamePrefix = username.split('.')[0];
    if (cleanId === emailPrefix || cleanId === usernamePrefix) return true;
    if (cleanId.includes('@')) {
      const idPrefix = cleanId.split('@')[0];
      if (idPrefix === emailPrefix) return true;
    }
    if ((cleanId === 'owner' || cleanId === 'admin') && u.role === 'owner') return true;
    if (cleanId === 'manager' && u.role === 'manager') return true;
    if (cleanId === 'sales' && u.role === 'sales_worker') return true;
    return false;
  };

  const loginDemoUser = useCallback(
    (role: 'owner' | 'manager' | 'sales') => {
      const target =
        role === 'owner'
          ? initialUsers.find((u) => u.role === 'owner') || initialUsers[0]
          : role === 'manager'
          ? initialUsers.find((u) => u.role === 'manager') || initialUsers[1]
          : initialUsers.find((u) => u.role === 'sales_worker') || initialUsers[2];

      if (!target) return { success: false, error: 'Demo user not available.' };

      setIsCloudSession(false);
      setIsPlatformAdmin(false);
      setSuperAdminViewingShop(null);
      setNeedsWorkspaceSetup(false);
      setRuntimeApiToken(null);
      setRuntimeShopId(null);
      setRuntimePlatformAdminKey(null);
      saveCachedCloudMeta(null);
      setActiveShop(null);
      setUserShops([]);
      setPendingInvitations([]);
      clearWorkspaceData({ keepUser: true });
      setCurrentUser(target);
      try {
        localStorage.setItem(`${STORAGE_KEY}_auth_status`, 'true');
      } catch {}

      const rawTs = localStorage.getItem(DEMO_SESSION_TIMESTAMP_KEY);
      const now = Date.now();
      const isExpired =
        !rawTs || (parseInt(rawTs, 10) > 0 && now - parseInt(rawTs, 10) >= DEMO_EXPIRATION_MS);
      const hasDealers = localStorage.getItem(`${STORAGE_KEY}_dealers`) !== null;

      if (isExpired || !hasDealers || localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true') {
        localStorage.removeItem(`${STORAGE_KEY}_demo_features_sig`);
        seedDemoData();
      } else {
        loadDemoWorkspaceData();
      }

      setIsHydratingWorkspace(false);
      setIsAuthenticated(true);
      setActiveRoute('/dashboard');

      showToast({
        type: 'success',
        title: `Welcome, ${target.name.split(' ')[0]}!`,
        description: `Signed in to Offline Demo Sandbox as ${target.role.replace('_', ' ').toUpperCase()}.`,
      });

      return { success: true, user: target };
    },
    [
      clearWorkspaceData,
      loadDemoWorkspaceData,
      seedDemoData,
      setActiveRoute,
      showToast,
      setIsCloudSession,
      setIsPlatformAdmin,
      setSuperAdminViewingShop,
      setNeedsWorkspaceSetup,
      setActiveShop,
      setUserShops,
      setPendingInvitations,
      setAllUsers,
      setCurrentUser,
      setIsHydratingWorkspace,
      setIsAuthenticated,
    ]
  );

  const login = (identifier: string, password?: string) => {
    const cleanId = identifier.trim().toLowerCase();
    const cleanPass = (password || '').trim();
    const demoUsersPool = allUsers.length > 0 ? allUsers : loadInitialUsers();

    let user = demoUsersPool.find((u) => matchUserAccount(u, cleanId));
    let isDemoAccount = false;

    if (!user) {
      user = initialUsers.find((u) => matchUserAccount(u, cleanId));
      if (user) isDemoAccount = true;
    } else {
      isDemoAccount = initialUsers.some(
        (iu) => iu.id === user?.id || iu.email.toLowerCase() === user?.email.toLowerCase()
      );
    }

    if (!user) {
      return { success: false, error: 'No account found with this email or username.' };
    }
    if (user.status === 'inactive') {
      return { success: false, error: 'This user account is inactive. Please contact store owner.' };
    }

    if (user.password && cleanPass) {
      const inputHash = sha256(cleanPass);
      const isPlainMatch = user.password === cleanPass;
      const isHashMatch = user.password === inputHash;
      const isDemoMatch =
        (user.role === 'owner' && (cleanPass === 'admin123' || cleanPass === 'admin')) ||
        (user.role === 'manager' && (cleanPass === 'manager123' || cleanPass === 'manager')) ||
        (user.role === 'sales_worker' && (cleanPass === 'sales123' || cleanPass === 'sales'));

      if (!isPlainMatch && !isHashMatch && !isDemoMatch) {
        return { success: false, error: 'Incorrect password. Please try again.' };
      }
      if (user.password === cleanPass && user.password !== inputHash) {
        setAllUsers((prev) =>
          prev.map((u) => (u.id === user.id ? { ...u, password: inputHash } : u))
        );
      }
    }

    setIsCloudSession(false);
    setIsPlatformAdmin(false);
    setSuperAdminViewingShop(null);
    setNeedsWorkspaceSetup(false);
    setRuntimeApiToken(null);
    setRuntimeShopId(null);
    setRuntimePlatformAdminKey(null);
    saveCachedCloudMeta(null);
    setActiveShop(null);
    setUserShops([]);
    setPendingInvitations([]);
    clearWorkspaceData({ keepUser: true });
    setCurrentUser(user);
    try {
      localStorage.setItem(`${STORAGE_KEY}_auth_status`, 'true');
    } catch {}

    if (isDemoAccount) {
      const rawTs = localStorage.getItem(DEMO_SESSION_TIMESTAMP_KEY);
      const now = Date.now();
      const isExpired =
        !rawTs || (parseInt(rawTs, 10) > 0 && now - parseInt(rawTs, 10) >= DEMO_EXPIRATION_MS);
      const hasDealers = localStorage.getItem(`${STORAGE_KEY}_dealers`) !== null;

      if (isExpired || !hasDealers || localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true') {
        setAllUsers(initialUsers);
        seedDemoData();
      } else {
        loadDemoWorkspaceData();
      }
    } else {
      loadDemoWorkspaceData();
    }

    setIsHydratingWorkspace(false);
    setIsAuthenticated(true);
    setActiveRoute('/dashboard');

    if (localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true') {
      seedDemoData();
    } else {
      const todayStr = formatLocalDate(new Date());
      setSales((prev) => {
        if (!prev.some((s) => !s.isReversed && s.createdAt && s.createdAt.startsWith(todayStr))) {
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
        if (!prev.some((p) => !p.isReversed && p.receivedAt && p.receivedAt.startsWith(todayStr))) {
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
    }

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      actionVerb: 'Logged In',
      entityType: 'Employee',
      entityId: user.id,
      summary: `${user.name} signed in successfully (${user.role.toUpperCase()})`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    showToast({
      type: 'success',
      title: `Welcome back, ${user.name.split(' ')[0]}!`,
      description: `Authenticated as ${user.role.toUpperCase().replace('_', ' ')}`,
    });

    return { success: true, user };
  };

  const applyFeatureEntitlements = useCallback(
    (
      nextConfig?: TenantFeatureConfig | null,
      nextResolved?: ResolvedFeatureMap | null,
      adminFlag?: boolean
    ) => {
      const normalized = normalizeTenantFeatureConfig(nextConfig);
      const resolved = nextResolved || resolveTenantFeatures(normalized);
      setFeatureConfig(normalized);
      setResolvedFeatures(resolved);
      if (typeof adminFlag === 'boolean') {
        setIsPlatformAdmin(adminFlag);
      }
      return resolved;
    },
    [setFeatureConfig, setResolvedFeatures, setIsPlatformAdmin]
  );

  const isFeatureEnabled = useCallback(
    (key: FeatureKey) => resolvedFeatures[key]?.state === 'enabled',
    [resolvedFeatures]
  );

  const getFeatureState = useCallback(
    (key: FeatureKey): FeatureAccessState => resolvedFeatures[key]?.state || 'enabled',
    [resolvedFeatures]
  );

  const openUpgradeModal = useCallback(
    (key: FeatureKey) => setUpgradeModalFeature(key),
    [setUpgradeModalFeature]
  );

  const closeUpgradeModal = useCallback(
    () => setUpgradeModalFeature(null),
    [setUpgradeModalFeature]
  );

  const updateDemoFeatureConfig = useCallback(
    (nextConfig: TenantFeatureConfig) => {
      if (isCloudSession) return;
      const normalized = normalizeTenantFeatureConfig(nextConfig);
      const resolved = resolveTenantFeatures(normalized);
      setFeatureConfig(normalized);
      setResolvedFeatures(resolved);
      try {
        localStorage.setItem(`${STORAGE_KEY}_demo_features`, JSON.stringify(normalized));
      } catch {
        // Ignore storage error
      }
    },
    [isCloudSession, setFeatureConfig, setResolvedFeatures]
  );

  const applyBootstrapSnapshot = useCallback(
    (snapshot: BootstrapSnapshotResponse, shopPrefix?: string) => {
      if (snapshot.featureConfig || snapshot.resolvedFeatures) {
        applyFeatureEntitlements(
          snapshot.featureConfig,
          snapshot.resolvedFeatures,
          snapshot.isPlatformAdmin
        );
      }
      const readPending = <T,>(key: string): T[] =>
        shopPrefix ? loadInitialArray<T>(key, [], shopPrefix) : [];

      setBusinessSettings(snapshot.businessSettings);
      setCreditPolicy(snapshot.creditPolicy);
      setDealers(snapshot.dealers || []);
      setCategories(snapshot.categories || []);
      setBrands(snapshot.brands || []);
      setShelves(snapshot.shelves || []);
      setProducts(snapshot.products || []);
      setInventoryLocations(snapshot.inventoryLocations || []);
      setMobileUnits(snapshot.mobileUnits || []);
      setSales((prev) => mergePendingWithServer(prev, snapshot.sales, readPending<Sale>('sales')));
      setPayments((prev) =>
        mergePendingWithServer(prev, snapshot.payments, readPending<Payment>('payments'))
      );
      setDealerLoans((prev) =>
        mergePendingWithServer(prev, snapshot.dealerLoans, readPending<DealerLoan>('dealer_loans'))
      );
      setSupplierPurchases((prev) =>
        mergePendingWithServer(
          prev,
          snapshot.supplierPurchases,
          readPending<SupplierPurchase>('supplier_purchases')
        )
      );
      setSupplierPayments((prev) =>
        mergePendingWithServer(
          prev,
          snapshot.supplierPayments,
          readPending<SupplierPayment>('supplier_payments')
        )
      );
      setExpenses((prev) =>
        mergePendingWithServer(prev, snapshot.expenses, readPending<Expense>('expenses'))
      );
      setOwnerCapitalEntries((prev) =>
        mergePendingWithServer(
          prev,
          snapshot.ownerCapitalEntries,
          readPending<OwnerCapitalEntry>('owner_capital_entries')
        )
      );
      setStockMovements(snapshot.stockMovements || []);
      setStockAdjustments(snapshot.stockAdjustments || []);
      setAuditLogs(snapshot.auditLogs || []);
      setNotifications(snapshot.notifications || []);
      if (snapshot.users && snapshot.users.length > 0) {
        setAllUsers(snapshot.users);
      }
      setShopInvitations(snapshot.invitations || []);
      setDailyRegisters(snapshot.dailyRegisters || []);
    },
    [
      applyFeatureEntitlements,
      setBusinessSettings,
      setCreditPolicy,
      setDealers,
      setCategories,
      setBrands,
      setShelves,
      setProducts,
      setInventoryLocations,
      setMobileUnits,
      setSales,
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
      setAllUsers,
      setShopInvitations,
      setDailyRegisters,
    ]
  );

  const hydrateShopWorkspace = useCallback(
    async (shop: ShopSummary) => {
      const shopPrefix = `${STORAGE_KEY}_shop_${shop.shopId}`;
      setIsHydratingWorkspace(true);
      // Clear any previous workspace/demo state synchronously before setting shop scope
      clearWorkspaceData({ keepUser: true });
      setRuntimeShopId(shop.shopId);
      setActiveShop(shop);
      try {
        const shopOutbox = localStorage.getItem(`munshi_sync_outbox_shop_${shop.shopId}`);
        setSyncOutbox(shopOutbox ? JSON.parse(shopOutbox) : []);
      } catch {
        setSyncOutbox([]);
      }
      try {
        const shopQueue = localStorage.getItem(`wholesale_offline_sales_queue_shop_${shop.shopId}`);
        setOfflineQueue(shopQueue ? JSON.parse(shopQueue) : []);
      } catch {
        setOfflineQueue([]);
      }
      try {
        const res = await fetchBootstrapApi(backendConfig.apiBaseUrl, shop.shopId, {
          historyDays: 90,
        });
        if (res.ok && res.data) {
          applyBootstrapSnapshot(res.data, shopPrefix);
          updateBackendConfig({
            mode: 'hybrid',
            lastSyncedAt: formatLocalTimestamp(new Date(), true),
            lastHealthStatus: 'healthy',
          });
          return true;
        }
        if (
          isRecoverableNetworkError(
            res,
            typeof navigator !== 'undefined' ? navigator.onLine : true
          )
        ) {
          // Offline / timeout fallback ONLY reads this shop's own isolated cache (never demo mock data)
          setAllUsers(loadInitialArray<User>('users', [], shopPrefix));
          setDealers(loadInitialArray<Dealer>('dealers', [], shopPrefix));
          setCategories(loadInitialArray<Category>('categories', [], shopPrefix));
          setBrands(loadInitialArray<Brand>('brands', [], shopPrefix));
          setShelves(loadInitialArray<Shelf>('shelves', [], shopPrefix));
          setProducts(loadInitialArray<Product>('products', [], shopPrefix));
          setInventoryLocations(
            loadInitialArray<InventoryLocation>('inventory', [], shopPrefix)
          );
          setMobileUnits(loadInitialArray<MobileUnit>('mobile_units', [], shopPrefix));
          setDealerLoans(loadInitialArray<DealerLoan>('dealer_loans', [], shopPrefix));
          setSupplierPurchases(
            loadInitialArray<SupplierPurchase>('supplier_purchases', [], shopPrefix)
          );
          setSupplierPayments(
            loadInitialArray<SupplierPayment>('supplier_payments', [], shopPrefix)
          );
          setExpenses(loadInitialArray<Expense>('expenses', [], shopPrefix));
          setOwnerCapitalEntries(
            loadInitialArray<OwnerCapitalEntry>('owner_capital_entries', [], shopPrefix)
          );
          setDailyRegisters(loadInitialArray<DailyRegister>('daily_registers', [], shopPrefix));
          setSales(loadInitialArray<Sale>('sales', [], shopPrefix));
          setPayments(loadInitialArray<Payment>('payments', [], shopPrefix));
          setStockMovements(loadInitialArray<StockMovement>('movements', [], shopPrefix));
          setStockAdjustments(loadInitialArray<StockAdjustment>('adjustments', [], shopPrefix));
          setAuditLogs(loadInitialArray<AuditLog>('audit', [], shopPrefix));
          setNotifications(loadInitialArray<AppNotification>('notifications', [], shopPrefix));
          setBusinessSettings(loadInitialObject('biz', NEUTRAL_BUSINESS_SETTINGS, shopPrefix));
          setCreditPolicy(loadInitialObject('credit', NEUTRAL_CREDIT_POLICY, shopPrefix));

          // Also merge ALL IndexedDB collections/settings if localStorage missed any quota-heavy keys
          const snap = await idbLoadWorkspaceSnapshot(shopPrefix, WORKSPACE_IDB_SNAPSHOT_KEYS);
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
            shopPrefix
          );
          updateBackendConfig({ mode: 'hybrid', lastHealthStatus: 'unreachable' });
          return true;
        }
        showToast({ type: 'warning', title: 'Workspace Sync Warning', description: res.error });
        return false;
      } finally {
        setIsHydratingWorkspace(false);
      }
    },
    [
      backendConfig.apiBaseUrl,
      clearWorkspaceData,
      applyBootstrapSnapshot,
      updateBackendConfig,
      showToast,
      setIsHydratingWorkspace,
      setActiveShop,
      setSyncOutbox,
      setOfflineQueue,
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
      setDailyRegisters,
      setSales,
      setPayments,
      setStockMovements,
      setStockAdjustments,
      setAuditLogs,
      setNotifications,
      setBusinessSettings,
      setCreditPolicy,
    ]
  );

  // Restore active Cloud / Super Admin session automatically on page refresh
  useEffect(() => {
    if (!initialBootToken) {
      setIsRestoringSession(false);
      setIsHydratingWorkspace(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetchAuthMeApi(backendConfig.apiBaseUrl);
        if (cancelled) return;

        if (res.status === 401) {
          setRuntimeApiToken(null);
          setRuntimeShopId(null);
          setRuntimePlatformAdminKey(null);
          saveCachedCloudMeta(null);
          clearWorkspaceData();
          setIsCloudSession(false);
          setIsPlatformAdmin(false);
          setSuperAdminViewingShop(null);
          setActiveShop(null);
          setUserShops([]);
          setPendingInvitations([]);
          setIsAuthenticated(false);
          setActiveRoute('/login');
          setIsHydratingWorkspace(false);
          showToast({
            type: 'warning',
            title: 'Session Expired',
            description: 'Please sign in again to continue.',
          });
          return;
        }

        if (res.ok && res.data) {
          const { user, activeShop: resolvedShop, shops: memberShops, pendingInvitations: invites } = res.data;
          const isAdmin = Boolean(res.data.isPlatformAdmin);
          const nextResolved = applyFeatureEntitlements(
            res.data.featureConfig,
            res.data.resolvedFeatures,
            isAdmin
          );

          setIsCloudSession(true);
          setCurrentUser(user);
          setUserShops(memberShops);
          setPendingInvitations(invites);
          setIsPlatformAdmin(isAdmin);

          if (isAdmin && initialCachedMeta?.superAdminViewingShop) {
            const viewShop = initialCachedMeta.superAdminViewingShop;
            const summary: ShopSummary = {
              membershipId: `superadmin-view-${viewShop.shopId}`,
              shopId: viewShop.shopId,
              shopName: viewShop.shopName,
              slug: viewShop.shopId,
              role: 'owner',
              permissionOverrides: {
                canReceivePayments: true,
                canAdjustInventory: true,
                canViewProfit: true,
                canOverrideCreditLimit: true,
                canDeleteOrReverse: true,
              },
              currency: 'PKR',
            };
            setSuperAdminViewingShop(viewShop);
            setNeedsWorkspaceSetup(false);
            saveCachedCloudMeta({
              user,
              activeShop: summary,
              shops: memberShops,
              pendingInvitations: invites,
              isPlatformAdmin: true,
              featureConfig: res.data.featureConfig,
              resolvedFeatures: nextResolved,
              superAdminViewingShop: viewShop,
            });
            await hydrateShopWorkspace(summary);
            setIsAuthenticated(true);
          } else if (isAdmin) {
            setSuperAdminViewingShop(null);
            setActiveShop(null);
            setRuntimeShopId(null);
            setNeedsWorkspaceSetup(false);
            setIsHydratingWorkspace(false);
            saveCachedCloudMeta({
              user,
              activeShop: null,
              shops: memberShops,
              pendingInvitations: invites,
              isPlatformAdmin: true,
              featureConfig: res.data.featureConfig,
              resolvedFeatures: nextResolved,
              superAdminViewingShop: null,
            });
            setIsAuthenticated(true);
            if (!activeRoute.startsWith('/admin')) setActiveRoute('/admin');
          } else if (resolvedShop) {
            setSuperAdminViewingShop(null);
            setNeedsWorkspaceSetup(false);
            saveCachedCloudMeta({
              user,
              activeShop: resolvedShop,
              shops: memberShops,
              pendingInvitations: invites,
              isPlatformAdmin: false,
              featureConfig: res.data.featureConfig,
              resolvedFeatures: nextResolved,
              superAdminViewingShop: null,
            });
            await hydrateShopWorkspace(resolvedShop);
            setIsAuthenticated(true);
            if (activeRoute === '/login' || activeRoute.startsWith('/admin')) {
              setActiveRoute(getFirstAccessibleRoute(nextResolved));
            }
          } else {
            setActiveShop(null);
            setRuntimeShopId(null);
            setIsHydratingWorkspace(false);
            saveCachedCloudMeta({
              user,
              activeShop: null,
              shops: memberShops,
              pendingInvitations: invites,
              isPlatformAdmin: false,
              featureConfig: res.data.featureConfig,
              resolvedFeatures: nextResolved,
              superAdminViewingShop: null,
            });
            setNeedsWorkspaceSetup(true);
            setIsAuthenticated(false);
          }
        } else {
          setIsHydratingWorkspace(false);
        }
      } catch {
        if (!cancelled) setIsHydratingWorkspace(false);
      } finally {
        if (!cancelled) setIsRestoringSession(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBootToken]);

  const refreshWorkspaceFromServer = useCallback(async () => {
    if (!isCloudSession || !activeShop) return false;
    return hydrateShopWorkspace(activeShop);
  }, [isCloudSession, activeShop, hydrateShopWorkspace]);

  const refreshShopFeatures = useCallback(async () => {
    if (!isCloudSession || !activeShop) return false;
    const res = await fetchShopFeaturesApi(backendConfig.apiBaseUrl, activeShop.shopId);
    if (res.ok && res.data) {
      applyFeatureEntitlements(res.data.config, res.data.resolved, res.data.isPlatformAdmin);
      return true;
    }
    return false;
  }, [isCloudSession, activeShop, backendConfig.apiBaseUrl, applyFeatureEntitlements]);

  const applyCloudAuthSession = useCallback(
    async (data: AuthSessionResponse, welcomeLabel: string) => {
      const { token, user, activeShop: resolvedShop, shops: memberShops, pendingInvitations: invites } = data;
      clearWorkspaceData({ keepUser: true });
      setRuntimeApiToken(token);
      setIsCloudSession(true);
      setCurrentUser(user);
      setUserShops(memberShops);
      setPendingInvitations(invites);
      const isAdmin = Boolean(data.isPlatformAdmin);
      const nextResolved = applyFeatureEntitlements(
        data.featureConfig,
        data.resolvedFeatures,
        isAdmin
      );
      updateBackendConfig({ mode: 'hybrid' });

      if (isAdmin) {
        setSuperAdminViewingShop(null);
        setActiveShop(null);
        setRuntimeShopId(null);
        setNeedsWorkspaceSetup(false);
        setIsHydratingWorkspace(false);
        saveCachedCloudMeta({
          user,
          activeShop: null,
          shops: memberShops,
          pendingInvitations: invites,
          isPlatformAdmin: true,
          featureConfig: data.featureConfig,
          resolvedFeatures: nextResolved,
          superAdminViewingShop: null,
        });
        setIsAuthenticated(true);
        setActiveRoute('/admin');
        showToast({
          type: 'success',
          title: `${welcomeLabel}, ${user.name.split(' ')[0]}!`,
          description: 'Signed in to Afridi Communication Owner Dashboard.',
        });
        return;
      }

      if (resolvedShop) {
        // Set hydrating BEFORE setting isAuthenticated so UI displays clean loader instead of empty/mock data
        setIsHydratingWorkspace(true);
        setSuperAdminViewingShop(null);
        setNeedsWorkspaceSetup(false);
        setActiveShop(resolvedShop);
        saveCachedCloudMeta({
          user,
          activeShop: resolvedShop,
          shops: memberShops,
          pendingInvitations: invites,
          isPlatformAdmin: false,
          featureConfig: data.featureConfig,
          resolvedFeatures: nextResolved,
          superAdminViewingShop: null,
        });
        setIsAuthenticated(true);
        setActiveRoute(getFirstAccessibleRoute(nextResolved));
        showToast({
          type: 'success',
          title: `${welcomeLabel}, ${user.name.split(' ')[0]}!`,
          description: `Connected to ${resolvedShop.shopName} (${resolvedShop.role.replace('_', ' ')})`,
        });
        await hydrateShopWorkspace(resolvedShop);
      } else {
        setIsHydratingWorkspace(false);
        setActiveShop(null);
        setRuntimeShopId(null);
        saveCachedCloudMeta({
          user,
          activeShop: null,
          shops: memberShops,
          pendingInvitations: invites,
          isPlatformAdmin: false,
          featureConfig: data.featureConfig,
          resolvedFeatures: nextResolved,
          superAdminViewingShop: null,
        });
        setNeedsWorkspaceSetup(true);
        setIsAuthenticated(false);
      }
    },
    [
      clearWorkspaceData,
      hydrateShopWorkspace,
      updateBackendConfig,
      applyFeatureEntitlements,
      setActiveRoute,
      showToast,
      setIsHydratingWorkspace,
      setIsCloudSession,
      setCurrentUser,
      setUserShops,
      setPendingInvitations,
      setSuperAdminViewingShop,
      setActiveShop,
      setNeedsWorkspaceSetup,
      setIsAuthenticated,
    ]
  );

  const applySuperAdminSession = useCallback(
    (token: string, user: User, toastTitle: string, toastDescription: string) => {
      clearWorkspaceData({ keepUser: true });
      setIsHydratingWorkspace(false);
      setRuntimeApiToken(token);
      setRuntimeShopId(null);
      setIsCloudSession(true);
      setIsPlatformAdmin(true);
      setCurrentUser(user);
      setActiveShop(null);
      setSuperAdminViewingShop(null);
      setNeedsWorkspaceSetup(false);
      saveCachedCloudMeta({
        user,
        activeShop: null,
        shops: [],
        pendingInvitations: [],
        isPlatformAdmin: true,
        superAdminViewingShop: null,
      });
      updateBackendConfig({ mode: 'hybrid' });
      setIsAuthenticated(true);
      setActiveRoute('/admin');
      showToast({ type: 'success', title: toastTitle, description: toastDescription });
    },
    [
      clearWorkspaceData,
      updateBackendConfig,
      setActiveRoute,
      showToast,
      setIsHydratingWorkspace,
      setIsCloudSession,
      setIsPlatformAdmin,
      setCurrentUser,
      setActiveShop,
      setSuperAdminViewingShop,
      setNeedsWorkspaceSetup,
      setIsAuthenticated,
    ]
  );

  const signInCloud = useCallback(
    async (identifier: string, password: string) => {
      const res = await loginWithPasswordApi(identifier, password, backendConfig.apiBaseUrl);
      if (!res.ok || !res.data) {
        return { success: false, error: res.error || 'Invalid email/username or password.' };
      }
      await applyCloudAuthSession(res.data, 'Welcome back');
      return { success: true };
    },
    [backendConfig.apiBaseUrl, applyCloudAuthSession]
  );

  const signInSuperAdmin = useCallback(
    async (identifier: string, password: string) => {
      const res = await loginSuperAdminApi(identifier, password, backendConfig.apiBaseUrl);
      if (!res.ok || !res.data) {
        return { success: false, error: res.error || 'Invalid Owner credentials.' };
      }
      applySuperAdminSession(
        res.data.token,
        res.data.user,
        `Welcome, ${res.data.user.name.split(' ')[0]}`,
        'Afridi Communication Owner Dashboard unlocked.'
      );
      return { success: true };
    },
    [backendConfig.apiBaseUrl, applySuperAdminSession]
  );

  const claimSuperAdmin = useCallback(
    async (payload: { name: string; email: string; password: string; phone?: string }) => {
      const res = await claimSuperAdminApi(payload, backendConfig.apiBaseUrl);
      if (!res.ok || !res.data) {
        return { success: false, error: res.error || 'Unable to complete Owner setup.' };
      }
      applySuperAdminSession(
        res.data.token,
        res.data.user,
        'Owner Account Created',
        'Setup is now locked. You have full Owner access across all branches.'
      );
      return { success: true };
    },
    [backendConfig.apiBaseUrl, applySuperAdminSession]
  );

  const replaceSuperAdmin = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      recoveryKey: string;
    }) => {
      const res = await replaceSuperAdminApi(payload, backendConfig.apiBaseUrl);
      if (!res.ok || !res.data) {
        return { success: false, error: res.error || 'Unable to replace Owner account.' };
      }
      applySuperAdminSession(
        res.data.token,
        res.data.user,
        'Owner Account Updated',
        'Previous Owner access was replaced and your new account is signed in.'
      );
      return { success: true };
    },
    [backendConfig.apiBaseUrl, applySuperAdminSession]
  );

  const openShopPosAsSuperAdmin = useCallback(
    async (shop: { shopId: string; shopName: string; slug: string; currency: string }) => {
      if (!isPlatformAdmin) {
        return { success: false, error: 'Owner privileges required.' };
      }
      const targetSummary: ShopSummary = {
        membershipId: `superadmin-view-${shop.shopId}`,
        shopId: shop.shopId,
        shopName: shop.shopName,
        slug: shop.slug,
        role: 'owner',
        permissionOverrides: {
          canReceivePayments: true,
          canAdjustInventory: true,
          canViewProfit: true,
          canOverrideCreditLimit: true,
          canDeleteOrReverse: true,
        },
        currency: shop.currency || 'PKR',
      };
      setIsHydratingWorkspace(true);
      clearWorkspaceData({ keepUser: true });
      setSuperAdminViewingShop({ shopId: shop.shopId, shopName: shop.shopName });
      setNeedsWorkspaceSetup(false);
      setActiveShop(targetSummary);
      saveCachedCloudMeta({
        ...(loadCachedCloudMeta() || {}),
        user: currentUser,
        activeShop: targetSummary,
        isPlatformAdmin: true,
        superAdminViewingShop: { shopId: shop.shopId, shopName: shop.shopName },
      });
      const ok = await hydrateShopWorkspace(targetSummary);
      if (!ok) {
        setSuperAdminViewingShop(null);
        setActiveShop(null);
        setRuntimeShopId(null);
        return { success: false, error: 'Unable to load shop workspace.' };
      }
      setActiveRoute('/dashboard');
      showToast({
        type: 'info',
        title: `Viewing ${shop.shopName}`,
        description: 'Use the top Owner View bar anytime to return to the Owner Dashboard.',
      });
      return { success: true };
    },
    [
      isPlatformAdmin,
      currentUser,
      clearWorkspaceData,
      hydrateShopWorkspace,
      setActiveRoute,
      showToast,
      setIsHydratingWorkspace,
      setSuperAdminViewingShop,
      setNeedsWorkspaceSetup,
      setActiveShop,
    ]
  );

  const returnToSuperAdminPortal = useCallback(() => {
    clearWorkspaceData({ keepUser: true });
    setIsHydratingWorkspace(false);
    setSuperAdminViewingShop(null);
    setActiveShop(null);
    setRuntimeShopId(null);
    saveCachedCloudMeta({
      ...(loadCachedCloudMeta() || {}),
      activeShop: null,
      isPlatformAdmin: true,
      superAdminViewingShop: null,
    });
    setActiveRoute('/admin');
  }, [clearWorkspaceData, setIsHydratingWorkspace, setActiveRoute, setSuperAdminViewingShop, setActiveShop]);

  const registerCloudAccount = useCallback(
    async (reqParams: {
      name: string;
      email: string;
      username?: string;
      phone?: string;
      password: string;
      shopName?: string;
      shopCity?: string;
    }) => {
      const res = await registerWithPasswordApi(reqParams, backendConfig.apiBaseUrl);
      if (!res.ok || !res.data) {
        return { success: false, error: res.error || 'Unable to create account.' };
      }
      await applyCloudAuthSession(res.data, 'Welcome');
      return { success: true };
    },
    [backendConfig.apiBaseUrl, applyCloudAuthSession]
  );

  const changeCloudPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!isCloudSession) {
        return { success: false, error: 'Sign in with a cloud account to change your server password.' };
      }
      const res = await changePasswordApi(currentPassword, newPassword, backendConfig.apiBaseUrl);
      if (!res.ok) {
        return { success: false, error: res.error || 'Unable to update password.' };
      }
      showToast({
        type: 'success',
        title: 'Password Updated',
        description: 'Your account password has been changed securely.',
      });
      return { success: true };
    },
    [isCloudSession, backendConfig.apiBaseUrl, showToast]
  );

  const createShopWorkspace = useCallback(
    async (reqParams: { name: string; city?: string; phone?: string; address?: string }) => {
      const res = await createShopApi(reqParams, backendConfig.apiBaseUrl);
      if (!res.ok) return { success: false, error: res.error };

      const { token, activeShop: createdShop, shops: memberShops, pendingInvitations: invites } = res.data;
      setRuntimeApiToken(token);
      setUserShops(memberShops);
      setPendingInvitations(invites);

      if (createdShop) {
        const nextUser = {
          ...currentUser,
          role: createdShop.role,
          permissionOverrides: createdShop.permissionOverrides || currentUser.permissionOverrides,
        };
        setIsHydratingWorkspace(true);
        clearQueryCache();
        clearWorkspaceData({ keepUser: true });
        setCurrentUser(nextUser);
        setNeedsWorkspaceSetup(false);
        setActiveShop(createdShop);
        saveCachedCloudMeta({
          user: nextUser,
          activeShop: createdShop,
          shops: memberShops,
          pendingInvitations: invites,
          isPlatformAdmin: Boolean(res.data.isPlatformAdmin),
          featureConfig: res.data.featureConfig,
          resolvedFeatures: res.data.resolvedFeatures,
          superAdminViewingShop: null,
        });
        setIsAuthenticated(true);
        setActiveRoute('/dashboard');
        await hydrateShopWorkspace(createdShop);
        showToast({
          type: 'success',
          title: 'Shop Workspace Created',
          description: `${createdShop.shopName} is ready on Neon PostgreSQL.`,
        });
      }
      return { success: true };
    },
    [
      backendConfig.apiBaseUrl,
      currentUser,
      clearWorkspaceData,
      hydrateShopWorkspace,
      setIsHydratingWorkspace,
      setUserShops,
      setPendingInvitations,
      setCurrentUser,
      setNeedsWorkspaceSetup,
      setActiveShop,
      setIsAuthenticated,
      setActiveRoute,
      showToast,
    ]
  );

  const switchShopWorkspace = useCallback(
    async (shopId: string) => {
      const res = await switchShopApi(shopId, backendConfig.apiBaseUrl);
      if (!res.ok) {
        showToast({ type: 'error', title: 'Unable to Switch Shop', description: res.error });
        return { success: false, error: res.error };
      }
      const { token, activeShop: nextShop, shops: memberShops, pendingInvitations: invites } = res.data;
      setRuntimeApiToken(token);
      setUserShops(memberShops);
      setPendingInvitations(invites);
      const nextResolved = applyFeatureEntitlements(
        res.data.featureConfig,
        res.data.resolvedFeatures,
        res.data.isPlatformAdmin
      );
      if (nextShop) {
        const nextUser = {
          ...currentUser,
          role: nextShop.role,
          permissionOverrides: nextShop.permissionOverrides || {},
        };
        setIsHydratingWorkspace(true);
        clearQueryCache();
        clearWorkspaceData({ keepUser: true });
        setCurrentUser(nextUser);
        setNeedsWorkspaceSetup(false);
        setActiveShop(nextShop);
        saveCachedCloudMeta({
          user: nextUser,
          activeShop: nextShop,
          shops: memberShops,
          pendingInvitations: invites,
          isPlatformAdmin: Boolean(res.data.isPlatformAdmin),
          featureConfig: res.data.featureConfig,
          resolvedFeatures: nextResolved,
          superAdminViewingShop: null,
        });
        setActiveRoute(getFirstAccessibleRoute(nextResolved));
        await hydrateShopWorkspace(nextShop);
        showToast({
          type: 'info',
          title: `Switched to ${nextShop.shopName}`,
          description: `Active role: ${nextShop.role.replace('_', ' ')}`,
        });
      }
      return { success: true };
    },
    [
      backendConfig.apiBaseUrl,
      currentUser,
      clearWorkspaceData,
      hydrateShopWorkspace,
      applyFeatureEntitlements,
      setIsHydratingWorkspace,
      setUserShops,
      setPendingInvitations,
      setCurrentUser,
      setNeedsWorkspaceSetup,
      setActiveShop,
      setActiveRoute,
      showToast,
    ]
  );

  const acceptShopInvitation = useCallback(
    async (shopId: string) => {
      const res = await acceptShopInviteApi(shopId, backendConfig.apiBaseUrl);
      if (!res.ok) return { success: false, error: res.error };

      const { token, activeShop: joinedShop, shops: memberShops, pendingInvitations: invites } = res.data;
      setRuntimeApiToken(token);
      setUserShops(memberShops);
      setPendingInvitations(invites);
      if (joinedShop) {
        const nextUser = {
          ...currentUser,
          role: joinedShop.role,
          permissionOverrides: joinedShop.permissionOverrides || {},
        };
        setIsHydratingWorkspace(true);
        clearQueryCache();
        clearWorkspaceData({ keepUser: true });
        setCurrentUser(nextUser);
        setNeedsWorkspaceSetup(false);
        setActiveShop(joinedShop);
        saveCachedCloudMeta({
          user: nextUser,
          activeShop: joinedShop,
          shops: memberShops,
          pendingInvitations: invites,
          isPlatformAdmin: Boolean(res.data.isPlatformAdmin),
          featureConfig: res.data.featureConfig,
          resolvedFeatures: res.data.resolvedFeatures,
          superAdminViewingShop: null,
        });
        setIsAuthenticated(true);
        setActiveRoute('/dashboard');
        await hydrateShopWorkspace(joinedShop);
        showToast({
          type: 'success',
          title: `Joined ${joinedShop.shopName}`,
          description: `You now have ${joinedShop.role.replace('_', ' ')} access.`,
        });
      }
      return { success: true };
    },
    [
      backendConfig.apiBaseUrl,
      currentUser,
      clearWorkspaceData,
      hydrateShopWorkspace,
      setIsHydratingWorkspace,
      setUserShops,
      setPendingInvitations,
      setCurrentUser,
      setNeedsWorkspaceSetup,
      setActiveShop,
      setIsAuthenticated,
      setActiveRoute,
      showToast,
    ]
  );

  const inviteEmployee = useCallback(
    async (reqParams: {
      email: string;
      name?: string;
      username?: string;
      phone?: string;
      password?: string;
      role: UserRole;
      permissionOverrides?: UserPermissionOverrides;
    }) => {
      if (!isCloudSession) {
        return { success: false, error: 'Sign in to your cloud workspace to add or invite staff members.' };
      }
      const res = await inviteEmployeeApi(reqParams, backendConfig.apiBaseUrl);
      if (!res.ok || !res.data) {
        showToast({ type: 'error', title: 'Staff Onboarding Failed', description: res.error });
        return { success: false, error: res.error };
      }
      if (res.data.mode === 'linked_directly' && res.data.employee) {
        const linked = res.data.employee;
        setAllUsers((prev) => [linked, ...prev.filter((u) => u.email.toLowerCase() !== linked.email.toLowerCase())]);
        showToast({
          type: 'success',
          title: 'Staff Member Ready',
          description: `${linked.name} (${linked.email}) can now sign in with ${linked.role.replace('_', ' ')} access.`,
        });
      } else if (res.data.invitation) {
        const inv = res.data.invitation;
        setShopInvitations((prev) => [inv, ...prev.filter((i) => i.email.toLowerCase() !== inv.email.toLowerCase())]);
        showToast({
          type: 'success',
          title: 'Staff Invitation Created',
          description: `${inv.email} can create an account with this email to join as ${inv.role.replace('_', ' ')}.`,
        });
      }
      return { success: true, mode: res.data.mode };
    },
    [isCloudSession, backendConfig.apiBaseUrl, showToast, setAllUsers, setShopInvitations]
  );

  const revokeShopInvitation = useCallback(
    async (invitationId: string) => {
      const res = await revokeInvitationApi(invitationId, backendConfig.apiBaseUrl);
      if (!res.ok) {
        showToast({ type: 'error', title: 'Revoke Failed', description: res.error });
        return { success: false, error: res.error };
      }
      setShopInvitations((prev) => prev.filter((i) => i.id !== invitationId));
      showToast({ type: 'info', title: 'Invitation Revoked' });
      return { success: true };
    },
    [backendConfig.apiBaseUrl, showToast, setShopInvitations]
  );

  const logout = () => {
    setRuntimeApiToken(null);
    setRuntimeShopId(null);
    setRuntimePlatformAdminKey(null);
    saveCachedCloudMeta(null);
    try {
      localStorage.removeItem(ACTIVE_ROUTE_KEY);
      localStorage.setItem(`${STORAGE_KEY}_auth_status`, 'false');
      sessionStorage.removeItem('munshi_pos_preselect_imei');
      // Demo sandbox data intentionally persists in localStorage/IndexedDB for the full 24h window
      // (auto-reset is handled by DEMO_EXPIRATION_MS on boot, login, and live session check).
    } catch {}
    setIsRestoringSession(false);
    setIsHydratingWorkspace(false);
    setIsCloudSession(false);
    setIsPlatformAdmin(false);
    setSuperAdminViewingShop(null);
    setUpgradeModalFeature(null);
    setNeedsWorkspaceSetup(false);
    setActiveShop(null);
    setUserShops([]);
    setPendingInvitations([]);
    setIsAuthenticated(false);
    setActiveRoute(activeRoute.startsWith('/admin') ? '/admin' : '/login');

    const defaultFeatures = createDefaultTenantFeatureConfig();
    setFeatureConfig(defaultFeatures);
    setResolvedFeatures(resolveTenantFeatures(defaultFeatures));

    // Strictly clear ALL workspace data (mock OR previous tenant) on sign out so next login never flashes stale records
    clearQueryCache();
    clearWorkspaceData();

    showToast({
      type: 'info',
      title: 'Signed Out',
      description: 'You have been safely signed out.',
    });
  };

  const registerUser = (userData: {
    name: string;
    username: string;
    email: string;
    phone: string;
    role: UserRole;
    password?: string;
  }) => {
    const emailNorm = userData.email.trim().toLowerCase();
    const userNorm = userData.username.trim().toLowerCase();

    if (allUsers.some((u) => u.email.toLowerCase() === emailNorm)) {
      return { success: false, error: 'An account with this email address already exists.' };
    }
    if (allUsers.some((u) => u.username.toLowerCase() === userNorm)) {
      return { success: false, error: 'This username is already taken. Please choose another.' };
    }

    const nameParts = userData.name.trim().split(' ');
    const initials =
      nameParts.length > 1
        ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
        : userData.name.substring(0, 2).toUpperCase();

    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: userData.name.trim(),
      username: userNorm,
      email: emailNorm,
      phone: userData.phone.trim(),
      role: userData.role,
      status: 'active',
      joinedDate: new Date().toISOString().substring(0, 10),
      avatarInitials: initials,
      password: sha256(userData.password || 'admin123'),
      permissionOverrides: {
        canReceivePayments: userData.role !== 'sales_worker',
        canAdjustInventory: userData.role !== 'sales_worker',
        canViewProfit: userData.role === 'owner',
        canOverrideCreditLimit: userData.role === 'owner',
        canDeleteOrReverse: userData.role === 'owner',
      },
    };

    setAllUsers((prev) => [...prev, newUser]);
    setCurrentUser(newUser);
    setIsAuthenticated(true);
    setActiveRoute('/dashboard');

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: newUser.id,
      actorName: newUser.name,
      actorRole: newUser.role,
      actionVerb: 'Created',
      entityType: 'Employee',
      entityId: newUser.id,
      summary: `Self-registered new account: ${newUser.name} (${newUser.role})`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    showToast({
      type: 'success',
      title: 'Account Created Successfully!',
      description: `Welcome ${newUser.name} to Afridi Communication.`,
    });

    return { success: true, user: newUser };
  };

  const sendPasswordResetOtp = (email: string) => {
    const emailNorm = email.trim().toLowerCase();
    const user = allUsers.find((u) => u.email.toLowerCase() === emailNorm);

    if (!user) {
      return {
        success: false,
        error: 'No wholesale account found with this email address. Please check your spelling.',
      };
    }

    const generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = Date.now() + 10 * 60 * 1000;

    setActiveOtps((prev) => ({
      ...prev,
      [emailNorm]: { code: generatedOtp, expiresAt, attempts: 0 },
    }));

    const newNotif: AppNotification = {
      id: `notif-otp-${Date.now()}`,
      title: 'Password Reset Verification Code',
      message: `Your one-time verification OTP for ${user.email} is: ${generatedOtp} (valid for 10 minutes).`,
      timestamp: 'Just now',
      type: 'system',
      severity: 'info',
      read: false,
      linkUrl: '/login',
    };
    setNotifications((prev) => [newNotif, ...prev]);

    showToast({
      type: 'info',
      title: `Verification OTP Dispatched: ${generatedOtp}`,
      description: `Simulated Email dispatched to ${user.email}. OTP: ${generatedOtp}`,
    });

    return {
      success: true,
      otp: generatedOtp,
      message: `Verification code sent to ${user.email}. Code is ${generatedOtp}.`,
    };
  };

  const verifyPasswordResetOtp = (email: string, otp: string) => {
    const emailNorm = email.trim().toLowerCase();
    const active = activeOtps[emailNorm];

    if (!active) {
      return { success: false, error: 'No active OTP request found for this email. Please request a new code.' };
    }
    if (Date.now() > active.expiresAt) {
      return { success: false, error: 'This verification code has expired. Please request a new code.' };
    }
    if (active.code !== otp.trim()) {
      return { success: false, error: 'Invalid 6-digit verification code. Please check and try again.' };
    }
    return { success: true };
  };

  const resetPasswordWithOtp = (email: string, otp: string, newPassword: string) => {
    const verification = verifyPasswordResetOtp(email, otp);
    if (!verification.success) return verification;

    const emailNorm = email.trim().toLowerCase();
    const hashedNewPassword = sha256(newPassword);

    setAllUsers((prev) =>
      prev.map((u) => (u.email.toLowerCase() === emailNorm ? { ...u, password: hashedNewPassword } : u))
    );

    if (currentUser.email.toLowerCase() === emailNorm) {
      setCurrentUser((prev) => ({ ...prev, password: hashedNewPassword }));
    }

    setActiveOtps((prev) => {
      const next = { ...prev };
      delete next[emailNorm];
      return next;
    });

    const targetUser = allUsers.find((u) => u.email.toLowerCase() === emailNorm);
    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: targetUser?.id || 'sys',
      actorName: targetUser?.name || emailNorm,
      actorRole: targetUser?.role || 'owner',
      actionVerb: 'Updated',
      entityType: 'Employee',
      entityId: targetUser?.id || emailNorm,
      summary: `Password reset successfully completed for ${emailNorm} via verified OTP`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    showToast({
      type: 'success',
      title: 'Password Updated Successfully!',
      description: 'You can now sign in with your new password.',
    });

    return { success: true };
  };

  const switchRole = (role: UserRole) => {
    const target = allUsers.find((u) => u.role === role) || allUsers[0];
    setCurrentUser(target);
    showToast({
      type: 'info',
      title: `Switched Role to ${role.toUpperCase()}`,
      description: `Viewing workspace as ${target.name}`,
    });
  };

  return {
    loginDemoUser,
    login,
    applyFeatureEntitlements,
    isFeatureEnabled,
    getFeatureState,
    openUpgradeModal,
    closeUpgradeModal,
    updateDemoFeatureConfig,
    applyBootstrapSnapshot,
    hydrateShopWorkspace,
    refreshWorkspaceFromServer,
    refreshShopFeatures,
    applyCloudAuthSession,
    signInCloud,
    signInSuperAdmin,
    claimSuperAdmin,
    replaceSuperAdmin,
    openShopPosAsSuperAdmin,
    returnToSuperAdminPortal,
    registerCloudAccount,
    changeCloudPassword,
    createShopWorkspace,
    switchShopWorkspace,
    acceptShopInvitation,
    inviteEmployee,
    revokeShopInvitation,
    logout,
    registerUser,
    sendPasswordResetOtp,
    verifyPasswordResetOtp,
    resetPasswordWithOtp,
    switchRole,
  };
}
