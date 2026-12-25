import { create } from 'zustand';
import {
  AppNotification,
  AuditLog,
  AuthServerConfig,
  BackendConnectionConfig,
  Brand,
  BusinessSettings,
  Category,
  CreditPolicySettings,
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
} from '../types';
import {
  createDefaultTenantFeatureConfig,
  DEFAULT_RESOLVED_FEATURES,
} from '../lib/featureFlags';
import {
  NEUTRAL_BUSINESS_SETTINGS,
  NEUTRAL_CREDIT_POLICY,
  NEUTRAL_USER,
} from '../context/storageHelpers';
import { loadBackendConfig } from '../lib/apiAdapter';

export interface MunshiStoreState {
  isAuthenticated: boolean;
  currentUser: User;
  allUsers: User[];
  authConfig: AuthServerConfig;
  isCloudSession: boolean;
  isHydratingWorkspace: boolean;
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

  patchStore: (partial: Partial<MunshiStoreState>) => void;
  resetWorkspaceData: () => void;
}

const EMPTY_WORKSPACE_SLICE = {
  currentUser: NEUTRAL_USER,
  allUsers: [] as User[],
  dealers: [] as Dealer[],
  categories: [] as Category[],
  brands: [] as Brand[],
  shelves: [] as Shelf[],
  products: [] as Product[],
  inventoryLocations: [] as InventoryLocation[],
  sales: [] as Sale[],
  payments: [] as Payment[],
  dealerLoans: [] as DealerLoan[],
  supplierPurchases: [] as SupplierPurchase[],
  supplierPayments: [] as SupplierPayment[],
  expenses: [] as Expense[],
  ownerCapitalEntries: [] as OwnerCapitalEntry[],
  mobileUnits: [] as MobileUnit[],
  stockMovements: [] as StockMovement[],
  stockAdjustments: [] as StockAdjustment[],
  auditLogs: [] as AuditLog[],
  notifications: [] as AppNotification[],
  businessSettings: NEUTRAL_BUSINESS_SETTINGS,
  creditPolicy: NEUTRAL_CREDIT_POLICY,
  offlineQueue: [] as OfflineQueuedSale[],
  syncOutbox: [] as SyncOutboxOperation[],
  selectedDealerId: null,
  selectedSaleId: null,
  selectedEmployeeId: null,
  selectedProductForAdjustment: null,
};

export const useMunshiStore = create<MunshiStoreState>((set) => ({
  isAuthenticated: false,
  authConfig: {
    authMode: 'password',
    databaseConfigured: false,
    multiShopEnabled: true,
  },
  isCloudSession: false,
  isHydratingWorkspace: false,
  needsWorkspaceSetup: false,
  activeShop: null,
  userShops: [],
  pendingInvitations: [],
  shopInvitations: [],
  featureConfig: createDefaultTenantFeatureConfig(),
  resolvedFeatures: DEFAULT_RESOLVED_FEATURES,
  isPlatformAdmin: false,
  superAdminViewingShop: null,
  upgradeModalFeature: null,

  ...EMPTY_WORKSPACE_SLICE,

  navigatorOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  simulatedOffline: false,
  backendConfig: loadBackendConfig(),
  isSyncingOutbox: false,
  isSyncDrawerOpen: false,

  activeRoute: '/login',
  sidebarCollapsed: false,
  globalSearchQuery: '',
  toasts: [],
  isLowStockDrawerOpen: false,

  patchStore: (partial) => set((state) => ({ ...state, ...partial })),
  resetWorkspaceData: () => set((state) => ({ ...state, ...EMPTY_WORKSPACE_SLICE })),
}));
