import type {
  User,
  Dealer,
  Category,
  Brand,
  Shelf,
  Product,
  InventoryLocation,
  Sale,
  Payment,
  LedgerEntry,
  StockMovement,
  StockAdjustment,
  AuditLog,
  AppNotification,
  BusinessSettings,
  CreditPolicySettings,
  ToastMessage,
  UserRole,
  OfflineQueuedSale,
  DealerLoan,
  Expense,
  ExpenseCategory,
  MobilePhoneType,
  MobileUnit,
  OwnerCapitalEntry,
  OwnerCapitalEntryType,
  SupplierPurchase,
  SupplierPayment,
  SupplierPaymentAllocation,
  SyncOutboxOperation,
  BackendConnectionConfig,
  FinancialIntegrityReport,
  ShopSummary,
  ShopInvitation,
  AuthServerConfig,
  UserPermissionOverrides,
  FeatureAccessState,
  FeatureKey,
  ResolvedFeatureMap,
  TenantFeatureConfig,
  DailyRegister,
  CashOutflowSource,
  ClosedShiftPostingMode,
} from '../types';

export interface AppContextType {
  // Current session & Auth
  isAuthenticated: boolean;
  setIsAuthenticated: (auth: boolean) => void;
  currentUser: User;
  setCurrentUser: (user: User) => void;
  switchRole: (role: UserRole) => void;
  login: (identifier: string, password?: string) => { success: boolean; user?: User; error?: string };
  loginDemoUser: (role: 'owner' | 'manager' | 'sales') => { success: boolean; user?: User; error?: string };
  logout: () => void;
  registerUser: (userData: {
    name: string;
    username: string;
    email: string;
    phone: string;
    role: UserRole;
    password?: string;
  }) => { success: boolean; user?: User; error?: string };
  sendPasswordResetOtp: (email: string) => { success: boolean; otp?: string; message?: string; error?: string };
  verifyPasswordResetOtp: (email: string, otp: string) => { success: boolean; error?: string };
  resetPasswordWithOtp: (email: string, otp: string, newPassword: string) => { success: boolean; error?: string };
  allUsers: User[];
  users?: User[];

  // Cloud Auth & Multi-Shop SaaS Workspaces (Own Email/Username + Password Auth)
  authConfig: AuthServerConfig;
  isCloudSession: boolean;
  isRestoringSession: boolean;
  isHydratingWorkspace: boolean;
  needsWorkspaceSetup: boolean;
  setNeedsWorkspaceSetup: (needs: boolean) => void;
  activeShop: ShopSummary | null;
  userShops: ShopSummary[];
  pendingInvitations: ShopInvitation[];
  shopInvitations: ShopInvitation[];
  signInCloud: (identifier: string, password: string) => Promise<{ success: boolean; error?: string }>;
  registerCloudAccount: (params: {
    name: string;
    email: string;
    username?: string;
    phone?: string;
    password: string;
    shopName?: string;
    shopCity?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  changeCloudPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string }>;
  createShopWorkspace: (params: {
    name: string;
    city?: string;
    phone?: string;
    address?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  switchShopWorkspace: (shopId: string) => Promise<{ success: boolean; error?: string }>;
  acceptShopInvitation: (shopId: string) => Promise<{ success: boolean; error?: string }>;
  refreshWorkspaceFromServer: () => Promise<boolean>;
  inviteEmployee: (params: {
    email: string;
    name?: string;
    username?: string;
    phone?: string;
    password?: string;
    role: UserRole;
    permissionOverrides?: UserPermissionOverrides;
  }) => Promise<{ success: boolean; mode?: 'linked_directly' | 'invited'; error?: string }>;
  revokeShopInvitation: (invitationId: string) => Promise<{ success: boolean; error?: string }>;

  // Multi-Tenant Feature Flags & Subscription Entitlements
  featureConfig: TenantFeatureConfig;
  resolvedFeatures: ResolvedFeatureMap;
  isPlatformAdmin: boolean;
  setIsPlatformAdmin: (flag: boolean) => void;
  superAdminViewingShop: { shopId: string; shopName: string } | null;
  signInSuperAdmin: (identifier: string, password: string) => Promise<{ success: boolean; error?: string }>;
  claimSuperAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  replaceSuperAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    recoveryKey: string;
  }) => Promise<{ success: boolean; error?: string }>;
  openShopPosAsSuperAdmin: (shop: {
    shopId: string;
    shopName: string;
    slug: string;
    currency: string;
  }) => Promise<{ success: boolean; error?: string }>;
  returnToSuperAdminPortal: () => void;
  isFeatureEnabled: (key: FeatureKey) => boolean;
  getFeatureState: (key: FeatureKey) => FeatureAccessState;
  upgradeModalFeature: FeatureKey | null;
  openUpgradeModal: (key: FeatureKey) => void;
  closeUpgradeModal: () => void;
  refreshShopFeatures: () => Promise<boolean>;
  updateDemoFeatureConfig: (nextConfig: TenantFeatureConfig) => void;

  // Entities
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

  // Derived helpers
  getProductStock: (productId: string) => number;
  getProductShelves: (productId: string) => { shelfId: string; shelfNumber: string; quantity: number }[];
  getDealerBalance: (dealerId: string) => number;
  getDealerLedger: (dealerId: string) => LedgerEntry[];
  getDealerTotalSales: (dealerId: string) => number;
  getDealerTotalLoans: (dealerId: string) => number;
  getDealerTotalPaid: (dealerId: string) => number;
  getDealerPayableBalance: (dealerId: string) => number;
  getDealerTotalTaken: (dealerId: string) => number;
  getDealerTotalPaidToShop: (dealerId: string) => number;
  getDealerPayableLedger: (dealerId: string) => LedgerEntry[];
  findMobileUnitByImei: (rawCodeOrImei: string) => MobileUnit | undefined;

  // Actions
  createSale: (
    saleData: Omit<Sale, 'id' | 'invoiceNumber' | 'employeeId' | 'employeeName' | 'createdAt'> & {
      createdAt?: string;
      closedShiftMode?: ClosedShiftPostingMode;
    }
  ) => { success: boolean; sale?: Sale; error?: string };
  recordPayment: (paymentData: {
    dealerId: string;
    amount: number;
    paymentMethod: Payment['paymentMethod'];
    paymentBreakdown?: Payment['paymentBreakdown'];
    referenceNumber: string;
    notes: string;
    allocations?: { saleId: string; invoiceNumber: string; amount: number }[];
    receivedAt?: string;
    closedShiftMode?: ClosedShiftPostingMode;
  }) => { success: boolean; payment?: Payment; error?: string };
  giveDealerLoan: (loanData: {
    dealerId: string;
    amount: number;
    paymentMethod: DealerLoan['paymentMethod'];
    referenceNumber: string;
    dueDate?: string;
    notes: string;
    givenAt?: string;
    closedShiftMode?: ClosedShiftPostingMode;
  }) => { success: boolean; loan?: DealerLoan; error?: string };
  recordSupplierPurchase: (purchaseData: {
    id?: string;
    dealerId: string;
    totalAmount: number;
    initialPaid?: number;
    paymentMethod: SupplierPurchase['paymentMethod'];
    paymentBreakdown?: SupplierPurchase['paymentBreakdown'];
    cashSource?: CashOutflowSource;
    referenceNumber?: string;
    lotNumber?: string;
    itemsSummary?: string;
    notes?: string;
    purchasedAt?: string;
    closedShiftMode?: ClosedShiftPostingMode;
  }) => {
    success: boolean;
    supplierPurchase?: SupplierPurchase;
    supplierPayment?: SupplierPayment;
    error?: string;
  };
  recordSupplierPayment: (paymentData: {
    dealerId: string;
    amount: number;
    paymentMethod: SupplierPayment['paymentMethod'];
    paymentBreakdown?: SupplierPayment['paymentBreakdown'];
    cashSource?: CashOutflowSource;
    referenceNumber?: string;
    notes?: string;
    allocations?: SupplierPaymentAllocation[];
    paidAt?: string;
    closedShiftMode?: ClosedShiftPostingMode;
  }) => { success: boolean; supplierPayment?: SupplierPayment; error?: string };
  reverseDealerLoan: (loanId: string, reason: string) => { success: boolean; error?: string };
  reverseSale: (saleId: string, reason: string) => { success: boolean; error?: string };
  reversePayment: (paymentId: string, reason: string) => { success: boolean; error?: string };
  updateTransactionPaymentMethod: (params: {
    targetType: 'payment' | 'sale';
    id: string;
    paymentMethod: 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';
    referenceNumber?: string;
  }) => { success: boolean; error?: string };
  returnSaleItems: (params: {
    saleId: string;
    returns: Array<{ saleItemId: string; returnQuantity: number }>;
    reason?: string;
    refundMethod?: 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';
    refundReference?: string;
  }) => { success: boolean; error?: string };
  reverseSupplierPurchase: (purchaseId: string, reason: string) => { success: boolean; error?: string };
  reverseSupplierPayment: (paymentId: string, reason: string) => { success: boolean; error?: string };
  addExpense: (expenseData: {
    category: ExpenseCategory;
    title: string;
    amount: number;
    paymentMethod: Expense['paymentMethod'];
    expenseDate?: string;
    referenceNumber?: string;
    notes?: string;
  }) => { success: boolean; expense?: Expense; error?: string };
  reverseExpense: (expenseId: string, reason: string) => { success: boolean; error?: string };
  deleteExpense: (expenseId: string) => { success: boolean; error?: string };
  addOwnerCapitalEntry: (entryData: {
    entryType: OwnerCapitalEntryType;
    amount: number;
    paymentMethod: OwnerCapitalEntry['paymentMethod'];
    entryDate?: string;
    notes?: string;
  }) => { success: boolean; entry?: OwnerCapitalEntry; error?: string };
  reverseOwnerCapitalEntry: (entryId: string, reason: string) => { success: boolean; error?: string };
  deleteOwnerCapitalEntry: (entryId: string) => { success: boolean; error?: string };
  deleteSale: (saleId: string) => { success: boolean; error?: string };
  deletePayment: (paymentId: string) => { success: boolean; error?: string };
  deleteDealerLoan: (loanId: string) => { success: boolean; error?: string };
  deleteSupplierPurchase: (purchaseId: string) => { success: boolean; error?: string };
  deleteSupplierPayment: (paymentId: string) => { success: boolean; error?: string };

  addMobileUnitsBatch: (params: {
    units: Array<{
      imei: string;
      modelName: string;
      brandName: string;
      phoneType?: MobilePhoneType;
      productId?: string;
      ram?: string;
      storage: string;
      color: string;
      batteryHealth?: number | null;
      ptaStatus: MobileUnit['ptaStatus'];
      lotNumber: string;
      supplier?: string;
      supplierPhone?: string;
      supplierDealerId?: string;
      supplierPurchaseId?: string;
      shelfId: string;
      purchaseCost: number;
      sellingPrice: number;
      notes?: string;
      sourceType?: MobileUnit['sourceType'];
      sellerName?: string;
      sellerPhone?: string;
      sellerCnic?: string;
      isCplcClear?: boolean;
      cplcStatus?: MobileUnit['cplcStatus'];
    }>;
  }) => { success: boolean; addedCount: number; duplicateImeis: string[]; error?: string };
  updateMobileUnit: (unitId: string, updates: Partial<MobileUnit>) => { success: boolean; error?: string };
  deleteMobileUnit: (unitId: string) => { success: boolean; error?: string };

  moveStock: (params: { productId: string; fromShelfId: string; toShelfId: string; quantity: number; notes?: string }) => { success: boolean; error?: string };
  adjustStock: (params: { productId: string; shelfId: string; newQuantity: number; reason: StockAdjustment['reason']; notes?: string }) => { success: boolean; error?: string };
  restockProduct: (params: {
    productId: string;
    shelfId: string;
    addedQuantity: number;
    unitCost?: number;
    sellingPrice?: number;
    notes?: string;
  }) => { success: boolean; newQuantity?: number; purchaseCost?: number; error?: string };
  deleteStockMovement: (id: string) => { success: boolean; error?: string };
  deleteStockAdjustment: (id: string) => { success: boolean; error?: string };

  addDealer: (dealer: Omit<Dealer, 'id' | 'createdAt'>) => { success: boolean; dealer?: Dealer; error?: string };
  updateDealer: (id: string, dealer: Partial<Dealer>) => { success: boolean; error?: string };
  deleteDealer: (id: string) => { success: boolean; error?: string };

  addProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>, initialLocations?: { shelfId: string; quantity: number }[]) => { success: boolean; product?: Product; error?: string };
  updateProduct: (id: string, product: Partial<Product>, updatedLocations?: { shelfId: string; quantity: number }[]) => { success: boolean; error?: string };
  deleteProduct: (id: string) => { success: boolean; error?: string };

  addCategory: (category: Omit<Category, 'id'>) => { success: boolean; category?: Category; error?: string };
  updateCategory: (id: string, category: Partial<Category>) => { success: boolean; error?: string };
  deleteCategory: (id: string) => { success: boolean; error?: string };

  addBrand: (brand: Omit<Brand, 'id'>) => { success: boolean; brand?: Brand; error?: string };
  updateBrand: (id: string, brand: Partial<Brand>) => { success: boolean; error?: string };
  deleteBrand: (id: string) => { success: boolean; error?: string };

  addShelf: (shelf: Omit<Shelf, 'id'>) => { success: boolean; shelf?: Shelf; error?: string };
  updateShelf: (id: string, shelf: Partial<Shelf>) => { success: boolean; error?: string };
  deleteShelf: (id: string) => { success: boolean; error?: string };

  addEmployee: (employee: Omit<User, 'id' | 'joinedDate'>) => { success: boolean; user?: User; error?: string };
  updateEmployee: (id: string, employee: Partial<User>) => { success: boolean; error?: string };
  deleteEmployee: (id: string) => { success: boolean; error?: string };

  deleteAuditLog: (id: string) => { success: boolean; error?: string };
  clearAuditLogs: () => { success: boolean; error?: string };

  dailyRegisters: DailyRegister[];
  getClosedRegisterForDate: (businessDate: string) => DailyRegister | undefined;
  openDailyRegister: (params: { businessDate: string; openingCash: number; openingNotes?: string }) => { success: boolean; register?: DailyRegister; error?: string };
  updateDailyRegisterOpening: (id: string, params: { openingCash: number; openingNotes?: string }) => { success: boolean; register?: DailyRegister; error?: string };
  closeDailyRegister: (id: string, params: { cashExpenses: number; actualClosingCash: number; closingNotes?: string }) => { success: boolean; register?: DailyRegister; error?: string };
  reopenDailyRegister: (id: string) => { success: boolean; error?: string };
  deleteDailyRegister: (id: string) => { success: boolean; error?: string };

  updateBusinessSettings: (settings: Partial<BusinessSettings>) => void;
  updateCreditPolicy: (settings: Partial<CreditPolicySettings>) => void;

  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;

  // Audit Helper
  logAudit: (
    actionVerb: AuditLog['actionVerb'],
    entityType: AuditLog['entityType'],
    entityId: string,
    summary: string,
    beforeState?: string,
    afterState?: string
  ) => void;

  // Offline Resilience & Backend-Ready Hybrid Sync
  isOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (offline: boolean) => void;
  offlineQueue: OfflineQueuedSale[];
  syncOutbox: SyncOutboxOperation[];
  pendingSyncCount: number;
  isSyncingOutbox: boolean;
  backendConfig: BackendConnectionConfig;
  updateBackendConfig: (partial: Partial<BackendConnectionConfig>) => void;
  testBackendConnection: (urlOverride?: string) => Promise<{ ok: boolean; latencyMs?: number; status?: number; message: string }>;
  syncOfflineSales: () => { syncedCount: number };
  syncOutboxNow: (options?: boolean | { includeNonRetryable?: boolean; silent?: boolean }) => Promise<{ syncedCount: number; failedCount: number }>;
  clearSyncedOutbox: () => void;
  runFinancialIntegrityCheck: () => FinancialIntegrityReport;
  queueOfflineSale: (
    saleData: Omit<Sale, 'id' | 'invoiceNumber' | 'employeeId' | 'employeeName' | 'createdAt'> & {
      createdAt?: string;
      closedShiftMode?: ClosedShiftPostingMode;
    }
  ) => { success: boolean; sale?: Sale; error?: string };

  // Toast System
  toasts: ToastMessage[];
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;

  // Navigation / Active View
  activeRoute: string;
  setActiveRoute: (route: string) => void;
  selectedDealerId: string | null;
  setSelectedDealerId: (id: string | null) => void;
  selectedSaleId: string | null;
  setSelectedSaleId: (id: string | null) => void;
  selectedEmployeeId: string | null;
  setSelectedEmployeeId: (id: string | null) => void;

  // UI state
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (query: string) => void;
  isLowStockDrawerOpen: boolean;
  setIsLowStockDrawerOpen: (open: boolean) => void;
  openLowStockDrawer: () => void;
  isSyncDrawerOpen: boolean;
  setIsSyncDrawerOpen: (open: boolean) => void;
  selectedProductForAdjustment: Product | null;
  setSelectedProductForAdjustment: (product: Product | null) => void;
  openStockAdjustmentForProduct: (product: Product) => void;
  getLowStockProducts: () => (Product & { currentStock: number; deficit: number; urgency: 'out_of_stock' | 'critical' | 'low' })[];

  // Reset and Seed Lifecycle
  resetAllData: () => void;
  resetToDemoData: () => void;
  resetDataToZero: () => void;
  seedDemoData: () => void;
  loadStressTestData: () => void;
  isZeroState: boolean;
}
