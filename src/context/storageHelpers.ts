import type React from 'react';
import type {
  AppNotification,
  AuditLog,
  Brand,
  User,
  ShopSummary,
  ShopInvitation,
  ResolvedFeatureMap,
  TenantFeatureConfig,
  BusinessSettings,
  Category,
  CreditPolicySettings,
  DailyRegister,
  Dealer,
  DealerLoan,
  Expense,
  InventoryLocation,
  MobileUnit,
  OwnerCapitalEntry,
  Payment,
  Product,
  Sale,
  Shelf,
  StockAdjustment,
  StockMovement,
  SupplierPayment,
  SupplierPurchase,
} from '../types';
import { initialUsers } from '../data/mockData';
import { idbClearWorkspaceSnapshot } from '../lib/indexedDb';

export const STORAGE_KEY = 'wholesale_app_state_v3';
export const CLOUD_SESSION_META_KEY = 'munshi_cloud_session_meta_v1';
export const ACTIVE_ROUTE_KEY = 'munshi_active_route_v1';

export const NEUTRAL_USER: User = {
  id: '',
  name: '',
  username: '',
  email: '',
  phone: '',
  role: 'owner',
  status: 'active',
  joinedDate: '',
  avatarInitials: '',
};

export const NEUTRAL_BUSINESS_SETTINGS: BusinessSettings = {
  businessName: '',
  address: '',
  phone: '',
  email: '',
  currency: 'PKR',
  invoiceFooterText: '',
  termsConditions: '',
};

export const NEUTRAL_CREDIT_POLICY: CreditPolicySettings = {
  defaultCreditLimit: 0,
  creditExceededBehavior: 'manager_approval',
  allowNegativeInventory: false,
  largeOutstandingThreshold: 0,
};

export interface WorkspaceStorageKeys {
  storagePrefix: string | null;
  offlineQueueKey: string | null;
  outboxKey: string | null;
  posDraftKey: string | null;
  posParkedKey: string | null;
  posTargetDealerKey: string | null;
}

export function getPosStorageKeys(
  isCloudSession: boolean,
  shopId?: string | null
): {
  posDraftKey: string;
  posParkedKey: string;
  posTargetDealerKey: string;
} {
  if (isCloudSession && shopId) {
    return {
      posDraftKey: `wholesale_pos_sale_draft_shop_${shopId}`,
      posParkedKey: `munshi_pos_parked_bills_shop_${shopId}`,
      posTargetDealerKey: `wholesale_pos_target_dealer_shop_${shopId}`,
    };
  }
  return {
    posDraftKey: 'wholesale_pos_sale_draft_demo_v1',
    posParkedKey: 'munshi_pos_parked_bills_demo_v1',
    posTargetDealerKey: 'wholesale_pos_target_dealer_demo_v1',
  };
}

export function getWorkspaceStorageKeys(
  isCloudSession: boolean,
  isAuthenticated: boolean,
  shopId?: string | null
): WorkspaceStorageKeys {
  if (!isAuthenticated) {
    return {
      storagePrefix: null,
      offlineQueueKey: null,
      outboxKey: null,
      posDraftKey: null,
      posParkedKey: null,
      posTargetDealerKey: null,
    };
  }
  if (isCloudSession) {
    if (!shopId) {
      return {
        storagePrefix: null,
        offlineQueueKey: null,
        outboxKey: null,
        posDraftKey: null,
        posParkedKey: null,
        posTargetDealerKey: null,
      };
    }
    const pos = getPosStorageKeys(true, shopId);
    return {
      storagePrefix: `${STORAGE_KEY}_shop_${shopId}`,
      offlineQueueKey: `wholesale_offline_sales_queue_shop_${shopId}`,
      outboxKey: `munshi_sync_outbox_shop_${shopId}`,
      ...pos,
    };
  }
  const pos = getPosStorageKeys(false, null);
  return {
    storagePrefix: STORAGE_KEY,
    offlineQueueKey: 'wholesale_offline_sales_queue_demo_v1',
    outboxKey: 'munshi_sync_outbox_demo_v1',
    ...pos,
  };
}

export interface CachedCloudSessionMeta {
  user?: User;
  activeShop?: ShopSummary | null;
  shops?: ShopSummary[];
  pendingInvitations?: ShopInvitation[];
  isPlatformAdmin?: boolean;
  featureConfig?: TenantFeatureConfig;
  resolvedFeatures?: ResolvedFeatureMap;
  superAdminViewingShop?: { shopId: string; shopName: string } | null;
}

export const loadCachedCloudMeta = (): CachedCloudSessionMeta | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CLOUD_SESSION_META_KEY);
    return raw ? (JSON.parse(raw) as CachedCloudSessionMeta) : null;
  } catch {
    return null;
  }
};

export const saveCachedCloudMeta = (meta: CachedCloudSessionMeta | null) => {
  if (typeof window === 'undefined') return;
  try {
    if (!meta) {
      window.localStorage.removeItem(CLOUD_SESSION_META_KEY);
    } else {
      window.localStorage.setItem(CLOUD_SESSION_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage quota errors
  }
};

export const loadInitialArray = <T,>(
  key: string,
  fallback: T[],
  prefix: string = STORAGE_KEY
): T[] => {
  try {
    const isZero = localStorage.getItem(`${prefix}_is_zero`);
    const saved = localStorage.getItem(`${prefix}_${key}`);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : fallback;
    }
    if (isZero === 'true') {
      return [];
    }
    return fallback;
  } catch {
    return fallback;
  }
};

export const loadInitialObject = <T,>(
  key: string,
  fallback: T,
  prefix: string = STORAGE_KEY
): T => {
  try {
    const saved = localStorage.getItem(`${prefix}_${key}`);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return parsed && typeof parsed === 'object' ? { ...fallback, ...parsed } : fallback;
  } catch {
    return fallback;
  }
};

export const loadInitialUsers = (): User[] => {
  const loaded = loadInitialArray('users', initialUsers, STORAGE_KEY);
  return loaded.map((u) => {
    if (u.email && u.email.endsWith('@wholesaleaccessories.pk')) {
      return { ...u, email: u.email.replace('@wholesaleaccessories.pk', '@wholesale.com') };
    }
    return u;
  });
};

export const DEMO_SESSION_TIMESTAMP_KEY = `${STORAGE_KEY}_demo_session_created_at`;
export const DEMO_SEED_VERSION_KEY = `${STORAGE_KEY}_demo_seed_version`;
export const DEMO_SEED_VERSION = '2026_12_expenses_owner_capital_v3';
export const DEMO_EXPIRATION_MS = 24 * 60 * 60 * 1000; // 24 hours (1 day)

export const isDemoSeedUpgradeNeeded = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem(`${STORAGE_KEY}_is_zero`) === 'true') return false;
    return localStorage.getItem(DEMO_SEED_VERSION_KEY) !== DEMO_SEED_VERSION;
  } catch {
    return false;
  }
};

export const mergeByMissingId = <T extends { id: string }>(
  existing: T[],
  additions: T[]
): T[] => {
  const seen = new Set(existing.map((item) => item.id));
  const missing = additions.filter((item) => !seen.has(item.id));
  return missing.length > 0 ? [...existing, ...missing] : existing;
};

export const WORKSPACE_IDB_SNAPSHOT_KEYS = [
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
] as const;

export interface WorkspaceIdbSetters {
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  setDealers: React.Dispatch<React.SetStateAction<Dealer[]>>;
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  setBrands: React.Dispatch<React.SetStateAction<Brand[]>>;
  setShelves: React.Dispatch<React.SetStateAction<Shelf[]>>;
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  setInventoryLocations: React.Dispatch<React.SetStateAction<InventoryLocation[]>>;
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  setDealerLoans: React.Dispatch<React.SetStateAction<DealerLoan[]>>;
  setSupplierPurchases: React.Dispatch<React.SetStateAction<SupplierPurchase[]>>;
  setSupplierPayments: React.Dispatch<React.SetStateAction<SupplierPayment[]>>;
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  setOwnerCapitalEntries: React.Dispatch<React.SetStateAction<OwnerCapitalEntry[]>>;
  setMobileUnits: React.Dispatch<React.SetStateAction<MobileUnit[]>>;
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  setStockAdjustments: React.Dispatch<React.SetStateAction<StockAdjustment[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setDailyRegisters: React.Dispatch<React.SetStateAction<DailyRegister[]>>;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  setCreditPolicy: React.Dispatch<React.SetStateAction<CreditPolicySettings>>;
}

/**
 * Restores all IndexedDB workspace collections and settings uniformly when localStorage
 * was empty or quota-truncated, preventing partial/half-hydrated offline state.
 */
export function applyIdbWorkspaceSnapshot(
  snap: Record<string, unknown>,
  setters: WorkspaceIdbSetters,
  storagePrefix?: string | null
): void {
  const restoreArray = <T,>(
    key: string,
    setter: React.Dispatch<React.SetStateAction<T[]>>
  ) => {
    const val = snap[key];
    if (Array.isArray(val) && val.length > 0) {
      setter((prev) => (prev.length === 0 ? (val as T[]) : prev));
    }
  };

  restoreArray('users', setters.setAllUsers);
  restoreArray('dealers', setters.setDealers);
  restoreArray('categories', setters.setCategories);
  restoreArray('brands', setters.setBrands);
  restoreArray('shelves', setters.setShelves);
  restoreArray('products', setters.setProducts);
  restoreArray('inventory', setters.setInventoryLocations);
  restoreArray('sales', setters.setSales);
  restoreArray('payments', setters.setPayments);
  restoreArray('dealer_loans', setters.setDealerLoans);
  restoreArray('supplier_purchases', setters.setSupplierPurchases);
  restoreArray('supplier_payments', setters.setSupplierPayments);
  restoreArray('expenses', setters.setExpenses);
  restoreArray('owner_capital_entries', setters.setOwnerCapitalEntries);
  restoreArray('mobile_units', setters.setMobileUnits);
  restoreArray('movements', setters.setStockMovements);
  restoreArray('adjustments', setters.setStockAdjustments);
  restoreArray('audit', setters.setAuditLogs);
  restoreArray('notifications', setters.setNotifications);
  restoreArray('daily_registers', setters.setDailyRegisters);

  if (snap.biz && typeof snap.biz === 'object' && !Array.isArray(snap.biz)) {
    const savedBiz = snap.biz as Partial<BusinessSettings>;
    setters.setBusinessSettings((prev) =>
      !prev.businessName ? { ...NEUTRAL_BUSINESS_SETTINGS, ...savedBiz } : prev
    );
  }
  if (snap.credit && typeof snap.credit === 'object' && !Array.isArray(snap.credit)) {
    let hasLocalCredit = false;
    if (storagePrefix && typeof localStorage !== 'undefined') {
      try {
        hasLocalCredit = Boolean(localStorage.getItem(`${storagePrefix}_credit`));
      } catch {}
    }
    if (!hasLocalCredit) {
      const savedCredit = snap.credit as Partial<CreditPolicySettings>;
      setters.setCreditPolicy((prev) =>
        prev.defaultCreditLimit === 0 && prev.largeOutstandingThreshold === 0 && !prev.allowNegativeInventory
          ? { ...NEUTRAL_CREDIT_POLICY, ...savedCredit }
          : prev
      );
    }
  }
}

export const DEMO_STORAGE_COLLECTION_KEYS = [
  `${STORAGE_KEY}_dealers`,
  `${STORAGE_KEY}_categories`,
  `${STORAGE_KEY}_brands`,
  `${STORAGE_KEY}_shelves`,
  `${STORAGE_KEY}_products`,
  `${STORAGE_KEY}_inventory`,
  `${STORAGE_KEY}_mobile_units`,
  `${STORAGE_KEY}_dealer_loans`,
  `${STORAGE_KEY}_supplier_purchases`,
  `${STORAGE_KEY}_supplier_payments`,
  `${STORAGE_KEY}_expenses`,
  `${STORAGE_KEY}_owner_capital_entries`,
  `${STORAGE_KEY}_sales`,
  `${STORAGE_KEY}_payments`,
  `${STORAGE_KEY}_movements`,
  `${STORAGE_KEY}_adjustments`,
  `${STORAGE_KEY}_audit`,
  `${STORAGE_KEY}_notifications`,
  `${STORAGE_KEY}_daily_registers`,
  `${STORAGE_KEY}_biz`,
  `${STORAGE_KEY}_credit`,
  `${STORAGE_KEY}_demo_features`,
  `${STORAGE_KEY}_is_zero`,
  DEMO_SEED_VERSION_KEY,
  'munshi_offline_queue_v1',
  'munshi_sync_outbox_v1',
];

export const checkAndCleanExpiredDemoStorageOnBoot = (isCloudActive: boolean) => {
  if (isCloudActive || typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(DEMO_SESSION_TIMESTAMP_KEY);
    const now = Date.now();
    if (!raw) {
      localStorage.setItem(DEMO_SESSION_TIMESTAMP_KEY, String(now));
      return;
    }
    const ts = parseInt(raw, 10);
    if (!isNaN(ts) && ts > 0 && now - ts >= DEMO_EXPIRATION_MS) {
      DEMO_STORAGE_COLLECTION_KEYS.forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch { }
      });
      void idbClearWorkspaceSnapshot(STORAGE_KEY, [
        'dealers',
        'categories',
        'brands',
        'shelves',
        'products',
        'inventory',
        'mobile_units',
        'dealer_loans',
        'supplier_purchases',
        'supplier_payments',
        'expenses',
        'owner_capital_entries',
        'sales',
        'payments',
        'movements',
        'adjustments',
        'daily_registers',
      ]);
      localStorage.setItem(DEMO_SESSION_TIMESTAMP_KEY, String(now));
    }
  } catch (e) {
    console.error('Error during demo expiration check on boot:', e);
  }
};
