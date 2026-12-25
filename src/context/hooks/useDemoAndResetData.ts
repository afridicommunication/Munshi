import { useCallback, useEffect } from 'react';
import type React from 'react';
import {
  AppNotification,
  AuditLog,
  BackendConnectionConfig,
  Brand,
  BusinessSettings,
  Category,
  CreditPolicySettings,
  DailyRegister,
  Dealer,
  DealerLoan,
  Expense,
  InventoryLocation,
  MobileUnit,
  OfflineQueuedSale,
  OwnerCapitalEntry,
  Payment,
  Product,
  Sale,
  Shelf,
  StockAdjustment,
  StockMovement,
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  ToastMessage,
  User,
} from '../../types';
import {
  generateDynamicAuditLogs,
  generateDynamicNotifications,
  generateDynamicPayments,
  generateDynamicSales,
  generateDynamicStockAdjustments,
  generateDynamicStockMovements,
  generateInitialDealerLoans,
  generateInitialExpenses,
  generateInitialMobileDemoSales,
  generateInitialMobileUnits,
  generateInitialOwnerCapitalEntries,
  generateInitialSupplierPayments,
  generateInitialSupplierPurchases,
  initialBrands,
  initialBusinessSettings,
  initialCategories,
  initialCreditPolicySettings,
  initialDealers,
  initialInventoryLocations,
  initialMobileInventoryLocations,
  initialMobileProducts,
  initialProducts,
  initialShelves,
  initialUsers,
  mobileCategory,
  mobileShelf,
} from '../../data/mockData';
import { formatLocalTimestamp } from '../../lib/dateUtils';
import {
  filterDemoMockDataset,
  getDemoConfigSignature,
  resolveDemoFeatureConfig,
} from '../../lib/demoSandbox';
import { verifyFinancialIntegrity } from '../../lib/financialEngine';
import { resetShopZeroApi } from '../../lib/apiAdapter';
import { idbClearWorkspaceSnapshot } from '../../lib/indexedDb';
import { generateStressTestDataset } from '../../lib/stressData';
import {
  DEMO_EXPIRATION_MS,
  DEMO_SEED_VERSION,
  DEMO_SEED_VERSION_KEY,
  DEMO_SESSION_TIMESTAMP_KEY,
  STORAGE_KEY,
} from '../storageHelpers';

interface UseDemoAndResetDataParams {
  isAuthenticated: boolean;
  isCloudSession: boolean;
  isOnline: boolean;
  activeStoragePrefix: string | null;
  activeOfflineQueueKey: string | null;
  activeOutboxKey: string | null;
  currentUser: User;
  backendConfig: BackendConnectionConfig;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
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
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  setStockAdjustments: React.Dispatch<React.SetStateAction<StockAdjustment[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setDailyRegisters: React.Dispatch<React.SetStateAction<DailyRegister[]>>;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  setCreditPolicy: React.Dispatch<React.SetStateAction<CreditPolicySettings>>;
  setOfflineQueue: React.Dispatch<React.SetStateAction<OfflineQueuedSale[]>>;
  setSyncOutbox: React.Dispatch<React.SetStateAction<SyncOutboxOperation[]>>;
}

export function useDemoAndResetData(params: UseDemoAndResetDataParams) {
  const {
    isAuthenticated,
    isCloudSession,
    isOnline,
    activeStoragePrefix,
    activeOfflineQueueKey,
    activeOutboxKey,
    currentUser,
    backendConfig,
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
    setOfflineQueue,
    setSyncOutbox,
  } = params;

  const seedDemoData = useCallback(() => {
    if (isCloudSession) {
      showToast({
        type: 'warning',
        title: 'Unavailable in Cloud Workspace',
        description: 'Demo sample data cannot be mixed into live shop workspaces.',
      });
      return;
    }
    const now = new Date();
    let parsedDemoConfig = null;
    try {
      const savedDemoFeatures = localStorage.getItem(`${STORAGE_KEY}_demo_features`);
      if (savedDemoFeatures) parsedDemoConfig = JSON.parse(savedDemoFeatures);
    } catch {
      parsedDemoConfig = null;
    }
    const { config: demoConfig, resolved: demoResolved } =
      resolveDemoFeatureConfig(parsedDemoConfig);

    const filtered = filterDemoMockDataset(demoResolved, {
      categories: [...initialCategories, mobileCategory],
      shelves: [...initialShelves, mobileShelf],
      products: [...initialProducts, ...initialMobileProducts],
      inventoryLocations: [...initialInventoryLocations, ...initialMobileInventoryLocations],
      mobileUnits: generateInitialMobileUnits(now),
      dealerLoans: generateInitialDealerLoans(now),
      sales: [...generateInitialMobileDemoSales(now), ...generateDynamicSales(now)],
      stockMovements: generateDynamicStockMovements(now),
      stockAdjustments: generateDynamicStockAdjustments(now),
      businessSettings: initialBusinessSettings,
    });

    const fullCategories = filtered.categories;
    const fullShelves = filtered.shelves;
    const fullProducts = filtered.products;
    const fullInventory = filtered.inventoryLocations;
    const fullMobileUnits = filtered.mobileUnits;
    const fullDealerLoans = filtered.dealerLoans;
    const fullSupplierPurchases = generateInitialSupplierPurchases(now);
    const fullSupplierPayments = generateInitialSupplierPayments(now);
    const fullExpenses = generateInitialExpenses(now);
    const fullOwnerEntries = generateInitialOwnerCapitalEntries(now);
    const fullSales = filtered.sales;
    const fullPayments = generateDynamicPayments(now);
    const fullMovements = filtered.stockMovements;
    const fullAdjustments = filtered.stockAdjustments;
    const fullAudit = generateDynamicAuditLogs(now);
    const fullNotifications = generateDynamicNotifications(now);
    const fullBizSettings = filtered.businessSettings;

    const fullRegisters: DailyRegister[] = [];

    try {
      localStorage.removeItem(`${STORAGE_KEY}_is_zero`);
      localStorage.setItem(DEMO_SESSION_TIMESTAMP_KEY, String(Date.now()));
      localStorage.setItem(DEMO_SEED_VERSION_KEY, DEMO_SEED_VERSION);
      localStorage.setItem(`${STORAGE_KEY}_dealers`, JSON.stringify(initialDealers));
      localStorage.setItem(`${STORAGE_KEY}_categories`, JSON.stringify(fullCategories));
      localStorage.setItem(`${STORAGE_KEY}_brands`, JSON.stringify(initialBrands));
      localStorage.setItem(`${STORAGE_KEY}_shelves`, JSON.stringify(fullShelves));
      localStorage.setItem(`${STORAGE_KEY}_products`, JSON.stringify(fullProducts));
      localStorage.setItem(`${STORAGE_KEY}_inventory`, JSON.stringify(fullInventory));
      localStorage.setItem(`${STORAGE_KEY}_mobile_units`, JSON.stringify(fullMobileUnits));
      localStorage.setItem(`${STORAGE_KEY}_dealer_loans`, JSON.stringify(fullDealerLoans));
      localStorage.setItem(`${STORAGE_KEY}_supplier_purchases`, JSON.stringify(fullSupplierPurchases));
      localStorage.setItem(`${STORAGE_KEY}_supplier_payments`, JSON.stringify(fullSupplierPayments));
      localStorage.setItem(`${STORAGE_KEY}_expenses`, JSON.stringify(fullExpenses));
      localStorage.setItem(`${STORAGE_KEY}_owner_capital_entries`, JSON.stringify(fullOwnerEntries));
      localStorage.setItem(`${STORAGE_KEY}_sales`, JSON.stringify(fullSales));
      localStorage.setItem(`${STORAGE_KEY}_payments`, JSON.stringify(fullPayments));
      localStorage.setItem(`${STORAGE_KEY}_movements`, JSON.stringify(fullMovements));
      localStorage.setItem(`${STORAGE_KEY}_adjustments`, JSON.stringify(fullAdjustments));
      localStorage.setItem(`${STORAGE_KEY}_audit`, JSON.stringify(fullAudit));
      localStorage.setItem(`${STORAGE_KEY}_notifications`, JSON.stringify(fullNotifications));
      localStorage.setItem(`${STORAGE_KEY}_daily_registers`, JSON.stringify(fullRegisters));
      localStorage.setItem(`${STORAGE_KEY}_biz`, JSON.stringify(fullBizSettings));
      localStorage.setItem(`${STORAGE_KEY}_credit`, JSON.stringify(initialCreditPolicySettings));
      localStorage.setItem(`${STORAGE_KEY}_demo_features_sig`, getDemoConfigSignature(demoConfig));
      localStorage.setItem('munshi_sync_outbox_v1', JSON.stringify([]));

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
    } catch (e) {
      console.error('Storage error during seedDemoData:', e);
    }

    setAllUsers(initialUsers);
    setDealers(initialDealers);
    setCategories(fullCategories);
    setBrands(initialBrands);
    setShelves(fullShelves);
    setProducts(fullProducts);
    setInventoryLocations(fullInventory);
    setMobileUnits(fullMobileUnits);
    setDealerLoans(fullDealerLoans);
    setSupplierPurchases(fullSupplierPurchases);
    setSupplierPayments(fullSupplierPayments);
    setExpenses(fullExpenses);
    setOwnerCapitalEntries(fullOwnerEntries);
    setSales(fullSales);
    setPayments(fullPayments);
    setStockMovements(fullMovements);
    setStockAdjustments(fullAdjustments);
    setAuditLogs(fullAudit);
    setNotifications(fullNotifications);
    setDailyRegisters(fullRegisters);
    setBusinessSettings(fullBizSettings);
    setCreditPolicy(initialCreditPolicySettings);
    setSyncOutbox([]);

    showToast({
      type: 'success',
      title: 'Demo Data Seeded',
      description: 'Loaded accessories, iPhone/Android/Keypad IMEI lots, supplier payables, dealer loans, and sales.',
    });
  }, [
    isCloudSession,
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
    setSyncOutbox,
    showToast,
  ]);

  // 24-hour Auto-Reset for Demo Accounts (strictly isolated to active offline Demo sandbox)
  useEffect(() => {
    if (isCloudSession || !isAuthenticated) return;

    const checkDemoExpirationLive = () => {
      if (isCloudSession || !isAuthenticated) return;
      try {
        const raw = localStorage.getItem(DEMO_SESSION_TIMESTAMP_KEY);
        const now = Date.now();
        if (!raw) {
          localStorage.setItem(DEMO_SESSION_TIMESTAMP_KEY, String(now));
          return;
        }
        const ts = parseInt(raw, 10);
        if (!isNaN(ts) && ts > 0 && now - ts >= DEMO_EXPIRATION_MS) {
          seedDemoData();
          showToast({
            type: 'info',
            title: 'Demo Session Reset (24h)',
            description: 'Offline demo sandbox automatically resets every 24 hours. A fresh demo session has started.',
          });
        }
      } catch (e) {
        console.error('Error checking live demo expiration:', e);
      }
    };

    checkDemoExpirationLive();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') checkDemoExpirationLive();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    const interval = setInterval(checkDemoExpirationLive, 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, [isCloudSession, isAuthenticated, seedDemoData, showToast]);

  const resetDataToZero = useCallback(() => {
    const prefix = activeStoragePrefix || STORAGE_KEY;
    try {
      if (!isCloudSession) {
        localStorage.setItem(`${STORAGE_KEY}_is_zero`, 'true');
      }
      if (activeStoragePrefix) {
        localStorage.setItem(`${prefix}_sales`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_payments`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_dealer_loans`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_supplier_purchases`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_supplier_payments`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_expenses`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_owner_capital_entries`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_mobile_units`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_products`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_inventory`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_dealers`, JSON.stringify([initialDealers[0]]));
        localStorage.setItem(`${prefix}_categories`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_brands`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_shelves`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_movements`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_adjustments`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_notifications`, JSON.stringify([]));
        localStorage.setItem(`${prefix}_daily_registers`, JSON.stringify([]));
      }
      if (activeOfflineQueueKey) {
        localStorage.setItem(activeOfflineQueueKey, JSON.stringify([]));
      }
      if (activeOutboxKey) {
        localStorage.setItem(activeOutboxKey, JSON.stringify([]));
      }
    } catch (e) {
      console.error('Storage error during reset to zero:', e);
    }

    setSales([]);
    setPayments([]);
    setDealerLoans([]);
    setSupplierPurchases([]);
    setSupplierPayments([]);
    setExpenses([]);
    setOwnerCapitalEntries([]);
    setMobileUnits([]);
    setProducts([]);
    setInventoryLocations([]);
    setDealers([initialDealers[0]]);
    setCategories([]);
    setBrands([]);
    setShelves([]);
    setStockMovements([]);
    setStockAdjustments([]);
    setNotifications([]);
    setDailyRegisters([]);
    setOfflineQueue([]);
    setSyncOutbox([]);

    const resetAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Updated',
      entityType: 'Settings',
      entityId: 'sys-reset-zero',
      summary: `${currentUser.name} wiped all business and transaction data to clean zero state.`,
    };
    setAuditLogs([resetAudit]);
    if (activeStoragePrefix) {
      try {
        localStorage.setItem(`${activeStoragePrefix}_audit`, JSON.stringify([resetAudit]));
      } catch {}
    }

    if (isCloudSession && isOnline) {
      void resetShopZeroApi(backendConfig.apiBaseUrl);
    }

    showToast({
      type: 'warning',
      title: 'Database Reset to Zero',
      description: 'All sales, loans, mobile IMEIs, products, inventory, payments, and dealers cleared to 0.',
    });
  }, [
    isCloudSession,
    isOnline,
    activeStoragePrefix,
    activeOfflineQueueKey,
    activeOutboxKey,
    currentUser,
    backendConfig.apiBaseUrl,
    showToast,
    setSales,
    setPayments,
    setDealerLoans,
    setSupplierPurchases,
    setSupplierPayments,
    setExpenses,
    setOwnerCapitalEntries,
    setMobileUnits,
    setProducts,
    setInventoryLocations,
    setDealers,
    setCategories,
    setBrands,
    setShelves,
    setStockMovements,
    setStockAdjustments,
    setNotifications,
    setDailyRegisters,
    setOfflineQueue,
    setSyncOutbox,
    setAuditLogs,
  ]);

  const loadStressTestData = useCallback(() => {
    if (isCloudSession) {
      showToast({
        type: 'warning',
        title: 'Unavailable in Cloud Workspace',
        description: 'Stress test fixture cannot be loaded into a live shop workspace.',
      });
      return;
    }
    const dataset = generateStressTestDataset(new Date());
    const auditEntry: AuditLog = {
      id: `aud-stress-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Updated',
      entityType: 'Settings',
      entityId: 'sys-stress-test',
      summary: `Loaded 1,000+ row stress test dataset (${dataset.summary.totalRecords.toLocaleString()} records).`,
    };

    try {
      localStorage.removeItem(`${STORAGE_KEY}_is_zero`);
      localStorage.setItem(`${STORAGE_KEY}_dealers`, JSON.stringify(dataset.dealers));
      localStorage.setItem(`${STORAGE_KEY}_categories`, JSON.stringify(dataset.categories));
      localStorage.setItem(`${STORAGE_KEY}_brands`, JSON.stringify(dataset.brands));
      localStorage.setItem(`${STORAGE_KEY}_shelves`, JSON.stringify(dataset.shelves));
      localStorage.setItem(`${STORAGE_KEY}_products`, JSON.stringify(dataset.products));
      localStorage.setItem(`${STORAGE_KEY}_inventory`, JSON.stringify(dataset.inventoryLocations));
      localStorage.setItem(`${STORAGE_KEY}_mobile_units`, JSON.stringify(dataset.mobileUnits));
      localStorage.setItem(`${STORAGE_KEY}_dealer_loans`, JSON.stringify(dataset.dealerLoans));
      localStorage.setItem(`${STORAGE_KEY}_supplier_purchases`, JSON.stringify([]));
      localStorage.setItem(`${STORAGE_KEY}_supplier_payments`, JSON.stringify([]));
      localStorage.setItem(`${STORAGE_KEY}_expenses`, JSON.stringify([]));
      localStorage.setItem(`${STORAGE_KEY}_owner_capital_entries`, JSON.stringify([]));
      localStorage.setItem(`${STORAGE_KEY}_daily_registers`, JSON.stringify([]));
      localStorage.setItem(`${STORAGE_KEY}_sales`, JSON.stringify(dataset.sales));
      localStorage.setItem(`${STORAGE_KEY}_payments`, JSON.stringify(dataset.payments));
      localStorage.setItem(`${STORAGE_KEY}_movements`, JSON.stringify([]));
      localStorage.setItem(`${STORAGE_KEY}_adjustments`, JSON.stringify([]));
      localStorage.setItem(`${STORAGE_KEY}_audit`, JSON.stringify([auditEntry]));
      localStorage.setItem(`${STORAGE_KEY}_notifications`, JSON.stringify([]));
      localStorage.setItem('munshi_sync_outbox_v1', JSON.stringify([]));
    } catch (e) {
      console.error('Storage error during loadStressTestData:', e);
    }

    setDealers(dataset.dealers);
    setCategories(dataset.categories);
    setBrands(dataset.brands);
    setShelves(dataset.shelves);
    setProducts(dataset.products);
    setInventoryLocations(dataset.inventoryLocations);
    setMobileUnits(dataset.mobileUnits);
    setDealerLoans(dataset.dealerLoans);
    setSupplierPurchases([]);
    setSupplierPayments([]);
    setExpenses([]);
    setOwnerCapitalEntries([]);
    setDailyRegisters([]);
    setSales(dataset.sales);
    setPayments(dataset.payments);
    setStockMovements([]);
    setStockAdjustments([]);
    setAuditLogs([auditEntry]);
    setNotifications([]);
    setOfflineQueue([]);
    setSyncOutbox([]);

    const report = verifyFinancialIntegrity({
      dealers: dataset.dealers,
      sales: dataset.sales,
      loans: dataset.dealerLoans,
      payments: dataset.payments,
      products: dataset.products,
      inventoryLocations: dataset.inventoryLocations,
      mobileUnits: dataset.mobileUnits,
    });

    showToast({
      type: report.isHealthy ? 'success' : 'warning',
      title: `Stress Test Loaded (${dataset.summary.totalRecords.toLocaleString()} Rows)`,
      description: `${dataset.summary.dealers} dealers, ${dataset.summary.products} products, ${dataset.summary.mobileUnits} IMEIs, ${dataset.summary.sales} bills · Integrity: ${report.isHealthy ? 'Verified (0 errors)' : `${report.issues.length} issue(s)`}.`,
    });
  }, [
    isCloudSession,
    currentUser,
    showToast,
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
    setOfflineQueue,
    setSyncOutbox,
  ]);

  return {
    seedDemoData,
    resetDataToZero,
    loadStressTestData,
    resetAllData: resetDataToZero,
  };
}
