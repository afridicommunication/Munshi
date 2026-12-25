import { useCallback, useMemo } from 'react';
import type React from 'react';
import {
  AppNotification,
  AuditLog,
  BackendConnectionConfig,
  ClosedShiftPostingMode,
  CreditPolicySettings,
  DailyRegister,
  Dealer,
  DealerLoan,
  InventoryLocation,
  LedgerEntry,
  MobileUnit,
  OfflineQueuedSale,
  Payment,
  Product,
  Sale,
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  ToastMessage,
  User,
} from '../../types';
import { formatLocalTimestamp } from '../../lib/dateUtils';
import { formatSaleBuyerLabel, isWalkInDealer } from '../../lib/customerHelpers';
import { nextSequentialDocNumber } from '../../lib/outboxHelpers';
import {
  adjustPaymentBreakdownToAppliedAmount,
  applyPaymentReversalToSales,
  computeDealerBalance,
  computeDealerLedger,
  computeDealerPayableBalance,
  computeDealerTotalLoans,
  computeDealerTotalPaid,
  computeDealerTotalPaidToShop,
  computeDealerTotalSales,
  computeDealerTotalTakenFromShop,
  computeSupplierPayableLedger,
  formatPaymentBreakdownDetail,
  getCashPortionFromPayment,
  normalizePaymentBreakdown,
  resolveEffectivePaymentSelection,
  roundPKR,
  sumPaymentBreakdown,
} from '../../lib/financialEngine';
import {
  canUserReverseOrDeleteTransactions,
  computeAuthoritativeSaleTotals,
} from '../../lib/hardening';
import {
  generateIdempotencyKey,
  returnSaleItemsApi,
  updatePaymentMethodApi,
  updateSalePaymentMethodApi,
} from '../../lib/apiAdapter';
import { invalidateAllQueries } from '../../store/useQueryCacheStore';
import { idbSaveInstantSale } from '../../lib/indexedDb';
import { playAppleSound } from '../../lib/soundEngine';

interface UseSalesAndDealerActionsParams {
  currentUser: User;
  isCloudSession: boolean;
  isOnline: boolean;
  activeStoragePrefix: string;
  backendConfig: BackendConnectionConfig;
  creditPolicy: CreditPolicySettings;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  logAudit: (
    actionVerb: AuditLog['actionVerb'],
    entityType: AuditLog['entityType'],
    entityId: string,
    summary: string,
    beforeState?: string,
    afterState?: string
  ) => void;
  resolveTransactionTimestamp: (
    requestedTimestamp?: string,
    closedShiftMode?: ClosedShiftPostingMode
  ) => { ok: boolean; timestamp?: string; error?: string };
  enqueueOutboxOperation: (params: {
    idempotencyKey: string;
    entityType: SyncOutboxOperation['entityType'];
    action: SyncOutboxOperation['action'];
    summary: string;
    payload: Record<string, unknown>;
  }) => void;
  dealers: Dealer[];
  sales: Sale[];
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  payments: Payment[];
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  dealerLoans: DealerLoan[];
  setDealerLoans: React.Dispatch<React.SetStateAction<DealerLoan[]>>;
  supplierPurchases: SupplierPurchase[];
  supplierPayments: SupplierPayment[];
  products: Product[];
  mobileUnits: MobileUnit[];
  setMobileUnits: React.Dispatch<React.SetStateAction<MobileUnit[]>>;
  inventoryLocations: InventoryLocation[];
  setInventoryLocations: React.Dispatch<React.SetStateAction<InventoryLocation[]>>;
  dailyRegisters: DailyRegister[];
  setDailyRegisters: React.Dispatch<React.SetStateAction<DailyRegister[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setOfflineQueue: React.Dispatch<React.SetStateAction<OfflineQueuedSale[]>>;
}

export function useSalesAndDealerActions(params: UseSalesAndDealerActionsParams) {
  const {
    currentUser,
    isCloudSession,
    isOnline,
    activeStoragePrefix,
    backendConfig,
    creditPolicy,
    showToast,
    logAudit,
    resolveTransactionTimestamp,
    enqueueOutboxOperation,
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
    setOfflineQueue,
  } = params;

  const dealerSalesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sales) {
      if (s.isReversed) continue;
      map.set(s.dealerId, (map.get(s.dealerId) ?? 0) + (Number(s.total) || 0));
    }
    return map;
  }, [sales]);

  const dealerLoansMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of dealerLoans) {
      if (l.isReversed) continue;
      map.set(l.dealerId, (map.get(l.dealerId) ?? 0) + (Number(l.amount) || 0));
    }
    return map;
  }, [dealerLoans]);

  const dealerPaidMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) {
      if (p.isReversed) continue;
      map.set(p.dealerId, (map.get(p.dealerId) ?? 0) + (Number(p.amount) || 0));
    }
    return map;
  }, [payments]);

  const dealerTakenMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const sp of supplierPurchases) {
      if (sp.isReversed) continue;
      map.set(sp.dealerId, (map.get(sp.dealerId) ?? 0) + (Number(sp.totalAmount) || 0));
    }
    return map;
  }, [supplierPurchases]);

  const dealerPaidToShopMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const spay of supplierPayments) {
      if (spay.isReversed) continue;
      map.set(spay.dealerId, (map.get(spay.dealerId) ?? 0) + (Number(spay.amount) || 0));
    }
    return map;
  }, [supplierPayments]);

  const getDealerTotalSales = useCallback(
    (dealerId: string): number => roundPKR(dealerSalesMap.get(dealerId) ?? 0),
    [dealerSalesMap]
  );

  const getDealerTotalLoans = useCallback(
    (dealerId: string): number => roundPKR(dealerLoansMap.get(dealerId) ?? 0),
    [dealerLoansMap]
  );

  const getDealerTotalPaid = useCallback(
    (dealerId: string): number => roundPKR(dealerPaidMap.get(dealerId) ?? 0),
    [dealerPaidMap]
  );

  const getDealerBalance = useCallback(
    (dealerId: string): number => {
      const totalSales = dealerSalesMap.get(dealerId) ?? 0;
      const totalLoans = dealerLoansMap.get(dealerId) ?? 0;
      const totalPaid = dealerPaidMap.get(dealerId) ?? 0;
      return Math.max(0, roundPKR(totalSales + totalLoans - totalPaid));
    },
    [dealerSalesMap, dealerLoansMap, dealerPaidMap]
  );

  const getDealerLedger = useCallback(
    (dealerId: string): LedgerEntry[] =>
      computeDealerLedger(sales, dealerLoans, payments, dealerId),
    [sales, dealerLoans, payments]
  );

  const getDealerTotalTaken = useCallback(
    (dealerId: string): number => roundPKR(dealerTakenMap.get(dealerId) ?? 0),
    [dealerTakenMap]
  );

  const getDealerTotalPaidToShop = useCallback(
    (dealerId: string): number => roundPKR(dealerPaidToShopMap.get(dealerId) ?? 0),
    [dealerPaidToShopMap]
  );

  const getDealerPayableBalance = useCallback(
    (dealerId: string): number => {
      const taken = dealerTakenMap.get(dealerId) ?? 0;
      const paid = dealerPaidToShopMap.get(dealerId) ?? 0;
      return Math.max(0, roundPKR(taken - paid));
    },
    [dealerTakenMap, dealerPaidToShopMap]
  );

  const getDealerPayableLedger = useCallback(
    (dealerId: string): LedgerEntry[] =>
      computeSupplierPayableLedger(supplierPurchases, supplierPayments, dealerId),
    [supplierPurchases, supplierPayments]
  );

  const queueOfflineSale = useCallback(
    (
      saleData: Omit<Sale, 'id' | 'invoiceNumber' | 'employeeId' | 'employeeName' | 'createdAt'> & {
        createdAt?: string;
        closedShiftMode?: ClosedShiftPostingMode;
      }
    ) => {
      if (saleData.idempotencyKey) {
        const existingSale = sales.find((s) => s.idempotencyKey === saleData.idempotencyKey);
        if (existingSale) {
          return { success: true, sale: existingSale };
        }
      }

      if (!saleData.items || saleData.items.length === 0) {
        return { success: false, error: 'Cannot queue a sale with an empty cart.' };
      }

      const totals = computeAuthoritativeSaleTotals(
        saleData.items,
        saleData.discount,
        saleData.amountPaid
      );
      const normalizedItems = saleData.items.map((it, idx) => ({
        ...it,
        quantity: totals.lines[idx].stockQuantity,
        unitCount: totals.lines[idx].billingCount,
        unitPrice: totals.lines[idx].unitPrice,
        discount: totals.lines[idx].discount,
        lineTotal: totals.lines[idx].lineTotal,
      }));

      const requestedUnitIds = new Set<string>();
      const shelfDeductions = new Map<string, { productId: string; shelfId: string; qty: number }>();

      for (const item of normalizedItems) {
        const prod = products.find((p) => p.id === item.productId);
        const unitIds = item.mobileUnitIds || [];
        if (prod?.trackingType === 'serialized') {
          if (unitIds.length === 0 || unitIds.length !== item.quantity) {
            return {
              success: false,
              error: `Serialized phone "${item.productName}" requires one scanned IMEI per unit.`,
            };
          }
        }
        if (unitIds.length > 0) {
          for (const unitId of unitIds) {
            if (requestedUnitIds.has(unitId)) {
              return { success: false, error: 'Duplicate serialized IMEI unit detected in cart.' };
            }
            const unit = mobileUnits.find((u) => u.id === unitId);
            if (!unit || unit.status !== 'available') {
              return {
                success: false,
                error: `Phone unit (${unit?.imei || unitId}) is no longer available in stock.`,
              };
            }
            if (unit.productId !== item.productId) {
              return {
                success: false,
                error: `IMEI ${unit.imei} does not match product "${item.productName}".`,
              };
            }
            requestedUnitIds.add(unitId);
            const key = `${item.productId}::${unit.shelfId}`;
            const prev = shelfDeductions.get(key);
            shelfDeductions.set(key, {
              productId: item.productId,
              shelfId: unit.shelfId,
              qty: (prev?.qty || 0) + 1,
            });
          }
        } else {
          const key = `${item.productId}::${item.shelfId}`;
          const prev = shelfDeductions.get(key);
          shelfDeductions.set(key, {
            productId: item.productId,
            shelfId: item.shelfId,
            qty: (prev?.qty || 0) + item.quantity,
          });
        }
      }

      const resolvedTs = resolveTransactionTimestamp(saleData.createdAt, saleData.closedShiftMode);
      if (!resolvedTs.ok || !resolvedTs.timestamp) {
        return { success: false, error: resolvedTs.error || 'Unable to resolve transaction timestamp.' };
      }
      const timestamp = resolvedTs.timestamp;
      const temporaryInvoiceNumber = `OFF-INV-${Date.now().toString().slice(-6)}`;
      const queueId = `off-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
      const idempotencyKey = saleData.idempotencyKey || generateIdempotencyKey('sale');

      const roundedSubtotal = totals.subtotal;
      const roundedDiscount = totals.discount;
      const roundedTotal = totals.total;
      const roundedPaid = totals.amountPaid;
      const roundedOutstanding = totals.outstandingAmount;

      const cleanCustomerName = saleData.customerName?.trim() || undefined;
      const cleanCustomerPhone = saleData.customerPhone?.trim() || undefined;
      const buyerDisplay = formatSaleBuyerLabel(
        saleData.dealerName,
        cleanCustomerName,
        cleanCustomerPhone
      );
      const { closedShiftMode: _ignoredClosedMode, createdAt: _ignoredCreatedAt, ...cleanSaleData } =
        saleData;
      const adjustedOfflineBreakdown =
        roundedPaid > 0
          ? adjustPaymentBreakdownToAppliedAmount(saleData.paymentBreakdown, roundedPaid)
          : [];
      const resolvedOfflineTender =
        roundedPaid > 0
          ? resolveEffectivePaymentSelection(saleData.paymentMethod, adjustedOfflineBreakdown)
          : {
              paymentMethod:
                saleData.paymentMethod === 'Split' ? ('Credit' as const) : saleData.paymentMethod,
              paymentBreakdown: undefined,
              referenceNumber: '',
            };

      const queuedItem: OfflineQueuedSale = {
        queueId,
        queuedAt: timestamp,
        saleData: {
          ...cleanSaleData,
          items: normalizedItems,
          customerName: cleanCustomerName,
          customerPhone: cleanCustomerPhone,
          subtotal: roundedSubtotal,
          discount: roundedDiscount,
          total: roundedTotal,
          amountPaid: roundedPaid,
          outstandingAmount: roundedOutstanding,
          paymentMethod: resolvedOfflineTender.paymentMethod,
          paymentBreakdown: resolvedOfflineTender.paymentBreakdown,
        },
        temporaryInvoiceNumber,
      };

      const temporarySale: Sale = {
        ...cleanSaleData,
        items: normalizedItems,
        customerName: cleanCustomerName,
        customerPhone: cleanCustomerPhone,
        subtotal: roundedSubtotal,
        discount: roundedDiscount,
        total: roundedTotal,
        amountPaid: roundedPaid,
        outstandingAmount: roundedOutstanding,
        paymentMethod: resolvedOfflineTender.paymentMethod,
        paymentBreakdown: resolvedOfflineTender.paymentBreakdown,
        id: queueId,
        invoiceNumber: temporaryInvoiceNumber,
        employeeId: currentUser.id,
        employeeName: currentUser.name,
        createdAt: timestamp,
        status: roundedPaid >= roundedTotal ? 'paid' : roundedPaid > 0 ? 'partial' : 'outstanding',
        idempotencyKey,
        syncStatus: 'pending_sync',
      };

      setInventoryLocations((prevLocations) => {
        const updated = [...prevLocations];
        shelfDeductions.forEach((ded) => {
          const locIndex = updated.findIndex(
            (l) => l.productId === ded.productId && l.shelfId === ded.shelfId
          );
          if (locIndex >= 0) {
            updated[locIndex] = {
              ...updated[locIndex],
              quantity: Math.max(0, updated[locIndex].quantity - ded.qty),
            };
          }
        });
        return updated;
      });

      if (requestedUnitIds.size > 0) {
        const unitPriceMap = new Map<string, number>();
        normalizedItems.forEach((it) => {
          const count = Math.max(1, it.mobileUnitIds?.length || 1);
          const perUnit = roundPKR(it.lineTotal / count);
          (it.mobileUnitIds || []).forEach((uid) => {
            unitPriceMap.set(uid, perUnit);
          });
        });

        setMobileUnits((prevUnits) =>
          prevUnits.map((u) =>
            requestedUnitIds.has(u.id)
              ? {
                  ...u,
                  status: 'sold',
                  soldSaleId: queueId,
                  soldInvoiceNumber: temporaryInvoiceNumber,
                  soldToDealerId: saleData.dealerId,
                  soldToDealerName: buyerDisplay,
                  soldAt: timestamp,
                  soldPrice: unitPriceMap.get(u.id) ?? u.sellingPrice,
                }
              : u
          )
        );
      }

      let linkedPay: Payment | null = null;
      if (roundedPaid > 0) {
        const payNum = `OFF-PAY-${Date.now().toString().slice(-5)}`;
        linkedPay = {
          id: `pay-off-${Date.now()}`,
          paymentNumber: payNum,
          dealerId: saleData.dealerId,
          dealerName: saleData.dealerName,
          amount: roundedPaid,
          paymentMethod:
            resolvedOfflineTender.paymentMethod === 'Credit'
              ? 'Cash'
              : resolvedOfflineTender.paymentMethod,
          paymentBreakdown: resolvedOfflineTender.paymentBreakdown,
          referenceNumber: `INV-DEPOSIT-${temporaryInvoiceNumber}`,
          receivedById: currentUser.id,
          receivedByName: currentUser.name,
          receivedAt: timestamp,
          notes: `Upfront offline payment for ${temporaryInvoiceNumber}`,
          allocations: [{ saleId: queueId, invoiceNumber: temporaryInvoiceNumber, amount: roundedPaid }],
          idempotencyKey: generateIdempotencyKey('pay'),
          syncStatus: 'pending_sync',
        };
        setPayments((prev) => [linkedPay!, ...prev]);
      }

      setSales((prev) => [temporarySale, ...prev]);
      void idbSaveInstantSale(activeStoragePrefix, temporarySale, linkedPay);
      playAppleSound('checkout');

      setOfflineQueue((prev) => [...prev, queuedItem]);
      enqueueOutboxOperation({
        idempotencyKey,
        entityType: 'sale',
        action: 'create',
        summary: `Offline Sale ${temporaryInvoiceNumber} · ${buyerDisplay} · Rs. ${roundedTotal.toLocaleString()}`,
        payload: { sale: temporarySale, upfrontPayment: linkedPay },
      });

      logAudit(
        'Created',
        'Sale',
        temporaryInvoiceNumber,
        `Offline Sale #${temporaryInvoiceNumber} queued for ${buyerDisplay}, Total: Rs. ${roundedTotal.toLocaleString()}`
      );

      return { success: true, sale: temporarySale };
    },
    [
      currentUser,
      logAudit,
      mobileUnits,
      products,
      sales,
      activeStoragePrefix,
      resolveTransactionTimestamp,
      enqueueOutboxOperation,
      setInventoryLocations,
      setMobileUnits,
      setPayments,
      setSales,
      setOfflineQueue,
    ]
  );

  const createSale = (
    saleData: Omit<Sale, 'id' | 'invoiceNumber' | 'employeeId' | 'employeeName' | 'createdAt'> & {
      createdAt?: string;
      closedShiftMode?: ClosedShiftPostingMode;
    }
  ) => {
    try {
      if (saleData.idempotencyKey) {
        const existingSale = sales.find((s) => s.idempotencyKey === saleData.idempotencyKey);
        if (existingSale) {
          return { success: true, sale: existingSale };
        }
      }

      const dealer = dealers.find((d) => d.id === saleData.dealerId);
      if (!dealer) return { success: false, error: 'Selected dealer does not exist.' };
      if (!saleData.items || saleData.items.length === 0) {
        return { success: false, error: 'Cannot complete a sale with an empty cart.' };
      }

      const totals = computeAuthoritativeSaleTotals(
        saleData.items,
        saleData.discount,
        saleData.amountPaid
      );
      const normalizedItems = saleData.items.map((it, idx) => ({
        ...it,
        quantity: totals.lines[idx].stockQuantity,
        unitCount: totals.lines[idx].billingCount,
        unitPrice: totals.lines[idx].unitPrice,
        discount: totals.lines[idx].discount,
        lineTotal: totals.lines[idx].lineTotal,
      }));

      const requestedMobileUnitIds = new Set<string>();
      const shelfDeductions = new Map<
        string,
        {
          productId: string;
          shelfId: string;
          shelfNumber: string;
          productName: string;
          qty: number;
          serialized: boolean;
        }
      >();

      for (const item of normalizedItems) {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) {
          return { success: false, error: `Product "${item.productName}" does not exist in catalog.` };
        }
        const unitIds = item.mobileUnitIds || [];
        if (prod.trackingType === 'serialized') {
          if (unitIds.length === 0 || unitIds.length !== item.quantity) {
            return {
              success: false,
              error: `Serialized phone "${prod.name}" requires exactly one scanned IMEI per unit.`,
            };
          }
        }

        if (unitIds.length > 0) {
          for (const unitId of unitIds) {
            if (requestedMobileUnitIds.has(unitId)) {
              return { success: false, error: 'Duplicate serialized IMEI unit detected in cart.' };
            }
            const unit = mobileUnits.find((u) => u.id === unitId);
            if (!unit) {
              return { success: false, error: `Serialized phone unit (${unitId}) was not found in inventory.` };
            }
            if (unit.status !== 'available') {
              return {
                success: false,
                error: `IMEI ${unit.imei} (${unit.modelName}) is already ${unit.status.toUpperCase()} and cannot be sold again.`,
              };
            }
            if (unit.productId !== item.productId) {
              return {
                success: false,
                error: `IMEI ${unit.imei} does not match product "${prod.name}".`,
              };
            }
            requestedMobileUnitIds.add(unitId);
            const key = `${item.productId}::${unit.shelfId}`;
            const prev = shelfDeductions.get(key);
            shelfDeductions.set(key, {
              productId: item.productId,
              shelfId: unit.shelfId,
              shelfNumber: unit.shelfNumber,
              productName: prod.name,
              qty: (prev?.qty || 0) + 1,
              serialized: true,
            });
          }
        } else {
          const key = `${item.productId}::${item.shelfId}`;
          const prev = shelfDeductions.get(key);
          shelfDeductions.set(key, {
            productId: item.productId,
            shelfId: item.shelfId,
            shelfNumber: item.shelfNumber,
            productName: prod.name,
            qty: (prev?.qty || 0) + item.quantity,
            serialized: false,
          });
        }
      }

      if (!creditPolicy.allowNegativeInventory) {
        for (const ded of shelfDeductions.values()) {
          if (ded.serialized) continue;
          const loc = inventoryLocations.find(
            (l) => l.productId === ded.productId && l.shelfId === ded.shelfId
          );
          const available = loc ? loc.quantity : 0;
          if (available < ded.qty) {
            return {
              success: false,
              error: `Insufficient stock for "${ded.productName}" on ${ded.shelfNumber}. Available: ${available}, Requested: ${ded.qty}.`,
            };
          }
        }
      }

      const cleanSubtotal = totals.subtotal;
      const cleanDiscount = totals.discount;
      const cleanTotal = totals.total;
      const cleanAmountPaid = totals.amountPaid;
      const cleanOutstanding = totals.outstandingAmount;

      const currentBalance = getDealerBalance(dealer.id);
      const projectedBalance = currentBalance + cleanOutstanding;

      if (dealer.creditLimit > 0 && projectedBalance > dealer.creditLimit) {
        if (creditPolicy.creditExceededBehavior === 'block' && currentUser.role === 'sales_worker') {
          return {
            success: false,
            error: `Credit limit exceeded! Limit: Rs. ${dealer.creditLimit.toLocaleString()}, Projected Balance: Rs. ${projectedBalance.toLocaleString()}. Sales workers cannot override.`,
          };
        }
      }

      const resolvedTs = resolveTransactionTimestamp(saleData.createdAt, saleData.closedShiftMode);
      if (!resolvedTs.ok || !resolvedTs.timestamp) {
        return { success: false, error: resolvedTs.error || 'Unable to resolve transaction timestamp.' };
      }
      const timestamp = resolvedTs.timestamp;
      const invoiceNumber = nextSequentialDocNumber(
        'INV',
        10000,
        sales.map((s) => s.invoiceNumber)
      );
      const saleId = `sal-${Date.now()}`;
      const idempotencyKey = saleData.idempotencyKey || generateIdempotencyKey('sale');

      const cleanCustomerName = saleData.customerName?.trim() || undefined;
      const cleanCustomerPhone = saleData.customerPhone?.trim() || undefined;
      const buyerDisplay = formatSaleBuyerLabel(
        dealer.businessName,
        cleanCustomerName,
        cleanCustomerPhone
      );
      const { closedShiftMode: _ignoredClosedMode, createdAt: _ignoredCreatedAt, ...cleanSaleData } =
        saleData;
      const adjustedSaleBreakdown =
        cleanAmountPaid > 0
          ? adjustPaymentBreakdownToAppliedAmount(saleData.paymentBreakdown, cleanAmountPaid)
          : [];
      const resolvedSaleTender =
        cleanAmountPaid > 0
          ? resolveEffectivePaymentSelection(saleData.paymentMethod, adjustedSaleBreakdown)
          : {
              paymentMethod:
                saleData.paymentMethod === 'Split' ? ('Credit' as const) : saleData.paymentMethod,
              paymentBreakdown: undefined,
              referenceNumber: '',
            };

      const newSale: Sale = {
        ...cleanSaleData,
        items: normalizedItems,
        dealerName: dealer.businessName,
        customerName: cleanCustomerName,
        customerPhone: cleanCustomerPhone,
        subtotal: cleanSubtotal,
        discount: cleanDiscount,
        total: cleanTotal,
        amountPaid: cleanAmountPaid,
        paymentMethod: resolvedSaleTender.paymentMethod,
        paymentBreakdown: resolvedSaleTender.paymentBreakdown,
        id: saleId,
        invoiceNumber,
        employeeId: currentUser.id,
        employeeName: currentUser.name,
        createdAt: timestamp,
        status: cleanAmountPaid >= cleanTotal ? 'paid' : cleanAmountPaid > 0 ? 'partial' : 'outstanding',
        outstandingAmount: cleanOutstanding,
        idempotencyKey,
        syncStatus:
          backendConfig.mode === 'hybrid' && !isOnline
            ? 'pending_sync'
            : backendConfig.mode === 'hybrid'
              ? 'synced'
              : 'local',
      };

      const updatedInventory = [...inventoryLocations];
      shelfDeductions.forEach((ded) => {
        const locIndex = updatedInventory.findIndex(
          (l) => l.productId === ded.productId && l.shelfId === ded.shelfId
        );
        if (locIndex >= 0) {
          updatedInventory[locIndex] = {
            ...updatedInventory[locIndex],
            quantity: Math.max(0, updatedInventory[locIndex].quantity - ded.qty),
          };
        }
      });

      const soldPriceByUnitId = new Map<string, number>();
      for (const item of normalizedItems) {
        if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
          const perUnitPrice = roundPKR(item.lineTotal / Math.max(1, item.mobileUnitIds.length));
          item.mobileUnitIds.forEach((uid) => soldPriceByUnitId.set(uid, perUnitPrice));
        }
      }
      const updatedMobileUnits =
        requestedMobileUnitIds.size > 0
          ? mobileUnits.map((unit) =>
              requestedMobileUnitIds.has(unit.id)
                ? {
                    ...unit,
                    status: 'sold' as const,
                    soldSaleId: saleId,
                    soldInvoiceNumber: invoiceNumber,
                    soldToDealerId: dealer.id,
                    soldToDealerName: buyerDisplay,
                    soldAt: timestamp,
                    soldPrice: soldPriceByUnitId.get(unit.id) ?? unit.sellingPrice,
                  }
                : unit
            )
          : mobileUnits;

      let newPayment: Payment | null = null;
      if (cleanAmountPaid > 0) {
        const paymentNumber = nextSequentialDocNumber(
          'PAY',
          5000,
          payments.map((p) => p.paymentNumber)
        );
        newPayment = {
          id: `pay-${Date.now()}`,
          paymentNumber,
          dealerId: dealer.id,
          dealerName: dealer.businessName,
          amount: cleanAmountPaid,
          paymentMethod:
            resolvedSaleTender.paymentMethod === 'Credit'
              ? 'Cash'
              : resolvedSaleTender.paymentMethod,
          paymentBreakdown: resolvedSaleTender.paymentBreakdown,
          referenceNumber: `INV-DEPOSIT-${invoiceNumber}`,
          receivedById: currentUser.id,
          receivedByName: currentUser.name,
          receivedAt: timestamp,
          notes: `Upfront payment for ${invoiceNumber}`,
          allocations: [{ saleId, invoiceNumber, amount: cleanAmountPaid }],
          idempotencyKey: generateIdempotencyKey('sale_pay'),
          syncStatus:
            backendConfig.mode === 'hybrid' && !isOnline
              ? 'pending_sync'
              : backendConfig.mode === 'hybrid'
                ? 'synced'
                : 'local',
        };
      }

      const imeiAuditNote =
        requestedMobileUnitIds.size > 0 ? ` [${requestedMobileUnitIds.size} IMEI unit(s) sold]` : '';
      const newAudit: AuditLog = {
        id: `aud-${Date.now()}`,
        timestamp: formatLocalTimestamp(new Date(), true),
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        actionVerb: 'Created',
        entityType: 'Sale',
        entityId: invoiceNumber,
        summary: `Created Sale #${invoiceNumber} for ${buyerDisplay}, Total: Rs. ${cleanTotal.toLocaleString()}, Paid: Rs. ${cleanAmountPaid.toLocaleString()}${imeiAuditNote}`,
        beforeState: `Outstanding: Rs. ${currentBalance.toLocaleString()}`,
        afterState: `New Outstanding: Rs. ${projectedBalance.toLocaleString()}`,
      };

      const newNotifications: AppNotification[] = [];
      for (const item of normalizedItems) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          const totalRemaining = updatedInventory
            .filter((l) => l.productId === item.productId)
            .reduce((s, l) => s + l.quantity, 0);
          if (totalRemaining <= prod.minStockLevel) {
            newNotifications.push({
              id: `notif-${Date.now()}-${item.productId}`,
              type: 'low_stock',
              title: 'Low Stock Alert',
              message: `${prod.name} is low on stock (${totalRemaining} remaining, Min: ${prod.minStockLevel})`,
              linkUrl: prod.trackingType === 'serialized' ? '/inventory/mobiles' : '/products',
              timestamp,
              read: false,
              severity: 'warning',
            });
          }
        }
      }

      if (projectedBalance > dealer.creditLimit && dealer.creditLimit > 0) {
        newNotifications.push({
          id: `notif-${Date.now()}-credit`,
          type: 'credit_limit',
          title: 'Credit Limit Alert',
          message: `${dealer.businessName} exceeded credit limit (Rs. ${projectedBalance.toLocaleString()} / Rs. ${dealer.creditLimit.toLocaleString()})`,
          linkUrl: `/dealers/${dealer.id}`,
          timestamp,
          read: false,
          severity: 'danger',
        });
      }

      setInventoryLocations(updatedInventory);
      if (requestedMobileUnitIds.size > 0) {
        setMobileUnits(updatedMobileUnits);
      }
      setSales((prev) => [newSale, ...prev]);
      if (newPayment) {
        setPayments((prev) => [newPayment!, ...prev]);
      }
      setAuditLogs((prev) => [newAudit, ...prev]);
      if (newNotifications.length > 0) {
        setNotifications((prev) => [...newNotifications, ...prev]);
      }

      void idbSaveInstantSale(activeStoragePrefix, newSale, newPayment);
      playAppleSound('checkout');

      enqueueOutboxOperation({
        idempotencyKey,
        entityType: 'sale',
        action: 'create',
        summary: `Sale ${invoiceNumber} (${dealer.businessName}) - Rs. ${cleanTotal.toLocaleString()}`,
        payload: { sale: newSale, upfrontPayment: newPayment },
      });

      showToast({
        type: 'success',
        title: `Sale ${invoiceNumber} Completed`,
        description: `Total: Rs. ${cleanTotal.toLocaleString()} (${newSale.status.toUpperCase()})${imeiAuditNote}`,
      });

      return { success: true, sale: newSale };
    } catch (e: unknown) {
      return { success: false, error: (e as Error).message || 'Error processing sale.' };
    }
  };

  const recordPayment = (paymentData: {
    dealerId: string;
    amount: number;
    paymentMethod: Payment['paymentMethod'];
    paymentBreakdown?: Payment['paymentBreakdown'];
    referenceNumber: string;
    notes: string;
    allocations?: { saleId: string; invoiceNumber: string; amount: number }[];
    receivedAt?: string;
    closedShiftMode?: ClosedShiftPostingMode;
  }) => {
    try {
      const dealer = dealers.find((d) => d.id === paymentData.dealerId);
      if (!dealer) return { success: false, error: 'Dealer not found.' };
      const cleanAmount = roundPKR(paymentData.amount);
      if (cleanAmount <= 0) return { success: false, error: 'Payment amount must be greater than zero.' };

      const rawBreakdown = normalizePaymentBreakdown(paymentData.paymentBreakdown);
      if (paymentData.paymentMethod === 'Split' || rawBreakdown.length > 0) {
        if (rawBreakdown.length === 0) {
          return {
            success: false,
            error: 'Split payment requires at least one payment mode amount.',
          };
        }
        if (sumPaymentBreakdown(rawBreakdown) !== cleanAmount) {
          return {
            success: false,
            error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawBreakdown).toLocaleString()}) must equal payment amount (Rs. ${cleanAmount.toLocaleString()}).`,
          };
        }
      }
      const resolvedPay = resolveEffectivePaymentSelection(
        paymentData.paymentMethod,
        rawBreakdown,
        paymentData.referenceNumber
      );

      const normalizedAllocations: { saleId: string; invoiceNumber: string; amount: number }[] = [];
      if (paymentData.allocations && paymentData.allocations.length > 0) {
        const seenSaleIds = new Set<string>();
        let allocTotal = 0;
        for (const alloc of paymentData.allocations) {
          const allocAmt = roundPKR(alloc.amount);
          if (allocAmt <= 0) continue;
          if (seenSaleIds.has(alloc.saleId)) {
            return { success: false, error: 'Duplicate invoice allocation detected in payment.' };
          }
          seenSaleIds.add(alloc.saleId);
          const targetSale = sales.find((s) => s.id === alloc.saleId);
          if (!targetSale) {
            return { success: false, error: `Allocated invoice (${alloc.invoiceNumber || alloc.saleId}) not found.` };
          }
          if (targetSale.dealerId !== dealer.id) {
            return { success: false, error: `Invoice ${targetSale.invoiceNumber} does not belong to ${dealer.businessName}.` };
          }
          if (targetSale.isReversed) {
            return { success: false, error: `Cannot allocate payment to reversed invoice ${targetSale.invoiceNumber}.` };
          }
          if (allocAmt > targetSale.outstandingAmount) {
            return {
              success: false,
              error: `Allocation Rs. ${allocAmt.toLocaleString()} exceeds outstanding balance Rs. ${targetSale.outstandingAmount.toLocaleString()} on ${targetSale.invoiceNumber}.`,
            };
          }
          allocTotal = roundPKR(allocTotal + allocAmt);
          normalizedAllocations.push({
            saleId: targetSale.id,
            invoiceNumber: targetSale.invoiceNumber,
            amount: allocAmt,
          });
        }
        if (allocTotal > cleanAmount) {
          return {
            success: false,
            error: `Total invoice allocations (Rs. ${allocTotal.toLocaleString()}) exceed payment amount (Rs. ${cleanAmount.toLocaleString()}).`,
          };
        }
      }

      const resolvedTs = resolveTransactionTimestamp(
        paymentData.receivedAt,
        paymentData.closedShiftMode
      );
      if (!resolvedTs.ok || !resolvedTs.timestamp) {
        return { success: false, error: resolvedTs.error || 'Unable to resolve transaction timestamp.' };
      }
      const timestamp = resolvedTs.timestamp;
      const paymentNumber = nextSequentialDocNumber(
        'PAY',
        5000,
        payments.map((p) => p.paymentNumber)
      );
      const balanceBefore = getDealerBalance(dealer.id);
      const idempotencyKey = generateIdempotencyKey('payment');

      const newPayment: Payment = {
        id: `pay-${Date.now()}`,
        paymentNumber,
        dealerId: dealer.id,
        dealerName: dealer.businessName,
        amount: cleanAmount,
        paymentMethod: resolvedPay.paymentMethod,
        paymentBreakdown: resolvedPay.paymentBreakdown,
        referenceNumber: resolvedPay.referenceNumber,
        receivedById: currentUser.id,
        receivedByName: currentUser.name,
        receivedAt: timestamp,
        notes: paymentData.notes.trim(),
        allocations: normalizedAllocations,
        idempotencyKey,
        syncStatus:
          backendConfig.mode === 'hybrid' && !isOnline
            ? 'pending_sync'
            : backendConfig.mode === 'hybrid'
              ? 'synced'
              : 'local',
      };

      if (normalizedAllocations.length > 0) {
        setSales((prevSales) =>
          prevSales.map((sale) => {
            const alloc = normalizedAllocations.find((a) => a.saleId === sale.id);
            if (alloc) {
              const newPaid = Math.min(sale.total, roundPKR(sale.amountPaid + alloc.amount));
              const newOutstanding = Math.max(0, roundPKR(sale.total - newPaid));
              return {
                ...sale,
                amountPaid: newPaid,
                outstandingAmount: newOutstanding,
                status: newOutstanding === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'outstanding',
              };
            }
            return sale;
          })
        );
      }

      const balanceAfter = Math.max(0, balanceBefore - cleanAmount);

      const newAudit: AuditLog = {
        id: `aud-${Date.now()}`,
        timestamp: formatLocalTimestamp(new Date(), true),
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        actionVerb: 'Created',
        entityType: 'Payment',
        entityId: paymentNumber,
        summary: `Recorded Payment #${paymentNumber} of Rs. ${cleanAmount.toLocaleString()} from ${dealer.businessName} via ${formatPaymentBreakdownDetail(resolvedPay.paymentMethod, resolvedPay.paymentBreakdown)}`,
        beforeState: `Balance before: Rs. ${balanceBefore.toLocaleString()}`,
        afterState: `Balance after: Rs. ${balanceAfter.toLocaleString()}`,
      };

      setPayments((prev) => [newPayment, ...prev]);
      setAuditLogs((prev) => [newAudit, ...prev]);

      enqueueOutboxOperation({
        idempotencyKey,
        entityType: 'payment',
        action: 'create',
        summary: `Payment ${paymentNumber} (${dealer.businessName}) - Rs. ${cleanAmount.toLocaleString()}`,
        payload: { payment: newPayment },
      });

      showToast({
        type: 'success',
        title: `Payment ${paymentNumber} Recorded`,
        description: `Rs. ${cleanAmount.toLocaleString()} received from ${dealer.businessName}`,
      });

      return { success: true, payment: newPayment };
    } catch (e: unknown) {
      return { success: false, error: (e as Error).message || 'Error recording payment.' };
    }
  };

  const giveDealerLoan = (loanData: {
    dealerId: string;
    amount: number;
    paymentMethod: DealerLoan['paymentMethod'];
    referenceNumber: string;
    dueDate?: string;
    notes: string;
    givenAt?: string;
    closedShiftMode?: ClosedShiftPostingMode;
  }) => {
    try {
      if (currentUser.role !== 'owner' && currentUser.role !== 'manager') {
        return {
          success: false,
          error: 'Unauthorized: Disbursing cash loans requires Manager or Owner privileges.',
        };
      }

      const dealer = dealers.find((d) => d.id === loanData.dealerId);
      if (!dealer) return { success: false, error: 'Dealer not found.' };
      if (isWalkInDealer(dealer)) {
        return {
          success: false,
          error: 'Cash loans can only be issued to registered dealer accounts, not Walk-In Cash.',
        };
      }

      const cleanAmount = roundPKR(loanData.amount);
      if (cleanAmount <= 0) return { success: false, error: 'Loan amount must be greater than zero.' };

      const loanNumber = nextSequentialDocNumber(
        'LN',
        2000,
        dealerLoans.map((l) => l.loanNumber)
      );
      const balanceBefore = getDealerBalance(dealer.id);
      const balanceAfter = balanceBefore + cleanAmount;

      if (
        dealer.creditLimit > 0 &&
        balanceAfter > dealer.creditLimit &&
        creditPolicy.creditExceededBehavior === 'block' &&
        currentUser.role !== 'owner' &&
        !currentUser.permissionOverrides?.canOverrideCreditLimit
      ) {
        return {
          success: false,
          error: `Credit limit exceeded! Limit: Rs. ${dealer.creditLimit.toLocaleString()}, Projected Balance: Rs. ${balanceAfter.toLocaleString()}.`,
        };
      }

      const resolvedTs = resolveTransactionTimestamp(loanData.givenAt, loanData.closedShiftMode);
      if (!resolvedTs.ok || !resolvedTs.timestamp) {
        return { success: false, error: resolvedTs.error || 'Unable to resolve transaction timestamp.' };
      }
      const timestamp = resolvedTs.timestamp;
      const idempotencyKey = generateIdempotencyKey('loan');

      const newLoan: DealerLoan = {
        id: `loan-${Date.now()}`,
        loanNumber,
        dealerId: dealer.id,
        dealerName: dealer.businessName,
        amount: cleanAmount,
        paymentMethod: loanData.paymentMethod,
        referenceNumber: loanData.referenceNumber.trim(),
        dueDate: loanData.dueDate?.trim() || undefined,
        notes: loanData.notes.trim(),
        givenById: currentUser.id,
        givenByName: currentUser.name,
        givenAt: timestamp,
        idempotencyKey,
        syncStatus:
          backendConfig.mode === 'hybrid' && !isOnline
            ? 'pending_sync'
            : backendConfig.mode === 'hybrid'
              ? 'synced'
              : 'local',
      };

      const newAudit: AuditLog = {
        id: `aud-${Date.now()}`,
        timestamp: formatLocalTimestamp(new Date(), true),
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        actionVerb: 'Created',
        entityType: 'Loan',
        entityId: loanNumber,
        summary: `Disbursed Cash Loan #${loanNumber} of Rs. ${cleanAmount.toLocaleString()} to ${dealer.businessName} via ${loanData.paymentMethod}`,
        beforeState: `Balance before: Rs. ${balanceBefore.toLocaleString()}`,
        afterState: `Balance after: Rs. ${balanceAfter.toLocaleString()}`,
      };

      setDealerLoans((prev) => [newLoan, ...prev]);
      setAuditLogs((prev) => [newAudit, ...prev]);

      if (dealer.creditLimit > 0 && balanceAfter > dealer.creditLimit) {
        setNotifications((prev) => [
          {
            id: `notif-${Date.now()}-loan-credit`,
            type: 'credit_limit',
            title: 'Credit Limit Exceeded (Cash Loan)',
            message: `${dealer.businessName} balance reached Rs. ${balanceAfter.toLocaleString()} after Loan ${loanNumber} (Limit: Rs. ${dealer.creditLimit.toLocaleString()})`,
            linkUrl: `/dealers/${dealer.id}`,
            timestamp,
            read: false,
            severity: 'warning',
          },
          ...prev,
        ]);
      }

      enqueueOutboxOperation({
        idempotencyKey,
        entityType: 'loan',
        action: 'create',
        summary: `Cash Loan ${loanNumber} (${dealer.businessName}) - Rs. ${cleanAmount.toLocaleString()}`,
        payload: { loan: newLoan },
      });

      showToast({
        type: 'success',
        title: `Cash Loan ${loanNumber} Recorded`,
        description: `Rs. ${cleanAmount.toLocaleString()} added to ${dealer.businessName}'s account balance.`,
      });

      return { success: true, loan: newLoan };
    } catch (e: unknown) {
      return { success: false, error: (e as Error).message || 'Error recording cash loan.' };
    }
  };

  const canUserReverseTransaction = () => canUserReverseOrDeleteTransactions(currentUser);

  const reverseDealerLoan = (loanId: string, reason: string) => {
    if (!canUserReverseTransaction()) {
      showToast({
        type: 'error',
        title: 'Unauthorized Action',
        description: 'Reversing cash loans requires Owner or Manager authorization.',
      });
      return { success: false, error: 'Unauthorized: Reversing loans requires Owner or Manager authorization.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { success: false, error: 'A valid reason (min 5 characters) is required for loan reversal.' };
    }

    const loan = dealerLoans.find((l) => l.id === loanId);
    if (!loan) return { success: false, error: 'Cash loan record not found.' };
    if (loan.isReversed) return { success: false, error: 'This cash loan has already been reversed.' };

    const timestamp = formatLocalTimestamp(new Date());

    setDealerLoans((prev) =>
      prev.map((l) =>
        l.id === loanId
          ? {
              ...l,
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: currentUser.name,
              reversalReason: reason.trim(),
            }
          : l
      )
    );

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Reversed',
      entityType: 'Loan',
      entityId: loan.loanNumber,
      summary: `Reversed Cash Loan #${loan.loanNumber} of Rs. ${loan.amount.toLocaleString()} for ${loan.dealerName}. Reason: ${reason.trim()}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('rev_loan'),
      entityType: 'reversal',
      action: 'reverse',
      summary: `Reversed Cash Loan ${loan.loanNumber} (${loan.dealerName})`,
      payload: {
        targetType: 'loan',
        loanId,
        loanNumber: loan.loanNumber,
        reason: reason.trim(),
        reversedAt: timestamp,
        reversedBy: currentUser.name,
      },
    });

    showToast({
      type: 'warning',
      title: `Loan ${loan.loanNumber} Reversed`,
      description: `Rs. ${loan.amount.toLocaleString()} removed from ${loan.dealerName}'s balance.`,
    });

    return { success: true };
  };

  const reverseSale = (saleId: string, reason: string) => {
    if (!canUserReverseTransaction()) {
      showToast({
        type: 'error',
        title: 'Unauthorized Action',
        description: 'Reversing sales requires Owner or Manager authorization.',
      });
      return { success: false, error: 'Unauthorized: Reversing sales requires Owner or Manager authorization.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { success: false, error: 'A valid reason (min 5 characters) is required for audit trail.' };
    }

    const sale = sales.find((s) => s.id === saleId);
    if (!sale) return { success: false, error: 'Sale record not found.' };
    if (sale.isReversed) return { success: false, error: 'This sale has already been reversed.' };

    const timestamp = formatLocalTimestamp(new Date());

    setSales((prev) =>
      prev.map((s) =>
        s.id === saleId
          ? {
              ...s,
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: currentUser.name,
              reversalReason: reason,
            }
          : s
      )
    );

    setPayments((prevPayments) =>
      prevPayments.map((p) => {
        if (p.isReversed) return p;
        const matchingAlloc = p.allocations?.find(
          (a) => a.saleId === saleId || a.invoiceNumber === sale.invoiceNumber
        );
        if (!matchingAlloc) return p;

        const isSoleAllocation = (p.allocations?.length || 0) <= 1;
        if (isSoleAllocation) {
          return {
            ...p,
            isReversed: true,
            reversedAt: timestamp,
            reversedBy: currentUser.name,
            reversalReason: `Auto-reversed with voided Invoice #${sale.invoiceNumber}`,
          };
        }
        return {
          ...p,
          allocations: p.allocations?.filter(
            (a) => a.saleId !== saleId && a.invoiceNumber !== sale.invoiceNumber
          ),
        };
      })
    );

    setInventoryLocations((prevLocations) => {
      const updated = [...prevLocations];
      for (const item of sale.items) {
        const locIdx = updated.findIndex(
          (l) => l.productId === item.productId && l.shelfId === item.shelfId
        );
        if (locIdx >= 0) {
          updated[locIdx] = {
            ...updated[locIdx],
            quantity: updated[locIdx].quantity + item.quantity,
          };
        } else {
          updated.push({
            id: `inv-${Date.now()}-${item.productId}`,
            productId: item.productId,
            shelfId: item.shelfId,
            shelfNumber: item.shelfNumber,
            quantity: item.quantity,
          });
        }
      }
      return updated;
    });

    const linkedUnitIds = new Set<string>();
    sale.items.forEach((item) => item.mobileUnitIds?.forEach((uid) => linkedUnitIds.add(uid)));
    setMobileUnits((prevUnits) =>
      prevUnits.map((unit) => {
        if (unit.soldSaleId === saleId || linkedUnitIds.has(unit.id)) {
          return {
            ...unit,
            status: 'available',
            soldSaleId: undefined,
            soldInvoiceNumber: undefined,
            soldToDealerId: undefined,
            soldToDealerName: undefined,
            soldAt: undefined,
            soldPrice: undefined,
          };
        }
        return unit;
      })
    );

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Reversed',
      entityType: 'Sale',
      entityId: sale.invoiceNumber,
      summary: `Reversed Sale #${sale.invoiceNumber} (Total: Rs. ${sale.total.toLocaleString()}). Reason: ${reason}`,
      beforeState: `Sale Active, Amount: Rs. ${sale.total.toLocaleString()}`,
      afterState: 'Sale Reversed, Items & IMEIs Returned to Inventory, Ledger Adjusted',
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('rev_sale'),
      entityType: 'reversal',
      action: 'reverse',
      summary: `Reversed Sale ${sale.invoiceNumber} (${sale.dealerName})`,
      payload: {
        targetType: 'sale',
        saleId,
        invoiceNumber: sale.invoiceNumber,
        reason,
        reversedAt: timestamp,
        reversedBy: currentUser.name,
      },
    });

    showToast({
      type: 'warning',
      title: `Sale ${sale.invoiceNumber} Reversed`,
      description: `Stock & IMEI units restored and ledger credited. Reason: ${reason}`,
    });

    return { success: true };
  };

  const reversePayment = (paymentId: string, reason: string) => {
    if (!canUserReverseTransaction()) {
      showToast({
        type: 'error',
        title: 'Unauthorized Action',
        description: 'Reversing payments requires Owner or Manager authorization.',
      });
      return { success: false, error: 'Unauthorized: Reversing payments requires Owner or Manager authorization.' };
    }
    if (!reason || reason.trim().length < 5) {
      return { success: false, error: 'A mandatory reason is required for payment reversal.' };
    }

    const payment = payments.find((p) => p.id === paymentId);
    if (!payment) return { success: false, error: 'Payment not found.' };
    if (payment.isReversed) return { success: false, error: 'Payment is already reversed.' };

    const timestamp = formatLocalTimestamp(new Date());

    setPayments((prev) =>
      prev.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: currentUser.name,
              reversalReason: reason,
            }
          : p
      )
    );
    if (payment.allocations && payment.allocations.length > 0) {
      setSales((prev) => applyPaymentReversalToSales(prev, payment.allocations));
    }

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Reversed',
      entityType: 'Payment',
      entityId: payment.paymentNumber,
      summary: `Reversed Payment #${payment.paymentNumber} of Rs. ${payment.amount.toLocaleString()} from ${payment.dealerName}. Reason: ${reason}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('rev_pay'),
      entityType: 'reversal',
      action: 'reverse',
      summary: `Reversed Payment ${payment.paymentNumber} (${payment.dealerName})`,
      payload: {
        targetType: 'payment',
        paymentId,
        paymentNumber: payment.paymentNumber,
        reason,
        reversedAt: timestamp,
        reversedBy: currentUser.name,
      },
    });

    showToast({
      type: 'warning',
      title: `Payment ${payment.paymentNumber} Reversed`,
      description: `Customer balance restored. Reason: ${reason}`,
    });

    return { success: true };
  };

  const updateTransactionPaymentMethod = (req: {
    targetType: 'payment' | 'sale';
    id: string;
    paymentMethod: 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';
    referenceNumber?: string;
  }) => {
    if (!canUserReverseOrDeleteTransactions(currentUser)) {
      const msg = 'Only Owner or authorized Manager can change payment mode.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }

    const prevSales = sales;
    const prevPayments = payments;
    const prevRegisters = dailyRegisters;
    const cleanRef = req.referenceNumber?.trim();

    const applyLocalRegisterDelta = (
      txDate: string,
      cashDelta: number,
      bucket: 'sale' | 'payment'
    ) => {
      if (!txDate || cashDelta === 0) return;
      setDailyRegisters((prev) =>
        prev.map((reg) => {
          if (reg.businessDate < txDate) return reg;
          if (reg.businessDate === txDate) {
            return {
              ...reg,
              cashSalesTotal:
                bucket === 'sale'
                  ? Math.max(0, (reg.cashSalesTotal || 0) + cashDelta)
                  : reg.cashSalesTotal,
              cashPaymentsReceived:
                bucket === 'payment'
                  ? Math.max(0, (reg.cashPaymentsReceived || 0) + cashDelta)
                  : reg.cashPaymentsReceived,
              expectedClosingCash: Math.max(0, (reg.expectedClosingCash || 0) + cashDelta),
              actualClosingCash:
                reg.status === 'closed' && typeof reg.actualClosingCash === 'number'
                  ? Math.max(0, reg.actualClosingCash + cashDelta)
                  : reg.actualClosingCash,
            };
          }
          // Subsequent days carry forward the corrected cash balance
          return {
            ...reg,
            openingCash: Math.max(0, (reg.openingCash || 0) + cashDelta),
            expectedClosingCash: Math.max(0, (reg.expectedClosingCash || 0) + cashDelta),
            actualClosingCash:
              reg.status === 'closed' && typeof reg.actualClosingCash === 'number'
                ? Math.max(0, reg.actualClosingCash + cashDelta)
                : reg.actualClosingCash,
          };
        })
      );
    };

    if (req.targetType === 'payment') {
      const target = payments.find((p) => p.id === req.id);
      if (!target) return { success: false, error: 'Payment not found.' };
      if (target.isReversed) return { success: false, error: 'Cannot edit a reversed receipt.' };

      const oldCash = getCashPortionFromPayment(
        target.paymentMethod,
        target.amount,
        target.paymentBreakdown
      );
      const newCash = req.paymentMethod === 'Cash' ? target.amount : 0;
      const cashDelta = roundPKR(newCash - oldCash);
      const nextRef = cleanRef !== undefined ? cleanRef : target.referenceNumber || '';
      const nextBreakdown = [
        {
          paymentMethod: req.paymentMethod,
          amount: target.amount,
          ...(nextRef ? { referenceNumber: nextRef } : {}),
        },
      ];
      const payDate = (target.receivedAt || '').slice(0, 10);

      // Optimistically update payment
      setPayments((prev) =>
        prev.map((p) =>
          p.id === target.id
            ? {
                ...p,
                paymentMethod: req.paymentMethod,
                paymentBreakdown: nextBreakdown,
                referenceNumber: nextRef,
              }
            : p
        )
      );

      // Optimistically update linked same-day sale if upfront payment
      const linkedSaleIds = new Set((target.allocations || []).map((a) => a.saleId));
      let isUpfront = false;
      if (linkedSaleIds.size > 0) {
        setSales((prev) =>
          prev.map((s) => {
            if (
              linkedSaleIds.has(s.id) &&
              !s.isReversed &&
              (s.createdAt || '').slice(0, 10) === payDate &&
              s.amountPaid === target.amount
            ) {
              isUpfront = true;
              return {
                ...s,
                paymentMethod: req.paymentMethod,
                paymentBreakdown: nextBreakdown,
              };
            }
            return s;
          })
        );
      }

      applyLocalRegisterDelta(payDate, cashDelta, isUpfront ? 'sale' : 'payment');
      logAudit(
        'Updated',
        'Payment',
        target.paymentNumber,
        `Changed payment mode for ${target.paymentNumber} (${target.dealerName}) from ${target.paymentMethod} to ${req.paymentMethod} (Rs. ${target.amount.toLocaleString()})`
      );

      if (isCloudSession && isOnline && backendConfig.mode === 'hybrid') {
        void updatePaymentMethodApi(
          target.id,
          { paymentMethod: req.paymentMethod, referenceNumber: cleanRef },
          backendConfig.apiBaseUrl
        ).then((res) => {
          if (!res.ok) {
            setSales(prevSales);
            setPayments(prevPayments);
            setDailyRegisters(prevRegisters);
            invalidateAllQueries();
            showToast({
              type: 'error',
              title: 'Could Not Update Payment Mode',
              description: res.error || 'Server rejected the change. Reverted to previous mode.',
            });
          } else {
            if (res.data?.updatedRegisters?.length) {
              const byId = new Map(res.data.updatedRegisters.map((r) => [r.id, r]));
              setDailyRegisters((prev) =>
                prev.map((reg) => {
                  const srv = byId.get(reg.id);
                  return srv
                    ? {
                        ...reg,
                        openingCash: srv.openingCash,
                        cashSalesTotal: srv.cashSalesTotal,
                        cashPaymentsReceived: srv.cashPaymentsReceived,
                        expectedClosingCash: srv.expectedClosingCash,
                        actualClosingCash:
                          srv.actualClosingCash === null ? undefined : srv.actualClosingCash,
                      }
                    : reg;
                })
              );
            }
            invalidateAllQueries();
          }
        });
      }

      return { success: true };
    }

    // targetType === 'sale'
    const targetSale = sales.find((s) => s.id === req.id);
    if (!targetSale) return { success: false, error: 'Bill not found.' };
    if (targetSale.isReversed) return { success: false, error: 'Cannot edit a cancelled bill.' };
    if (targetSale.amountPaid <= 0) {
      return { success: false, error: 'Unpaid credit bill has no collected payment to switch.' };
    }

    const oldCash = getCashPortionFromPayment(
      targetSale.paymentMethod,
      targetSale.amountPaid,
      targetSale.paymentBreakdown
    );
    const newCash = req.paymentMethod === 'Cash' ? targetSale.amountPaid : 0;
    const cashDelta = roundPKR(newCash - oldCash);
    const nextBreakdown = [
      {
        paymentMethod: req.paymentMethod,
        amount: targetSale.amountPaid,
        ...(cleanRef ? { referenceNumber: cleanRef } : {}),
      },
    ];
    const saleDate = (targetSale.createdAt || '').slice(0, 10);

    setSales((prev) =>
      prev.map((s) =>
        s.id === targetSale.id
          ? { ...s, paymentMethod: req.paymentMethod, paymentBreakdown: nextBreakdown }
          : s
      )
    );

    // Sync linked same-day upfront payment if any
    setPayments((prev) =>
      prev.map((p) => {
        if (
          !p.isReversed &&
          (p.receivedAt || '').slice(0, 10) === saleDate &&
          p.amount === targetSale.amountPaid &&
          (p.allocations || []).some((a) => a.saleId === targetSale.id)
        ) {
          return {
            ...p,
            paymentMethod: req.paymentMethod,
            paymentBreakdown: nextBreakdown,
            ...(cleanRef !== undefined ? { referenceNumber: cleanRef } : {}),
          };
        }
        return p;
      })
    );

    applyLocalRegisterDelta(saleDate, cashDelta, 'sale');
    logAudit(
      'Updated',
      'Sale',
      targetSale.invoiceNumber,
      `Changed payment mode for ${targetSale.invoiceNumber} (${targetSale.dealerName}) from ${targetSale.paymentMethod} to ${req.paymentMethod} (Rs. ${targetSale.amountPaid.toLocaleString()})`
    );

    if (isCloudSession && isOnline && backendConfig.mode === 'hybrid') {
      void updateSalePaymentMethodApi(
        targetSale.id,
        { paymentMethod: req.paymentMethod, referenceNumber: cleanRef },
        backendConfig.apiBaseUrl
      ).then((res) => {
        if (!res.ok) {
          setSales(prevSales);
          setPayments(prevPayments);
          setDailyRegisters(prevRegisters);
          invalidateAllQueries();
          showToast({
            type: 'error',
            title: 'Could Not Update Bill Payment Mode',
            description: res.error || 'Server rejected the change. Reverted to previous mode.',
          });
        } else {
          if (res.data?.updatedRegisters?.length) {
            const byId = new Map(res.data.updatedRegisters.map((r) => [r.id, r]));
            setDailyRegisters((prev) =>
              prev.map((reg) => {
                const srv = byId.get(reg.id);
                return srv
                  ? {
                      ...reg,
                      openingCash: srv.openingCash,
                      cashSalesTotal: srv.cashSalesTotal,
                      cashPaymentsReceived: srv.cashPaymentsReceived,
                      expectedClosingCash: srv.expectedClosingCash,
                      actualClosingCash:
                        srv.actualClosingCash === null ? undefined : srv.actualClosingCash,
                    }
                  : reg;
              })
            );
          }
          invalidateAllQueries();
        }
      });
    }

    return { success: true };
  };

  const returnSaleItems = (req: {
    saleId: string;
    returns: Array<{ saleItemId: string; returnQuantity: number }>;
    reason?: string;
    refundMethod?: 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';
    refundReference?: string;
  }) => {
    if (!canUserReverseOrDeleteTransactions(currentUser)) {
      const msg = 'Only Owner or authorized Manager can process item returns.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }

    const targetSale = sales.find((s) => s.id === req.saleId);
    if (!targetSale) return { success: false, error: 'Bill not found.' };
    if (targetSale.isReversed) return { success: false, error: 'Cannot return items from a cancelled bill.' };

    const returnMap = new Map<string, number>();
    for (const r of req.returns) {
      const qty = Math.floor(Number(r.returnQuantity) || 0);
      if (r.saleItemId && qty > 0) {
        returnMap.set(r.saleItemId, (returnMap.get(r.saleItemId) || 0) + qty);
      }
    }
    if (returnMap.size === 0) {
      return { success: false, error: 'Select at least one item quantity to return.' };
    }

    let totalReturned = 0;
    let totalRemaining = 0;
    for (const item of targetSale.items) {
      const retQty = returnMap.get(item.id) || 0;
      if (retQty > item.quantity) {
        return {
          success: false,
          error: `Return quantity (${retQty}) exceeds sold quantity (${item.quantity}) for ${item.productName}.`,
        };
      }
      totalReturned += retQty;
      totalRemaining += item.quantity - retQty;
    }
    if (totalReturned === 0) {
      return { success: false, error: 'No matching items selected for return.' };
    }

    const cleanReason = req.reason?.trim() || 'Partial item return';

    // If every single item is returned, delegate cleanly to existing full reversal flow
    if (totalRemaining === 0) {
      return reverseSale(targetSale.id, cleanReason);
    }

    // Snapshot for instant rollback if backend rejects
    const prevSales = sales;
    const prevPayments = payments;
    const prevInventory = inventoryLocations;
    const prevMobileUnits = mobileUnits;
    const resolvedRefundMethod = req.refundMethod || 'Cash';
    const cleanRefundRef = req.refundReference?.trim() || '';

    const returnedSummaryParts: string[] = [];
    const nextItems: Sale['items'] = [];
    const restoredUnitIds = new Set<string>();
    const shelfRestoreOps: Array<{ productId: string; shelfId: string; shelfNumber: string; qty: number }> = [];
    let newSubtotal = 0;

    for (const item of targetSale.items) {
      const retQty = returnMap.get(item.id) || 0;
      if (retQty === 0) {
        newSubtotal += item.lineTotal;
        nextItems.push(item);
        continue;
      }

      returnedSummaryParts.push(`${retQty}x ${item.productName}`);
      shelfRestoreOps.push({
        productId: item.productId,
        shelfId: item.shelfId,
        shelfNumber: item.shelfNumber,
        qty: retQty,
      });

      const remQty = item.quantity - retQty;
      const itemUnitIds = item.mobileUnitIds || [];
      const itemImeis = item.imeis || [];
      itemUnitIds.slice(remQty).forEach((uid) => restoredUnitIds.add(uid));

      if (remQty > 0) {
        const ratio = remQty / item.quantity;
        const nextLineTotal = roundPKR(item.lineTotal * ratio);
        const nextItemDiscount = roundPKR((item.discount || 0) * ratio);
        const nextUnitCount =
          item.unitCount && item.quantity > 0
            ? Math.max(1, Math.round(item.unitCount * ratio))
            : remQty;
        newSubtotal += nextLineTotal;
        nextItems.push({
          ...item,
          quantity: remQty,
          unitCount: nextUnitCount,
          discount: nextItemDiscount,
          lineTotal: nextLineTotal,
          mobileUnitIds: itemUnitIds.length > 0 ? itemUnitIds.slice(0, remQty) : undefined,
          imeis: itemImeis.length > 0 ? itemImeis.slice(0, remQty) : undefined,
        });
      }
    }

    const oldTotal = targetSale.total;
    const nextDiscount = Math.min(targetSale.discount || 0, newSubtotal);
    const nextTotal = Math.max(0, roundPKR(newSubtotal - nextDiscount));
    const returnCredit = Math.max(0, roundPKR(oldTotal - nextTotal));
    const refundAmount = Math.max(0, roundPKR(targetSale.amountPaid - nextTotal));
    const nextAmountPaid = Math.min(targetSale.amountPaid, nextTotal);
    const nextOutstanding = Math.max(0, roundPKR(nextTotal - nextAmountPaid));
    const nextStatus: Sale['status'] =
      nextOutstanding === 0 ? 'paid' : nextAmountPaid > 0 ? 'partial' : 'outstanding';

    const nextSaleBreakdown =
      refundAmount > 0 && targetSale.paymentBreakdown
        ? adjustPaymentBreakdownToAppliedAmount(
            targetSale.paymentBreakdown,
            nextAmountPaid
          )
        : targetSale.paymentBreakdown;

    const returnNote = `[Return: ${returnedSummaryParts.join(', ')} (-Rs. ${returnCredit.toLocaleString()}) · ${cleanReason}]`;
    const nextNotes = targetSale.notes ? `${targetSale.notes} | ${returnNote}` : returnNote;

    // 1. Optimistically update sale
    setSales((prev) =>
      prev.map((s) =>
        s.id === targetSale.id
          ? {
              ...s,
              items: nextItems,
              subtotal: newSubtotal,
              discount: nextDiscount,
              total: nextTotal,
              amountPaid: nextAmountPaid,
              outstandingAmount: nextOutstanding,
              status: nextStatus,
              paymentBreakdown: nextSaleBreakdown,
              notes: nextNotes,
            }
          : s
      )
    );

    // 2. Optimistically restore inventory stock
    if (shelfRestoreOps.length > 0) {
      setInventoryLocations((prev) => {
        const next = [...prev];
        for (const op of shelfRestoreOps) {
          const idx = next.findIndex((l) => l.productId === op.productId && l.shelfId === op.shelfId);
          if (idx >= 0) {
            next[idx] = { ...next[idx], quantity: next[idx].quantity + op.qty };
          } else if (op.shelfId) {
            next.push({
              id: `inv-ret-${Date.now()}-${op.productId}-${op.shelfId}`,
              productId: op.productId,
              shelfId: op.shelfId,
              shelfNumber: op.shelfNumber,
              quantity: op.qty,
            });
          }
        }
        return next;
      });
    }

    // 3. Optimistically restore serialized IMEI units
    if (restoredUnitIds.size > 0) {
      setMobileUnits((prev) =>
        prev.map((u) =>
          restoredUnitIds.has(u.id)
            ? {
                ...u,
                status: 'available',
                soldAt: undefined,
                soldPrice: undefined,
                soldToDealerId: undefined,
                soldToDealerName: undefined,
                soldInvoiceNumber: undefined,
              }
            : u
        )
      );
    }

    // 4. Record today-dated refund voucher when customer had paid more than new total.
    // Historical / closed registers and original receipts remain 100% locked & intact.
    let optimisticRefundId: string | null = null;
    if (refundAmount > 0) {
      optimisticRefundId = `pay-ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const refundNumber = `REF-${String(Date.now()).slice(-6)}`;
      const todayTs = formatLocalTimestamp(new Date(), false);
      const refText = cleanRefundRef || `REFUND-${targetSale.invoiceNumber}`;
      const refundPayment: Payment = {
        id: optimisticRefundId,
        paymentNumber: refundNumber,
        dealerId: targetSale.dealerId,
        dealerName: targetSale.dealerName,
        amount: -refundAmount,
        paymentMethod: resolvedRefundMethod,
        referenceNumber: refText,
        receivedById: currentUser.id,
        receivedByName: currentUser.name,
        receivedAt: todayTs,
        notes: `Refund for return on ${targetSale.invoiceNumber}: ${returnedSummaryParts.join(', ')} (${cleanReason})`,
        allocations: [],
        syncStatus: 'pending_sync',
      };
      setPayments((prev) => [refundPayment, ...prev]);
    }

    logAudit(
      'Updated',
      'Sale',
      targetSale.invoiceNumber,
      `Returned ${returnedSummaryParts.join(', ')} from ${targetSale.invoiceNumber} (${targetSale.dealerName}). Bill: Rs. ${oldTotal.toLocaleString()} -> Rs. ${nextTotal.toLocaleString()}${refundAmount > 0 ? ` (Refund: Rs. ${refundAmount.toLocaleString()} via ${resolvedRefundMethod})` : ''}.`
    );

    if (isCloudSession && isOnline && backendConfig.mode === 'hybrid') {
      void returnSaleItemsApi(
        targetSale.id,
        {
          returns: Array.from(returnMap.entries()).map(([saleItemId, returnQuantity]) => ({
            saleItemId,
            returnQuantity,
          })),
          reason: cleanReason,
          refundMethod: resolvedRefundMethod,
          refundReference: cleanRefundRef || undefined,
        },
        backendConfig.apiBaseUrl
      ).then((res) => {
        if (!res.ok) {
          // Full rollback on server error
          setSales(prevSales);
          setPayments(prevPayments);
          setInventoryLocations(prevInventory);
          setMobileUnits(prevMobileUnits);
          invalidateAllQueries();
          showToast({
            type: 'error',
            title: 'Could Not Process Return',
            description: res.error || 'Server rejected the return. Previous bill has been restored.',
          });
        } else {
          if (optimisticRefundId && res.data?.refundPayment) {
            const srvPay = res.data.refundPayment;
            setPayments((prev) =>
              prev.map((p) => (p.id === optimisticRefundId ? srvPay : p))
            );
          }
          invalidateAllQueries();
        }
      });
    }

    return { success: true };
  };

  return {
    getDealerTotalSales,
    getDealerTotalLoans,
    getDealerTotalPaid,
    getDealerBalance,
    getDealerLedger,
    getDealerTotalTaken,
    getDealerTotalPaidToShop,
    getDealerPayableBalance,
    getDealerPayableLedger,
    queueOfflineSale,
    createSale,
    recordPayment,
    giveDealerLoan,
    reverseDealerLoan,
    reverseSale,
    reversePayment,
    updateTransactionPaymentMethod,
    returnSaleItems,
  };
}
