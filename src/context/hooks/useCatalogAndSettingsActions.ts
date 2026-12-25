import { useCallback, useMemo } from 'react';
import type React from 'react';
import {
  AppNotification,
  AuditLog,
  BackendConnectionConfig,
  Brand,
  BusinessSettings,
  Category,
  CreditPolicySettings,
  Dealer,
  DealerLoan,
  InventoryLocation,
  MobileUnit,
  Payment,
  Product,
  Sale,
  Shelf,
  ShopSummary,
  StockAdjustment,
  StockMovement,
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  ToastMessage,
  User,
} from '../../types';
import type { FeatureKey } from '../../lib/featureFlags';
import { formatLocalDate, formatLocalTimestamp } from '../../lib/dateUtils';
import { isWalkInDealer } from '../../lib/customerHelpers';
import { normalizeBarcodeKey, normalizePhoneKey, normalizeSkuKey } from '../../lib/hardening';
import { computeWeightedAverageCost, roundPKR } from '../../lib/financialEngine';
import { sha256 } from '../../lib/utils';
import {
  generateIdempotencyKey,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  updateEmployeeApi,
} from '../../lib/apiAdapter';

interface UseCatalogAndSettingsActionsParams {
  currentUser: User;
  setCurrentUser: React.Dispatch<React.SetStateAction<User>>;
  isCloudSession: boolean;
  isOnline: boolean;
  backendConfig: BackendConnectionConfig;
  isFeatureEnabled?: (key: FeatureKey) => boolean;
  setActiveShop: React.Dispatch<React.SetStateAction<ShopSummary | null>>;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  logAudit: (
    actionVerb: AuditLog['actionVerb'],
    entityType: AuditLog['entityType'],
    entityId: string,
    summary: string,
    beforeState?: string,
    afterState?: string
  ) => void;
  enqueueOutboxOperation: (params: {
    idempotencyKey: string;
    entityType: SyncOutboxOperation['entityType'];
    action: SyncOutboxOperation['action'];
    summary: string;
    payload: Record<string, unknown>;
  }) => void;
  purgeLocalHistory: (tokens: Array<string | undefined | null>) => void;
  allUsers: User[];
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  dealers: Dealer[];
  dealersRef: React.MutableRefObject<Dealer[]>;
  setDealers: React.Dispatch<React.SetStateAction<Dealer[]>>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  brands: Brand[];
  setBrands: React.Dispatch<React.SetStateAction<Brand[]>>;
  shelves: Shelf[];
  setShelves: React.Dispatch<React.SetStateAction<Shelf[]>>;
  inventoryLocations: InventoryLocation[];
  setInventoryLocations: React.Dispatch<React.SetStateAction<InventoryLocation[]>>;
  mobileUnits: MobileUnit[];
  setMobileUnits: React.Dispatch<React.SetStateAction<MobileUnit[]>>;
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  setDealerLoans: React.Dispatch<React.SetStateAction<DealerLoan[]>>;
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  setSupplierPurchases: React.Dispatch<React.SetStateAction<SupplierPurchase[]>>;
  setSupplierPayments: React.Dispatch<React.SetStateAction<SupplierPayment[]>>;
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  setStockAdjustments: React.Dispatch<React.SetStateAction<StockAdjustment[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  setCreditPolicy: React.Dispatch<React.SetStateAction<CreditPolicySettings>>;
}

export function useCatalogAndSettingsActions(params: UseCatalogAndSettingsActionsParams) {
  const {
    currentUser,
    setCurrentUser,
    isCloudSession,
    isOnline,
    backendConfig,
    isFeatureEnabled,
    setActiveShop,
    showToast,
    logAudit,
    enqueueOutboxOperation,
    purgeLocalHistory,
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
  } = params;

  const { productStockMap, productShelvesMap } = useMemo(() => {
    const stockMap = new Map<string, number>();
    const shelvesMap = new Map<
      string,
      Array<{ shelfId: string; shelfNumber: string; quantity: number }>
    >();
    for (const loc of inventoryLocations) {
      const qty = loc.quantity || 0;
      stockMap.set(loc.productId, (stockMap.get(loc.productId) ?? 0) + qty);
      let list = shelvesMap.get(loc.productId);
      if (!list) {
        list = [];
        shelvesMap.set(loc.productId, list);
      }
      list.push({
        shelfId: loc.shelfId,
        shelfNumber: loc.shelfNumber,
        quantity: loc.quantity,
      });
    }
    return { productStockMap: stockMap, productShelvesMap: shelvesMap };
  }, [inventoryLocations]);

  const getProductStock = useCallback(
    (productId: string): number => productStockMap.get(productId) ?? 0,
    [productStockMap]
  );

  const getProductShelves = useCallback(
    (productId: string) => productShelvesMap.get(productId) ?? [],
    [productShelvesMap]
  );

  const lowStockProductsMemo = useMemo(() => {
    const alerts: Array<
      Product & {
        currentStock: number;
        deficit: number;
        urgency: 'out_of_stock' | 'critical' | 'low';
      }
    > = [];
    for (const p of products) {
      if (p.status !== 'active') continue;
      const currentStock = productStockMap.get(p.id) ?? 0;
      const minLevel = p.minStockLevel || 0;
      if (currentStock > minLevel) continue;
      const deficit = Math.max(0, minLevel - currentStock);
      let urgency: 'out_of_stock' | 'critical' | 'low' = 'low';
      if (currentStock === 0) {
        urgency = 'out_of_stock';
      } else if (currentStock <= minLevel * 0.5) {
        urgency = 'critical';
      }
      alerts.push({ ...p, currentStock, deficit, urgency });
    }
    alerts.sort((a, b) => {
      if (a.currentStock === 0 && b.currentStock > 0) return -1;
      if (b.currentStock === 0 && a.currentStock > 0) return 1;
      return b.deficit - a.deficit || a.currentStock - b.currentStock;
    });
    return alerts;
  }, [products, productStockMap]);

  const getLowStockProducts = useCallback(() => lowStockProductsMemo, [lowStockProductsMemo]);

  const moveStock = (req: {
    productId: string;
    fromShelfId: string;
    toShelfId: string;
    quantity: number;
    notes?: string;
  }) => {
    if (
      currentUser.role === 'sales_worker' &&
      !currentUser.permissionOverrides?.canAdjustInventory
    ) {
      return { success: false, error: 'Unauthorized: Moving stock requires Manager or Owner privileges.' };
    }
    const { productId, fromShelfId, toShelfId, quantity, notes } = req;
    if (quantity <= 0) return { success: false, error: 'Quantity must be greater than 0.' };
    if (fromShelfId === toShelfId) return { success: false, error: 'Source and destination shelf cannot be identical.' };

    const product = products.find((p) => p.id === productId);
    if (!product) return { success: false, error: 'Product not found.' };
    if (product.trackingType === 'serialized') {
      return {
        success: false,
        error: 'Serialized IMEI phones must be moved individually in Mobile Inventory to preserve IMEI-rack parity.',
      };
    }

    const fromShelf = shelves.find((s) => s.id === fromShelfId);
    const toShelf = shelves.find((s) => s.id === toShelfId);
    if (!fromShelf || !toShelf) return { success: false, error: 'Shelf not found.' };

    const fromLoc = inventoryLocations.find((l) => l.productId === productId && l.shelfId === fromShelfId);
    const available = fromLoc ? fromLoc.quantity : 0;
    if (available < quantity) {
      return { success: false, error: `Not enough stock on ${fromShelf.shelfNumber}. Available: ${available}, Moving: ${quantity}` };
    }

    const timestamp = formatLocalTimestamp(new Date());

    setInventoryLocations((prev) => {
      const updated = [...prev];
      const fIdx = updated.findIndex((l) => l.productId === productId && l.shelfId === fromShelfId);
      if (fIdx >= 0) {
        updated[fIdx] = { ...updated[fIdx], quantity: updated[fIdx].quantity - quantity };
      }
      const tIdx = updated.findIndex((l) => l.productId === productId && l.shelfId === toShelfId);
      if (tIdx >= 0) {
        updated[tIdx] = { ...updated[tIdx], quantity: updated[tIdx].quantity + quantity };
      } else {
        updated.push({
          id: `inv-${Date.now()}`,
          productId,
          shelfId: toShelfId,
          shelfNumber: toShelf.shelfNumber,
          quantity,
        });
      }
      return updated;
    });

    const newMovement: StockMovement = {
      id: `mov-${Date.now()}`,
      productId,
      productName: product.name,
      sku: product.sku,
      fromShelfId,
      fromShelfNumber: fromShelf.shelfNumber,
      toShelfId,
      toShelfNumber: toShelf.shelfNumber,
      quantity,
      performedById: currentUser.id,
      performedByName: currentUser.name,
      createdAt: timestamp,
      notes,
    };

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Moved',
      entityType: 'Inventory',
      entityId: product.sku,
      summary: `Moved ${quantity} units of ${product.name} from ${fromShelf.shelfNumber} to ${toShelf.shelfNumber}`,
    };

    setStockMovements((prev) => [newMovement, ...prev]);
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('mov'),
      entityType: 'stock',
      action: 'move',
      summary: `Moved ${quantity}x ${product.name} (${fromShelf.shelfNumber} -> ${toShelf.shelfNumber})`,
      payload: { productId, fromShelfId, toShelfId, quantity, notes },
    });

    showToast({
      type: 'success',
      title: 'Stock Moved Successfully',
      description: `${quantity}x ${product.name} transferred to ${toShelf.shelfNumber}`,
    });

    return { success: true };
  };

  const restockProduct = (req: {
    productId: string;
    shelfId: string;
    addedQuantity: number;
    unitCost?: number;
    sellingPrice?: number;
    notes?: string;
  }) => {
    if (
      currentUser.role === 'sales_worker' &&
      !currentUser.permissionOverrides?.canAdjustInventory
    ) {
      return { success: false, error: 'Unauthorized: Restocking requires Manager or Owner privileges.' };
    }
    const { productId, shelfId, addedQuantity, unitCost, sellingPrice, notes } = req;
    const cleanQty = Math.floor(Number(addedQuantity) || 0);
    if (cleanQty <= 0) {
      return { success: false, error: 'Please enter a stock quantity greater than 0.' };
    }

    const racksEnabled = isFeatureEnabled ? isFeatureEnabled('inventory.racks_shelves') : true;
    const product = products.find((p) => p.id === productId);
    const existingLoc = inventoryLocations.find((l) => l.productId === productId);
    const matchedShelf =
      shelves.find((s) => s.id === shelfId) ||
      (!racksEnabled && existingLoc ? shelves.find((s) => s.id === existingLoc.shelfId) : undefined) ||
      (!racksEnabled ? shelves[0] : undefined);
    const resolvedShelf =
      matchedShelf ||
      (!racksEnabled
        ? { id: existingLoc?.shelfId || '', shelfNumber: existingLoc?.shelfNumber || 'SH-01' }
        : undefined);
    if (!product || !resolvedShelf) {
      return { success: false, error: 'Product or rack not found.' };
    }
    const resolvedShelfId = resolvedShelf.id;
    const resolvedShelfNumber = resolvedShelf.shelfNumber;
    if (product.trackingType === 'serialized') {
      return {
        success: false,
        error: 'Serialized IMEI phones must be restocked via Mobile Lot Scan with unique IMEIs.',
      };
    }

    const totalExistingQty = inventoryLocations
      .filter((l) => l.productId === productId)
      .reduce((sum, l) => sum + Math.max(0, l.quantity), 0);
    const currentLoc = inventoryLocations.find((l) => l.productId === productId && l.shelfId === resolvedShelfId);
    const previousQuantity = currentLoc ? currentLoc.quantity : 0;
    const newQuantity = previousQuantity + cleanQty;
    const timestamp = formatLocalTimestamp(new Date());

    const hasUnitCost = unitCost !== undefined && Number.isFinite(unitCost) && unitCost >= 0;
    const hasSellingPrice =
      sellingPrice !== undefined && Number.isFinite(sellingPrice) && sellingPrice >= 0;
    const nextPurchaseCost = hasUnitCost
      ? computeWeightedAverageCost({
          existingQuantity: totalExistingQty,
          existingUnitCost: product.purchaseCost,
          addedQuantity: cleanQty,
          newUnitCost: unitCost,
        })
      : product.purchaseCost;
    const nextSellingPrice = hasSellingPrice ? roundPKR(sellingPrice) : product.sellingPrice;

    if (nextPurchaseCost !== product.purchaseCost || nextSellingPrice !== product.sellingPrice) {
      const dateOnly = formatLocalDate(new Date());
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                purchaseCost: nextPurchaseCost,
                sellingPrice: nextSellingPrice,
                updatedAt: dateOnly,
              }
            : p
        )
      );
    }

    setInventoryLocations((prev) => {
      const idx = prev.findIndex((l) => l.productId === productId && l.shelfId === resolvedShelfId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: newQuantity };
        return next;
      }
      return [
        ...prev,
        {
          id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId,
          shelfId: resolvedShelfId,
          shelfNumber: resolvedShelfNumber,
          quantity: newQuantity,
        },
      ];
    });

    const costSummary =
      hasUnitCost && nextPurchaseCost !== product.purchaseCost
        ? ` · Avg Cost: Rs. ${product.purchaseCost.toLocaleString()} -> Rs. ${nextPurchaseCost.toLocaleString()}`
        : '';

    const newAdjustment: StockAdjustment = {
      id: `adj-${Date.now()}`,
      productId,
      productName: product.name,
      sku: product.sku,
      shelfId: resolvedShelfId,
      shelfNumber: resolvedShelfNumber,
      previousQuantity,
      newQuantity,
      difference: cleanQty,
      reason: 'Other',
      performedById: currentUser.id,
      performedByName: currentUser.name,
      createdAt: timestamp,
      approvalStatus: 'approved',
      approvedBy: currentUser.name,
      notes: `${notes?.trim() || `Quick restock (+${cleanQty} pcs added to ${resolvedShelfNumber})`}${costSummary}`,
    };

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Adjusted',
      entityType: 'Inventory',
      entityId: product.sku,
      summary: `Restocked +${cleanQty} pcs of ${product.name} on ${resolvedShelfNumber} (${previousQuantity} → ${newQuantity})${costSummary}`,
      beforeState: `${previousQuantity} pcs${costSummary ? ` · Cost Rs. ${product.purchaseCost.toLocaleString()}` : ''}`,
      afterState: `${newQuantity} pcs${costSummary ? ` · Avg Cost Rs. ${nextPurchaseCost.toLocaleString()}` : ''}`,
    };

    setStockAdjustments((prev) => [newAdjustment, ...prev]);
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('restock'),
      entityType: 'stock',
      action: 'restock',
      summary: `Restocked +${cleanQty} ${product.name} on ${resolvedShelfNumber}`,
      payload: {
        productId,
        shelfId: resolvedShelfId,
        addedQuantity: cleanQty,
        ...(hasUnitCost ? { unitCost: roundPKR(unitCost) } : {}),
        ...(hasSellingPrice ? { sellingPrice: nextSellingPrice } : {}),
        notes,
      },
    });

    showToast({
      type: 'success',
      title: `Added +${cleanQty} Stock`,
      description: `${product.name} on ${resolvedShelfNumber} is now ${newQuantity} pcs.${costSummary}`,
    });

    return { success: true, newQuantity, purchaseCost: nextPurchaseCost };
  };

  const adjustStock = (req: {
    productId: string;
    shelfId: string;
    newQuantity: number;
    reason: StockAdjustment['reason'];
    notes?: string;
  }) => {
    if (
      currentUser.role === 'sales_worker' ||
      (!currentUser.permissionOverrides?.canAdjustInventory && currentUser.role !== 'owner')
    ) {
      showToast({
        type: 'error',
        title: 'Unauthorized Action',
        description: 'Stock adjustments require Manager or Owner privileges.',
      });
      return { success: false, error: 'Unauthorized: Stock adjustments require Manager or Owner privileges.' };
    }

    const racksEnabled = isFeatureEnabled ? isFeatureEnabled('inventory.racks_shelves') : true;
    const { productId, shelfId, newQuantity, reason, notes } = req;
    const product = products.find((p) => p.id === productId);
    const existingLoc = inventoryLocations.find((l) => l.productId === productId);
    const matchedShelf =
      shelves.find((s) => s.id === shelfId) ||
      (!racksEnabled && existingLoc ? shelves.find((s) => s.id === existingLoc.shelfId) : undefined) ||
      (!racksEnabled ? shelves[0] : undefined);
    const resolvedShelf =
      matchedShelf ||
      (!racksEnabled
        ? { id: existingLoc?.shelfId || '', shelfNumber: existingLoc?.shelfNumber || 'SH-01' }
        : undefined);
    if (!product || !resolvedShelf) return { success: false, error: 'Product or shelf not found.' };
    const resolvedShelfId = resolvedShelf.id;
    const resolvedShelfNumber = resolvedShelf.shelfNumber;
    if (product.trackingType === 'serialized') {
      return {
        success: false,
        error: 'Serialized IMEI phones cannot be bulk-adjusted. Update individual IMEI units instead.',
      };
    }

    const currentLoc = inventoryLocations.find((l) => l.productId === productId && l.shelfId === resolvedShelfId);
    const previousQuantity = currentLoc ? currentLoc.quantity : 0;
    const difference = newQuantity - previousQuantity;

    if (difference === 0) {
      return { success: false, error: 'New quantity is equal to current system stock; no adjustment needed.' };
    }

    const timestamp = formatLocalTimestamp(new Date());

    setInventoryLocations((prev) => {
      const updated = [...prev];
      const idx = updated.findIndex((l) => l.productId === productId && l.shelfId === resolvedShelfId);
      if (idx >= 0) {
        updated[idx] = { ...updated[idx], quantity: newQuantity };
      } else {
        updated.push({
          id: `inv-${Date.now()}`,
          productId,
          shelfId: resolvedShelfId,
          shelfNumber: resolvedShelfNumber,
          quantity: newQuantity,
        });
      }
      return updated;
    });

    const newAdjustment: StockAdjustment = {
      id: `adj-${Date.now()}`,
      productId,
      productName: product.name,
      sku: product.sku,
      shelfId: resolvedShelfId,
      shelfNumber: resolvedShelfNumber,
      previousQuantity,
      newQuantity,
      difference,
      reason,
      performedById: currentUser.id,
      performedByName: currentUser.name,
      createdAt: timestamp,
      approvalStatus: 'approved',
      approvedBy: currentUser.name,
      notes,
    };

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Adjusted',
      entityType: 'Inventory',
      entityId: product.sku,
      summary: `Adjusted stock for ${product.name} on ${resolvedShelfNumber}: ${previousQuantity} → ${newQuantity} (${
        difference > 0 ? '+' : ''
      }${difference}, Reason: ${reason})`,
      beforeState: `Quantity: ${previousQuantity}`,
      afterState: `Quantity: ${newQuantity}`,
    };

    setStockAdjustments((prev) => [newAdjustment, ...prev]);
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('adj'),
      entityType: 'stock',
      action: 'adjust',
      summary: `Adjusted ${product.name} on ${resolvedShelfNumber} to ${newQuantity}`,
      payload: { productId, shelfId: resolvedShelfId, newQuantity, reason, notes },
    });

    showToast({
      type: 'info',
      title: 'Stock Adjustment Logged',
      description: `${product.name} on ${resolvedShelfNumber} set to ${newQuantity} (${
        difference > 0 ? '+' : ''
      }${difference})`,
    });

    return { success: true };
  };

  const addDealer = (dealerData: Omit<Dealer, 'id' | 'createdAt'>) => {
    if (currentUser.role === 'sales_worker' && Number(dealerData.creditLimit || 0) > 0) {
      const msg = 'Unauthorized: Sales workers cannot set a credit limit on dealers.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }

    const phoneKey = normalizePhoneKey(dealerData.phone);
    if (phoneKey) {
      const duplicate = dealers.find(
        (d) => !isWalkInDealer(d) && normalizePhoneKey(d.phone) === phoneKey
      );
      if (duplicate) {
        const msg = `Phone number already registered to dealer "${duplicate.businessName}".`;
        showToast({ type: 'error', title: 'Duplicate Phone Blocked', description: msg });
        return { success: false, error: msg };
      }
    }

    const id = `dlr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const newDealer: Dealer = {
      ...dealerData,
      accountType: dealerData.accountType || 'customer',
      id,
      createdAt: new Date().toISOString().substring(0, 10),
    };
    dealersRef.current = [newDealer, ...dealersRef.current];
    setDealers((prev) => [newDealer, ...prev]);

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Created',
      entityType: 'Dealer',
      entityId: id,
      summary: `Added new dealer: ${dealerData.businessName} (${dealerData.city})`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('dlr'),
      entityType: 'dealer',
      action: 'create',
      summary: `Added dealer ${dealerData.businessName}`,
      payload: newDealer as unknown as Record<string, unknown>,
    });

    showToast({
      type: 'success',
      title: 'Dealer Registered',
      description: `${dealerData.businessName} has been added.`,
    });

    return { success: true, dealer: newDealer };
  };

  const updateDealer = (id: string, dealerData: Partial<Dealer>) => {
    if (currentUser.role === 'sales_worker') {
      const msg = 'Unauthorized: Editing dealer accounts requires Manager or Owner privileges.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }

    if (dealerData.phone !== undefined) {
      const phoneKey = normalizePhoneKey(dealerData.phone);
      if (phoneKey) {
        const duplicate = dealers.find(
          (d) => d.id !== id && !isWalkInDealer(d) && normalizePhoneKey(d.phone) === phoneKey
        );
        if (duplicate) {
          const msg = `Phone number already belongs to dealer "${duplicate.businessName}".`;
          showToast({ type: 'error', title: 'Duplicate Phone Blocked', description: msg });
          return { success: false, error: msg };
        }
      }
    }

    setDealers((prev) => prev.map((d) => (d.id === id ? { ...d, ...dealerData } : d)));
    if (dealerData.businessName) {
      const nextName = dealerData.businessName.trim();
      setSales((prev) => prev.map((s) => (s.dealerId === id ? { ...s, dealerName: nextName } : s)));
      setDealerLoans((prev) => prev.map((l) => (l.dealerId === id ? { ...l, dealerName: nextName } : l)));
      setPayments((prev) => prev.map((p) => (p.dealerId === id ? { ...p, dealerName: nextName } : p)));
      setSupplierPurchases((prev) => prev.map((p) => (p.dealerId === id ? { ...p, dealerName: nextName } : p)));
      setSupplierPayments((prev) => prev.map((p) => (p.dealerId === id ? { ...p, dealerName: nextName } : p)));
    }
    const target = dealers.find((d) => d.id === id);
    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Updated',
      entityType: 'Dealer',
      entityId: id,
      summary: `Updated dealer details for ${target?.businessName || id}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('dlr_upd'),
      entityType: 'dealer',
      action: 'update',
      summary: `Updated dealer ${target?.businessName || id}`,
      payload: { id, updates: dealerData },
    });
    showToast({ type: 'success', title: 'Dealer Updated', description: 'Information saved successfully.' });
    return { success: true };
  };

  const addProduct = (
    productData: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
    initialLocations?: { shelfId: string; quantity: number }[]
  ) => {
    if (currentUser.role === 'sales_worker') {
      showToast({
        type: 'error',
        title: 'Access Denied',
        description: 'Sales workers cannot add items to the product catalog.',
      });
      return { success: false, error: 'Unauthorized: Product catalog modifications are restricted to Managers & Owners.' };
    }

    const skuKey = normalizeSkuKey(productData.sku);
    if (skuKey) {
      const dupSku = products.find((p) => normalizeSkuKey(p.sku) === skuKey);
      if (dupSku) {
        const msg = `SKU "${productData.sku}" already exists on product "${dupSku.name}".`;
        showToast({ type: 'error', title: 'Duplicate SKU Blocked', description: msg });
        return { success: false, error: msg };
      }
    }

    const barcodeKey = normalizeBarcodeKey(productData.barcode);
    if (barcodeKey) {
      const dupBarcode = products.find((p) => normalizeBarcodeKey(p.barcode) === barcodeKey);
      if (dupBarcode) {
        const msg = `Barcode "${productData.barcode}" already belongs to "${dupBarcode.name}".`;
        showToast({ type: 'error', title: 'Duplicate Barcode Blocked', description: msg });
        return { success: false, error: msg };
      }
    }

    const id = `prd-${Date.now()}`;
    const date = formatLocalDate(new Date());
    const newProduct: Product = { ...productData, id, createdAt: date, updatedAt: date };
    setProducts((prev) => [newProduct, ...prev]);

    const safeInitialLocations =
      newProduct.trackingType === 'serialized' ? undefined : initialLocations;

    if (safeInitialLocations && safeInitialLocations.length > 0) {
      const newLocs: InventoryLocation[] = safeInitialLocations.map((loc, i) => {
        const sh = shelves.find((s) => s.id === loc.shelfId);
        return {
          id: `inv-${Date.now()}-${i}`,
          productId: id,
          shelfId: loc.shelfId,
          shelfNumber: sh?.shelfNumber || 'Shelf 01',
          quantity: loc.quantity,
        };
      });
      setInventoryLocations((prev) => [...newLocs, ...prev]);
    }

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Created',
      entityType: 'Product',
      entityId: id,
      summary: `Added new product: ${productData.name} (SKU: ${productData.sku})`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('prd'),
      entityType: 'product',
      action: 'create',
      summary: `Created product ${productData.name} (${productData.sku})`,
      payload: { ...newProduct, initialLocations: safeInitialLocations },
    });

    showToast({ type: 'success', title: 'Product Created', description: `${productData.name} added to catalog.` });
    return { success: true, product: newProduct };
  };

  const updateProduct = (
    id: string,
    productData: Partial<Product>,
    updatedLocations?: { shelfId: string; quantity: number }[]
  ) => {
    if (currentUser.role === 'sales_worker') {
      showToast({
        type: 'error',
        title: 'Access Denied',
        description: 'Sales workers cannot modify items in the product catalog.',
      });
      return { success: false, error: 'Unauthorized: Product catalog modifications are restricted to Managers & Owners.' };
    }

    if (productData.sku !== undefined) {
      const skuKey = normalizeSkuKey(productData.sku);
      if (skuKey) {
        const dupSku = products.find((p) => p.id !== id && normalizeSkuKey(p.sku) === skuKey);
        if (dupSku) {
          const msg = `SKU "${productData.sku}" already exists on product "${dupSku.name}".`;
          showToast({ type: 'error', title: 'Duplicate SKU Blocked', description: msg });
          return { success: false, error: msg };
        }
      }
    }

    if (productData.barcode !== undefined) {
      const barcodeKey = normalizeBarcodeKey(productData.barcode);
      if (barcodeKey) {
        const dupBarcode = products.find((p) => p.id !== id && normalizeBarcodeKey(p.barcode) === barcodeKey);
        if (dupBarcode) {
          const msg = `Barcode "${productData.barcode}" already belongs to "${dupBarcode.name}".`;
          showToast({ type: 'error', title: 'Duplicate Barcode Blocked', description: msg });
          return { success: false, error: msg };
        }
      }
    }

    const targetProduct = products.find((p) => p.id === id);

    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...productData, updatedAt: formatLocalDate(new Date()) } : p))
    );

    if (updatedLocations && targetProduct?.trackingType !== 'serialized') {
      const validLocs = updatedLocations.filter((l) => l.shelfId && l.quantity >= 0);
      setInventoryLocations((prev) => {
        const otherLocations = prev.filter((l) => l.productId !== id);
        const nextLocs: InventoryLocation[] = validLocs.map((loc, i) => {
          const sh = shelves.find((s) => s.id === loc.shelfId);
          return {
            id: `inv-${id}-${loc.shelfId}-${i}`,
            productId: id,
            shelfId: loc.shelfId,
            shelfNumber: sh?.shelfNumber || 'Shelf 01',
            quantity: loc.quantity,
          };
        });
        return [...nextLocs, ...otherLocations];
      });
    }

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('prd_upd'),
      entityType: 'product',
      action: 'update',
      summary: `Updated product ${productData.name || id}`,
      payload: { id, updates: productData, initialLocations: updatedLocations },
    });
    showToast({ type: 'success', title: 'Product Updated', description: 'Changes have been saved.' });
    return { success: true };
  };

  const addCategory = (categoryData: Omit<Category, 'id'>) => {
    if (currentUser.role === 'sales_worker') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Sales workers cannot create product categories.' });
      return { success: false, error: 'Unauthorized: Category creation requires Manager or Owner privileges.' };
    }
    const nameKey = categoryData.name.trim().toLowerCase();
    if (categories.some((c) => c.name.trim().toLowerCase() === nameKey)) {
      const msg = `Category "${categoryData.name.trim()}" already exists.`;
      showToast({ type: 'error', title: 'Duplicate Category Blocked', description: msg });
      return { success: false, error: msg };
    }
    const id = `cat-${Date.now()}`;
    const newCat: Category = { ...categoryData, id };
    setCategories((prev) => [...prev, newCat]);
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('cat'),
      entityType: 'category',
      action: 'create',
      summary: `Created category ${newCat.name}`,
      payload: newCat as unknown as Record<string, unknown>,
    });
    showToast({ type: 'success', title: 'Category Created', description: newCat.name });
    return { success: true, category: newCat };
  };

  const updateCategory = (id: string, data: Partial<Category>) => {
    if (currentUser.role === 'sales_worker') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Sales workers cannot modify product categories.' });
      return { success: false, error: 'Unauthorized: Category editing requires Manager or Owner privileges.' };
    }
    if (data.name !== undefined) {
      const nameKey = data.name.trim().toLowerCase();
      if (categories.some((c) => c.id !== id && c.name.trim().toLowerCase() === nameKey)) {
        const msg = `Category "${data.name.trim()}" already exists.`;
        showToast({ type: 'error', title: 'Duplicate Category Blocked', description: msg });
        return { success: false, error: msg };
      }
    }
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...data } : c)));
    if (data.name) {
      const cleanName = data.name.trim();
      setProducts((prev) => prev.map((p) => (p.categoryId === id ? { ...p, categoryName: cleanName } : p)));
    }
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('cat_upd'),
      entityType: 'category',
      action: 'update',
      summary: `Updated category ${data.name || id}`,
      payload: { id, updates: data },
    });
    showToast({ type: 'success', title: 'Category Updated' });
    return { success: true };
  };

  const addBrand = (brandData: Omit<Brand, 'id'>) => {
    if (currentUser.role === 'sales_worker') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Sales workers cannot create product brands.' });
      return { success: false, error: 'Unauthorized: Brand creation requires Manager or Owner privileges.' };
    }
    const nameKey = brandData.name.trim().toLowerCase();
    if (brands.some((b) => b.name.trim().toLowerCase() === nameKey)) {
      const msg = `Brand "${brandData.name.trim()}" already exists.`;
      showToast({ type: 'error', title: 'Duplicate Brand Blocked', description: msg });
      return { success: false, error: msg };
    }
    const id = `brd-${Date.now()}`;
    const newBrand: Brand = { ...brandData, id };
    setBrands((prev) => [...prev, newBrand]);
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('brd'),
      entityType: 'brand',
      action: 'create',
      summary: `Created brand ${newBrand.name}`,
      payload: newBrand as unknown as Record<string, unknown>,
    });
    showToast({ type: 'success', title: 'Brand Created', description: newBrand.name });
    return { success: true, brand: newBrand };
  };

  const updateBrand = (id: string, data: Partial<Brand>) => {
    if (currentUser.role === 'sales_worker') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Sales workers cannot modify product brands.' });
      return { success: false, error: 'Unauthorized: Brand editing requires Manager or Owner privileges.' };
    }
    if (data.name !== undefined) {
      const nameKey = data.name.trim().toLowerCase();
      if (brands.some((b) => b.id !== id && b.name.trim().toLowerCase() === nameKey)) {
        const msg = `Brand "${data.name.trim()}" already exists.`;
        showToast({ type: 'error', title: 'Duplicate Brand Blocked', description: msg });
        return { success: false, error: msg };
      }
    }
    setBrands((prev) => prev.map((b) => (b.id === id ? { ...b, ...data } : b)));
    if (data.name) {
      const cleanName = data.name.trim();
      setProducts((prev) => prev.map((p) => (p.brandId === id ? { ...p, brandName: cleanName } : p)));
    }
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('brd_upd'),
      entityType: 'brand',
      action: 'update',
      summary: `Updated brand ${data.name || id}`,
      payload: { id, updates: data },
    });
    showToast({ type: 'success', title: 'Brand Updated' });
    return { success: true };
  };

  const addShelf = (shelfData: Omit<Shelf, 'id'>) => {
    if (currentUser.role === 'sales_worker') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Sales workers cannot configure shelves.' });
      return { success: false, error: 'Unauthorized: Shelf creation requires Manager or Owner privileges.' };
    }
    const shelfKey = shelfData.shelfNumber.trim().toLowerCase();
    if (shelves.some((s) => s.shelfNumber.trim().toLowerCase() === shelfKey)) {
      const msg = `Shelf "${shelfData.shelfNumber.trim()}" already exists.`;
      showToast({ type: 'error', title: 'Duplicate Shelf Blocked', description: msg });
      return { success: false, error: msg };
    }
    const id = `shf-${Date.now()}`;
    const newShelf: Shelf = { ...shelfData, id };
    setShelves((prev) => [...prev, newShelf]);
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('shf'),
      entityType: 'shelf',
      action: 'create',
      summary: `Created shelf ${newShelf.shelfNumber}`,
      payload: newShelf as unknown as Record<string, unknown>,
    });
    showToast({ type: 'success', title: 'Shelf Added', description: `${newShelf.shelfNumber} - ${newShelf.name}` });
    return { success: true, shelf: newShelf };
  };

  const updateShelf = (id: string, data: Partial<Shelf>) => {
    if (currentUser.role === 'sales_worker') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Sales workers cannot modify shelves.' });
      return { success: false, error: 'Unauthorized: Shelf editing requires Manager or Owner privileges.' };
    }
    const existing = shelves.find((s) => s.id === id);
    if (!existing) return { success: false, error: 'Shelf not found.' };

    const cleanedNumber = data.shelfNumber !== undefined ? data.shelfNumber.trim() : undefined;
    const cleanedName = data.name !== undefined ? data.name.trim() : undefined;
    const cleanedDesc = data.description !== undefined ? data.description.trim() : undefined;

    if (cleanedNumber !== undefined) {
      if (!cleanedNumber) {
        const msg = 'Shelf code cannot be empty.';
        showToast({ type: 'error', title: 'Invalid Shelf Code', description: msg });
        return { success: false, error: msg };
      }
      const shelfKey = cleanedNumber.toLowerCase();
      if (shelves.some((s) => s.id !== id && s.shelfNumber.trim().toLowerCase() === shelfKey)) {
        const msg = `Shelf "${cleanedNumber}" already exists.`;
        showToast({ type: 'error', title: 'Duplicate Shelf Blocked', description: msg });
        return { success: false, error: msg };
      }
    }

    const patch: Partial<Shelf> = {
      ...(cleanedNumber !== undefined ? { shelfNumber: cleanedNumber } : {}),
      ...(cleanedName !== undefined ? { name: cleanedName || cleanedNumber || existing.name } : {}),
      ...(cleanedDesc !== undefined ? { description: cleanedDesc } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
    };

    setShelves((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    if (cleanedNumber && cleanedNumber !== existing.shelfNumber) {
      setInventoryLocations((prev) =>
        prev.map((l) => (l.shelfId === id ? { ...l, shelfNumber: cleanedNumber } : l))
      );
      setMobileUnits((prev) =>
        prev.map((u) => (u.shelfId === id ? { ...u, shelfNumber: cleanedNumber } : u))
      );
    }
    logAudit(
      'Updated',
      'Shelf',
      id,
      `Updated shelf ${patch.shelfNumber || existing.shelfNumber} (${patch.name || existing.name})`
    );
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('shf_upd'),
      entityType: 'shelf',
      action: 'update',
      summary: `Updated shelf ${patch.shelfNumber || existing.shelfNumber}`,
      payload: { id, updates: patch },
    });
    showToast({ type: 'success', title: 'Shelf Updated', description: `${patch.shelfNumber || existing.shelfNumber} saved.` });
    return { success: true };
  };

  const deleteShelf = (id: string) => {
    if (
      currentUser.role === 'sales_worker' &&
      !currentUser.permissionOverrides?.canAdjustInventory &&
      !currentUser.permissionOverrides?.canDeleteOrReverse
    ) {
      showToast({ type: 'error', title: 'Access Denied', description: 'Sales workers cannot delete shelves.' });
      return { success: false, error: 'Unauthorized: Shelf deletion requires Manager or Owner privileges.' };
    }
    const target = shelves.find((s) => s.id === id);
    if (!target) return { success: false, error: 'Shelf not found.' };

    if (shelves.length <= 1) {
      const msg = 'At least one shelf is required for your shop.';
      showToast({ type: 'error', title: 'Cannot Delete Last Shelf', description: msg });
      return { success: false, error: msg };
    }

    const shelfMobiles = mobileUnits.filter((u) => u.shelfId === id);
    const tokens = [
      target.id,
      target.shelfNumber,
      target.name,
      ...shelfMobiles.flatMap((u) => [u.id, u.imei]),
    ];

    setShelves((prev) => prev.filter((s) => s.id !== id));
    setInventoryLocations((prev) => prev.filter((l) => l.shelfId !== id));
    setMobileUnits((prev) => prev.filter((u) => u.shelfId !== id));
    setStockMovements((prev) => prev.filter((m) => m.fromShelfId !== id && m.toShelfId !== id));
    setStockAdjustments((prev) => prev.filter((a) => a.shelfId !== id));
    purgeLocalHistory(tokens);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('shf_del'),
      entityType: 'shelf',
      action: 'delete',
      summary: `Deleted shelf ${target.shelfNumber}`,
      payload: { id },
    });
    showToast({ type: 'success', title: 'Shelf Deleted', description: `${target.shelfNumber} and its history were removed.` });
    return { success: true };
  };

  const addEmployee = (employeeData: Omit<User, 'id' | 'joinedDate'>) => {
    if (currentUser.role !== 'owner' && currentUser.role !== 'manager') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Only Store Owner or Manager can manage employee records.' });
      return { success: false, error: 'Unauthorized: Only Store Owner or Manager can manage employee records.' };
    }
    if (employeeData.role === 'owner' && currentUser.role !== 'owner') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Only the Store Owner can assign Owner role.' });
      return { success: false, error: 'Unauthorized: Cannot grant Owner privileges without Owner authorization.' };
    }
    const id = `usr-${Date.now()}`;
    const passwordHash = employeeData.password ? sha256(employeeData.password) : sha256('sales123');
    const newUser: User = {
      ...employeeData,
      id,
      password: passwordHash,
      joinedDate: new Date().toISOString().substring(0, 10),
    };
    setAllUsers((prev) => [...prev, newUser]);
    showToast({ type: 'success', title: 'Employee Added', description: newUser.name });
    return { success: true, user: newUser };
  };

  const updateEmployee = (id: string, data: Partial<User>) => {
    if (currentUser.role !== 'owner' && currentUser.role !== 'manager') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Only Store Owner or Manager can modify employee records.' });
      return { success: false, error: 'Unauthorized: Only Store Owner or Manager can modify employee records.' };
    }
    if (data.role === 'owner' && currentUser.role !== 'owner') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Only the Store Owner can assign Owner role.' });
      return { success: false, error: 'Unauthorized: Cannot grant Owner privileges without Owner authorization.' };
    }
    const rawPassword = data.password ? data.password.trim() : undefined;
    const sanitizedData = { ...data };
    if (sanitizedData.password) {
      sanitizedData.password = sha256(sanitizedData.password);
    }
    setAllUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...sanitizedData } : u)));
    if (currentUser.id === id) {
      setCurrentUser((prev) => ({ ...prev, ...sanitizedData }));
    }
    if (isCloudSession && isOnline) {
      void updateEmployeeApi(
        id,
        {
          ...sanitizedData,
          ...(rawPassword ? { password: rawPassword } : {}),
        },
        backendConfig.apiBaseUrl
      );
    }
    showToast({ type: 'success', title: 'Employee Record Updated' });
    return { success: true };
  };

  const updateBusinessSettings = (settings: Partial<BusinessSettings>) => {
    if (currentUser.role !== 'owner') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Only the Store Owner can modify store profile & settings.' });
      return;
    }
    setBusinessSettings((prev) => ({ ...prev, ...settings }));
    if ('logoUrl' in settings || 'businessName' in settings) {
      setActiveShop((prev) =>
        prev
          ? {
              ...prev,
              ...('logoUrl' in settings ? { logoUrl: settings.logoUrl || null } : {}),
              ...(settings.businessName ? { shopName: settings.businessName } : {}),
            }
          : prev
      );
    }
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('biz_set'),
      entityType: 'settings',
      action: 'update',
      summary: 'Updated business profile settings',
      payload: {
        section: 'business',
        settings: {
          ...settings,
          ...('logoUrl' in settings ? { logoUrl: settings.logoUrl || null } : {}),
        },
      },
    });
    showToast({ type: 'success', title: 'Business Profile Saved' });
  };

  const updateCreditPolicy = (settings: Partial<CreditPolicySettings>) => {
    if (currentUser.role !== 'owner') {
      showToast({ type: 'error', title: 'Access Denied', description: 'Only the Store Owner can modify store credit policies.' });
      return;
    }
    setCreditPolicy((prev) => ({ ...prev, ...settings }));
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('cred_set'),
      entityType: 'settings',
      action: 'update',
      summary: 'Updated credit policy settings',
      payload: { section: 'credit', settings },
    });
    showToast({ type: 'success', title: 'Credit Policy Saved' });
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (isCloudSession && isOnline) {
      void markNotificationReadApi(id, backendConfig.apiBaseUrl);
    }
  };

  const markAllNotificationsAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (isCloudSession && isOnline) {
      void markAllNotificationsReadApi(backendConfig.apiBaseUrl);
    }
    showToast({ type: 'info', title: 'All Notifications Marked Read' });
  };

  return {
    getProductStock,
    getProductShelves,
    getLowStockProducts,
    moveStock,
    restockProduct,
    adjustStock,
    addDealer,
    updateDealer,
    addProduct,
    updateProduct,
    addCategory,
    updateCategory,
    addBrand,
    updateBrand,
    addShelf,
    updateShelf,
    deleteShelf,
    addEmployee,
    updateEmployee,
    updateBusinessSettings,
    updateCreditPolicy,
    markNotificationAsRead,
    markAllNotificationsAsRead,
  };
}
