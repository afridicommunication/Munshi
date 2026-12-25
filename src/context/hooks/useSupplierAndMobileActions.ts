import { useCallback, useMemo } from 'react';
import type React from 'react';
import {
  AuditLog,
  BackendConnectionConfig,
  Brand,
  CashOutflowSource,
  Category,
  ClosedShiftPostingMode,
  Dealer,
  InventoryLocation,
  MobilePhoneType,
  MobileUnit,
  Product,
  Shelf,
  SupplierPayment,
  SupplierPaymentAllocation,
  SupplierPurchase,
  SyncOutboxOperation,
  ToastMessage,
  User,
} from '../../types';
import { mobileCategory, mobileShelf } from '../../data/mockData';
import {
  computeDealerPayableBalance,
  findLinkedSupplierPurchaseForMobileUnit,
  formatPaymentBreakdownDetail,
  getCashPortionFromPayment,
  normalizePaymentBreakdown,
  resolveEffectivePaymentSelection,
  roundPKR,
  sumPaymentBreakdown,
} from '../../lib/financialEngine';
import { formatLocalDate, formatLocalTimestamp } from '../../lib/dateUtils';
import { parsePhoneQrPayload } from '../../lib/qrParser';
import { isValidImeiDigits, normalizeImeiDigits, normalizeSkuKey } from '../../lib/hardening';
import { isWalkInDealer } from '../../lib/customerHelpers';
import { generateIdempotencyKey } from '../../lib/apiAdapter';
import { nextSequentialDocNumber } from '../../lib/outboxHelpers';
import { markQueryEntityCreated } from '../../store/useQueryCacheStore';
import type { AppContextType } from '../appContextTypes';

interface UseSupplierAndMobileActionsParams {
  currentUser: User;
  isOnline: boolean;
  backendConfig: BackendConnectionConfig;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  canDeleteEntity: () => boolean;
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
  dealersRef: React.MutableRefObject<Dealer[]>;
  setDealers: React.Dispatch<React.SetStateAction<Dealer[]>>;
  supplierPurchases: SupplierPurchase[];
  supplierPurchasesRef: React.MutableRefObject<SupplierPurchase[]>;
  setSupplierPurchases: React.Dispatch<React.SetStateAction<SupplierPurchase[]>>;
  supplierPayments: SupplierPayment[];
  supplierPaymentsRef: React.MutableRefObject<SupplierPayment[]>;
  setSupplierPayments: React.Dispatch<React.SetStateAction<SupplierPayment[]>>;
  mobileUnits: MobileUnit[];
  setMobileUnits: React.Dispatch<React.SetStateAction<MobileUnit[]>>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  brands: Brand[];
  setBrands: React.Dispatch<React.SetStateAction<Brand[]>>;
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  shelves: Shelf[];
  setInventoryLocations: React.Dispatch<React.SetStateAction<InventoryLocation[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
}

export function useSupplierAndMobileActions(params: UseSupplierAndMobileActionsParams) {
  const {
    currentUser,
    isOnline,
    backendConfig,
    showToast,
    canDeleteEntity,
    resolveTransactionTimestamp,
    enqueueOutboxOperation,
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
  } = params;

  const mobileByImeiMap = useMemo(() => {
    const map = new Map<string, MobileUnit>();
    for (const u of mobileUnits) {
      map.set(u.imei, u);
    }
    return map;
  }, [mobileUnits]);

  const findMobileUnitByImei = useCallback(
    (rawCodeOrImei: string): MobileUnit | undefined => {
      const trimmed = rawCodeOrImei.trim();
      if (!trimmed) return undefined;
      const parsed = parsePhoneQrPayload(trimmed);
      const digitsOnly = trimmed.replace(/\D/g, '');
      const targetImei = parsed.imei || (digitsOnly.length >= 14 ? digitsOnly : '');
      if (targetImei) {
        const exact = mobileByImeiMap.get(targetImei);
        if (exact) return exact;
      }
      if (digitsOnly.length >= 4) {
        let singleMatch: MobileUnit | undefined;
        for (const u of mobileUnits) {
          if (u.imei.endsWith(digitsOnly)) {
            if (singleMatch) return undefined;
            singleMatch = u;
          }
        }
        return singleMatch;
      }
      return undefined;
    },
    [mobileByImeiMap, mobileUnits]
  );

  const recordSupplierPurchase: AppContextType['recordSupplierPurchase'] = (purchaseData) => {
    if (
      currentUser.role === 'sales_worker' &&
      !currentUser.permissionOverrides?.canReceivePayments &&
      !currentUser.permissionOverrides?.canAdjustInventory
    ) {
      return {
        success: false,
        error: 'Unauthorized: Recording supplier purchases requires Manager or Owner privileges.',
      };
    }

    const dealer =
      dealersRef.current.find((d) => d.id === purchaseData.dealerId) ||
      dealers.find((d) => d.id === purchaseData.dealerId);
    if (!dealer) return { success: false, error: 'Supplier/shop account not found.' };
    if (isWalkInDealer(dealer)) {
      return {
        success: false,
        error: 'Supplier balance must be tracked against a named shop/dealer account, not Walk-In Cash.',
      };
    }

    const cleanTotal = roundPKR(purchaseData.totalAmount);
    if (cleanTotal <= 0) {
      return { success: false, error: 'Total stock taken amount must be greater than zero.' };
    }
    const resolvedTs = resolveTransactionTimestamp(
      purchaseData.purchasedAt,
      purchaseData.closedShiftMode
    );
    if (!resolvedTs.ok || !resolvedTs.timestamp) {
      return { success: false, error: resolvedTs.error || 'Unable to resolve transaction timestamp.' };
    }
    const cleanInitialPaid = Math.min(cleanTotal, Math.max(0, roundPKR(purchaseData.initialPaid || 0)));
    const cleanOwed = Math.max(0, cleanTotal - cleanInitialPaid);
    const rawSupPurBreakdown = normalizePaymentBreakdown(purchaseData.paymentBreakdown);
    if (
      cleanInitialPaid > 0 &&
      (purchaseData.paymentMethod === 'Split' || rawSupPurBreakdown.length > 0)
    ) {
      if (rawSupPurBreakdown.length === 0) {
        return { success: false, error: 'Split payment requires at least one payment mode amount.' };
      }
      if (sumPaymentBreakdown(rawSupPurBreakdown) !== cleanInitialPaid) {
        return {
          success: false,
          error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawSupPurBreakdown).toLocaleString()}) must equal initial paid amount (Rs. ${cleanInitialPaid.toLocaleString()}).`,
        };
      }
    }
    const resolvedSupPur =
      cleanInitialPaid > 0
        ? resolveEffectivePaymentSelection(
            purchaseData.paymentMethod,
            rawSupPurBreakdown,
            purchaseData.referenceNumber
          )
        : {
            paymentMethod:
              purchaseData.paymentMethod === 'Split' ? ('Credit' as const) : purchaseData.paymentMethod,
            paymentBreakdown: undefined,
            referenceNumber: purchaseData.referenceNumber?.trim() || '',
          };
    const timestamp = resolvedTs.timestamp;
    const payMethod: SupplierPayment['paymentMethod'] =
      resolvedSupPur.paymentMethod === 'Credit' ? 'Cash' : resolvedSupPur.paymentMethod;
    const hasCashPart =
      getCashPortionFromPayment(payMethod, cleanInitialPaid, resolvedSupPur.paymentBreakdown) > 0;
    const effectiveCashSource: CashOutflowSource | undefined =
      cleanInitialPaid > 0 && hasCashPart
        ? purchaseData.cashSource === 'external'
          ? 'external'
          : 'drawer'
        : purchaseData.paymentMethod === 'Cash'
          ? purchaseData.cashSource === 'external'
            ? 'external'
            : 'drawer'
          : undefined;
    const purchaseNumber = nextSequentialDocNumber(
      'PUR',
      3000,
      supplierPurchasesRef.current.map((p) => p.purchaseNumber)
    );
    const purchaseId =
      purchaseData.id?.trim() || `spur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const idempotencyKey = generateIdempotencyKey('spur');
    const status: SupplierPurchase['status'] =
      cleanOwed === 0 ? 'paid' : cleanInitialPaid > 0 ? 'partial' : 'unpaid';

    const newPurchase: SupplierPurchase = {
      id: purchaseId,
      purchaseNumber,
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      totalAmount: cleanTotal,
      amountPaid: cleanInitialPaid,
      balanceOwed: cleanOwed,
      status,
      paymentMethod: resolvedSupPur.paymentMethod,
      paymentBreakdown: resolvedSupPur.paymentBreakdown,
      cashSource: effectiveCashSource,
      referenceNumber: resolvedSupPur.referenceNumber,
      lotNumber: purchaseData.lotNumber?.trim() || undefined,
      itemsSummary: purchaseData.itemsSummary?.trim() || undefined,
      notes: purchaseData.notes?.trim() || '',
      recordedById: currentUser.id,
      recordedByName: currentUser.name,
      purchasedAt: timestamp,
      idempotencyKey,
      syncStatus:
        backendConfig.mode === 'hybrid' && !isOnline
          ? 'pending_sync'
          : backendConfig.mode === 'hybrid'
            ? 'synced'
            : 'local',
    };

    let createdPayment: SupplierPayment | undefined;
    if (cleanInitialPaid > 0) {
      const paymentNumber = nextSequentialDocNumber(
        'SPAY',
        6000,
        supplierPaymentsRef.current.map((p) => p.paymentNumber)
      );
      createdPayment = {
        id: `spay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        paymentNumber,
        dealerId: dealer.id,
        dealerName: dealer.businessName,
        amount: cleanInitialPaid,
        paymentMethod: payMethod,
        paymentBreakdown: resolvedSupPur.paymentBreakdown,
        cashSource: effectiveCashSource,
        referenceNumber: resolvedSupPur.referenceNumber || `PUR-PAID-${purchaseNumber}`,
        paidById: currentUser.id,
        paidByName: currentUser.name,
        paidAt: timestamp,
        notes: `Initial payment for ${purchaseNumber}${purchaseData.notes?.trim() ? ` · ${purchaseData.notes.trim()}` : ''}`,
        purchaseId,
        allocations: [{ purchaseId, purchaseNumber, amount: cleanInitialPaid }],
        idempotencyKey: `${idempotencyKey}_upfront`,
        syncStatus: newPurchase.syncStatus,
      };
      supplierPaymentsRef.current = [createdPayment, ...supplierPaymentsRef.current];
      setSupplierPayments((prev) => [createdPayment!, ...prev]);
    }

    if (!dealer.accountType || dealer.accountType === 'customer') {
      dealersRef.current = dealersRef.current.map((d) =>
        d.id === dealer.id ? { ...d, accountType: 'both' } : d
      );
      setDealers((prev) =>
        prev.map((d) => (d.id === dealer.id ? { ...d, accountType: 'both' } : d))
      );
    }

    supplierPurchasesRef.current = [newPurchase, ...supplierPurchasesRef.current];
    setSupplierPurchases((prev) => [newPurchase, ...prev]);

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Created',
      entityType: 'SupplierPurchase',
      entityId: purchaseNumber,
      summary: `Recorded stock taken #${purchaseNumber} from ${dealer.businessName}: Total Rs. ${cleanTotal.toLocaleString()}, Paid Rs. ${cleanInitialPaid.toLocaleString()}, Balance Owed Rs. ${cleanOwed.toLocaleString()}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey,
      entityType: 'supplier_purchase',
      action: 'create',
      summary: `Stock Taken ${purchaseNumber} (${dealer.businessName}) - Rs. ${cleanTotal.toLocaleString()}`,
      payload: {
        id: newPurchase.id,
        purchaseNumber: newPurchase.purchaseNumber,
        dealerId: newPurchase.dealerId,
        totalAmount: newPurchase.totalAmount,
        initialPaid: cleanInitialPaid,
        paymentMethod: newPurchase.paymentMethod,
        paymentBreakdown: newPurchase.paymentBreakdown,
        cashSource: effectiveCashSource,
        referenceNumber: newPurchase.referenceNumber,
        lotNumber: newPurchase.lotNumber,
        itemsSummary: newPurchase.itemsSummary,
        notes: newPurchase.notes,
        purchasedAt: timestamp,
        ...(createdPayment ? { upfrontPaymentId: createdPayment.id } : {}),
        idempotencyKey,
      },
    });

    showToast({
      type: 'success',
      title: `Purchase ${purchaseNumber} Recorded`,
      description: `Taken Rs. ${cleanTotal.toLocaleString()} · Paid Rs. ${cleanInitialPaid.toLocaleString()} · Owed Rs. ${cleanOwed.toLocaleString()}`,
    });

    return { success: true, supplierPurchase: newPurchase, supplierPayment: createdPayment };
  };

  const recordSupplierPayment: AppContextType['recordSupplierPayment'] = (paymentData) => {
    if (
      currentUser.role === 'sales_worker' &&
      !currentUser.permissionOverrides?.canReceivePayments
    ) {
      return {
        success: false,
        error: 'Unauthorized: Paying shop balances requires Manager, Owner, or payment privileges.',
      };
    }

    const dealer =
      dealersRef.current.find((d) => d.id === paymentData.dealerId) ||
      dealers.find((d) => d.id === paymentData.dealerId);
    if (!dealer) return { success: false, error: 'Supplier/shop account not found.' };
    if (isWalkInDealer(dealer)) {
      return { success: false, error: 'Cannot record supplier payment on Walk-In Cash account.' };
    }

    const cleanAmount = roundPKR(paymentData.amount);
    if (cleanAmount <= 0) {
      return { success: false, error: 'Payment amount must be greater than zero.' };
    }
    const rawSupPayBreakdown = normalizePaymentBreakdown(paymentData.paymentBreakdown);
    if (paymentData.paymentMethod === 'Split' || rawSupPayBreakdown.length > 0) {
      if (rawSupPayBreakdown.length === 0) {
        return { success: false, error: 'Split payment requires at least one payment mode amount.' };
      }
      if (sumPaymentBreakdown(rawSupPayBreakdown) !== cleanAmount) {
        return {
          success: false,
          error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawSupPayBreakdown).toLocaleString()}) must equal payment amount (Rs. ${cleanAmount.toLocaleString()}).`,
        };
      }
    }
    const resolvedSupPay = resolveEffectivePaymentSelection(
      paymentData.paymentMethod,
      rawSupPayBreakdown,
      paymentData.referenceNumber
    );

    let finalAllocations: SupplierPaymentAllocation[] = [];
    if (paymentData.allocations && paymentData.allocations.length > 0) {
      finalAllocations = paymentData.allocations.map((a) => ({
        ...a,
        amount: roundPKR(a.amount),
      }));
    } else {
      let remaining = cleanAmount;
      const openBills = supplierPurchasesRef.current
        .filter((p) => p.dealerId === dealer.id && !p.isReversed && p.balanceOwed > 0)
        .sort((a, b) => a.purchasedAt.localeCompare(b.purchasedAt));
      for (const bill of openBills) {
        if (remaining <= 0) break;
        const applied = Math.min(remaining, roundPKR(bill.balanceOwed));
        if (applied > 0) {
          finalAllocations.push({
            purchaseId: bill.id,
            purchaseNumber: bill.purchaseNumber,
            amount: applied,
          });
          remaining -= applied;
        }
      }
    }

    const resolvedTs = resolveTransactionTimestamp(
      paymentData.paidAt,
      paymentData.closedShiftMode
    );
    if (!resolvedTs.ok || !resolvedTs.timestamp) {
      return { success: false, error: resolvedTs.error || 'Unable to resolve transaction timestamp.' };
    }
    const timestamp = resolvedTs.timestamp;
    const cashPortion = getCashPortionFromPayment(
      resolvedSupPay.paymentMethod,
      cleanAmount,
      resolvedSupPay.paymentBreakdown
    );
    const cashSource: CashOutflowSource | undefined =
      cashPortion > 0
        ? paymentData.cashSource === 'external'
          ? 'external'
          : 'drawer'
        : undefined;
    const paymentNumber = nextSequentialDocNumber(
      'SPAY',
      6000,
      supplierPaymentsRef.current.map((p) => p.paymentNumber)
    );
    const paymentId = `spay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const idempotencyKey = generateIdempotencyKey('spay');
    const owedBefore = computeDealerPayableBalance(
      supplierPurchasesRef.current,
      supplierPaymentsRef.current,
      dealer.id
    );

    const newPayment: SupplierPayment = {
      id: paymentId,
      paymentNumber,
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      amount: cleanAmount,
      paymentMethod: resolvedSupPay.paymentMethod,
      paymentBreakdown: resolvedSupPay.paymentBreakdown,
      cashSource,
      referenceNumber: resolvedSupPay.referenceNumber,
      paidById: currentUser.id,
      paidByName: currentUser.name,
      paidAt: timestamp,
      notes: paymentData.notes?.trim() || '',
      allocations: finalAllocations,
      idempotencyKey,
      syncStatus:
        backendConfig.mode === 'hybrid' && !isOnline
          ? 'pending_sync'
          : backendConfig.mode === 'hybrid'
            ? 'synced'
            : 'local',
    };

    if (finalAllocations.length > 0) {
      const allocMap = new Map(finalAllocations.map((a) => [a.purchaseId, a.amount]));
      const applyAllocUpdate = (list: SupplierPurchase[]) =>
        list.map((p) => {
          const addAmt = allocMap.get(p.id);
          if (!addAmt || p.isReversed) return p;
          const newPaid = Math.min(p.totalAmount, roundPKR(p.amountPaid + addAmt));
          const newOwed = Math.max(0, roundPKR(p.totalAmount - newPaid));
          return {
            ...p,
            amountPaid: newPaid,
            balanceOwed: newOwed,
            status: (newOwed === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid') as SupplierPurchase['status'],
          };
        });
      supplierPurchasesRef.current = applyAllocUpdate(supplierPurchasesRef.current);
      setSupplierPurchases((prev) => applyAllocUpdate(prev));
    }

    if (!dealer.accountType || dealer.accountType === 'customer') {
      dealersRef.current = dealersRef.current.map((d) =>
        d.id === dealer.id ? { ...d, accountType: 'both' } : d
      );
      setDealers((prev) =>
        prev.map((d) => (d.id === dealer.id ? { ...d, accountType: 'both' } : d))
      );
    }

    supplierPaymentsRef.current = [newPayment, ...supplierPaymentsRef.current];
    setSupplierPayments((prev) => [newPayment, ...prev]);

    const owedAfter = Math.max(0, owedBefore - cleanAmount);
    const sourceAuditLabel =
      cashPortion > 0
        ? cashSource === 'external'
          ? ' (Safe / External Cash)'
          : ' (Counter Cash Drawer)'
        : '';
    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Created',
      entityType: 'SupplierPayment',
      entityId: paymentNumber,
      summary: `Paid Rs. ${cleanAmount.toLocaleString()} (${paymentNumber}) to ${dealer.businessName} via ${formatPaymentBreakdownDetail(resolvedSupPay.paymentMethod, resolvedSupPay.paymentBreakdown)}${sourceAuditLabel}`,
      beforeState: `Payable before: Rs. ${owedBefore.toLocaleString()}`,
      afterState: `Payable after: Rs. ${owedAfter.toLocaleString()}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey,
      entityType: 'supplier_payment',
      action: 'create',
      summary: `Paid Shop ${paymentNumber} (${dealer.businessName}) - Rs. ${cleanAmount.toLocaleString()}`,
      payload: {
        id: newPayment.id,
        paymentNumber: newPayment.paymentNumber,
        dealerId: newPayment.dealerId,
        amount: newPayment.amount,
        paymentMethod: newPayment.paymentMethod,
        paymentBreakdown: newPayment.paymentBreakdown,
        cashSource,
        referenceNumber: newPayment.referenceNumber,
        notes: newPayment.notes,
        allocations: newPayment.allocations,
        paidAt: timestamp,
        idempotencyKey,
      },
    });

    showToast({
      type: 'success',
      title: `Paid ${paymentNumber} to Shop`,
      description: `Rs. ${cleanAmount.toLocaleString()} paid to ${dealer.businessName}. Remaining owed: Rs. ${owedAfter.toLocaleString()}`,
    });

    return { success: true, supplierPayment: newPayment };
  };

  const reverseSupplierPurchase = (purchaseId: string, reason: string) => {
    if (!canDeleteEntity()) {
      return { success: false, error: 'Unauthorized: Reversing purchases requires Manager or Owner privileges.' };
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      return { success: false, error: 'Please provide a clear reversal reason (min 5 characters).' };
    }
    const pur = supplierPurchases.find((p) => p.id === purchaseId);
    if (!pur) return { success: false, error: 'Supplier purchase not found.' };
    if (pur.isReversed) return { success: false, error: 'Supplier purchase is already reversed.' };

    const timestamp = formatLocalTimestamp(new Date());
    setSupplierPurchases((prev) =>
      prev.map((p) =>
        p.id === purchaseId
          ? {
              ...p,
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: currentUser.name,
              reversalReason: cleanReason,
            }
          : p
      )
    );
    setSupplierPayments((prev) =>
      prev.map((sp) => {
        if (sp.isReversed) return sp;
        const hitsPur = sp.purchaseId === purchaseId || sp.allocations?.some((a) => a.purchaseId === purchaseId);
        if (!hitsPur) return sp;
        if ((sp.allocations?.length || 0) <= 1) {
          return {
            ...sp,
            isReversed: true,
            reversedAt: timestamp,
            reversedBy: currentUser.name,
            reversalReason: `Auto-reversed with voided Purchase #${pur.purchaseNumber}`,
          };
        }
        return {
          ...sp,
          allocations: (sp.allocations || []).filter((a) => a.purchaseId !== purchaseId),
        };
      })
    );

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Reversed',
      entityType: 'SupplierPurchase',
      entityId: pur.purchaseNumber,
      summary: `Reversed Stock Taken #${pur.purchaseNumber} from ${pur.dealerName}. Reason: ${cleanReason}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('spur_rev'),
      entityType: 'supplier_purchase',
      action: 'reverse',
      summary: `Reversed ${pur.purchaseNumber}`,
      payload: { targetType: 'supplier_purchase', purchaseId: pur.id, reason: cleanReason },
    });

    showToast({
      type: 'warning',
      title: `Purchase ${pur.purchaseNumber} Reversed`,
      description: `Removed Rs. ${pur.totalAmount.toLocaleString()} from ${pur.dealerName} payable balance.`,
    });
    return { success: true };
  };

  const reverseSupplierPayment = (paymentId: string, reason: string) => {
    if (!canDeleteEntity()) {
      return { success: false, error: 'Unauthorized: Reversing payments requires Manager or Owner privileges.' };
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      return { success: false, error: 'Please provide a clear reversal reason (min 5 characters).' };
    }
    const sp = supplierPayments.find((p) => p.id === paymentId);
    if (!sp) return { success: false, error: 'Supplier payment not found.' };
    if (sp.isReversed) return { success: false, error: 'Supplier payment is already reversed.' };

    const timestamp = formatLocalTimestamp(new Date());
    setSupplierPayments((prev) =>
      prev.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: currentUser.name,
              reversalReason: cleanReason,
            }
          : p
      )
    );

    const allocMap = new Map<string, number>(
      (sp.allocations || []).map((a) => [a.purchaseId, Number(a.amount) || 0] as [string, number])
    );
    if (allocMap.size > 0) {
      setSupplierPurchases((prev) =>
        prev.map((pur) => {
          const dec = allocMap.get(pur.id);
          if (!dec || pur.isReversed) return pur;
          const newPaid = Math.max(0, roundPKR(pur.amountPaid - dec));
          const newOwed = Math.max(0, roundPKR(pur.totalAmount - newPaid));
          return {
            ...pur,
            amountPaid: newPaid,
            balanceOwed: newOwed,
            status: newOwed === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid',
          };
        })
      );
    }

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Reversed',
      entityType: 'SupplierPayment',
      entityId: sp.paymentNumber,
      summary: `Reversed Paid Voucher #${sp.paymentNumber} of Rs. ${sp.amount.toLocaleString()} to ${sp.dealerName}. Reason: ${cleanReason}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('spay_rev'),
      entityType: 'supplier_payment',
      action: 'reverse',
      summary: `Reversed ${sp.paymentNumber}`,
      payload: { targetType: 'supplier_payment', supplierPaymentId: sp.id, reason: cleanReason },
    });

    showToast({
      type: 'warning',
      title: `Payment ${sp.paymentNumber} Reversed`,
      description: `Restored Rs. ${sp.amount.toLocaleString()} to ${sp.dealerName} payable balance.`,
    });
    return { success: true };
  };

  const addMobileUnitsBatch: AppContextType['addMobileUnitsBatch'] = ({ units }) => {
    if (currentUser.role === 'sales_worker' && !currentUser.permissionOverrides?.canAdjustInventory) {
      showToast({
        type: 'error',
        title: 'Access Denied',
        description: 'Adding serialized mobile inventory requires Manager or Owner privileges.',
      });
      return { success: false, addedCount: 0, duplicateImeis: [], error: 'Unauthorized: Manager or Owner privileges required.' };
    }

    if (!units || units.length === 0) {
      return { success: false, addedCount: 0, duplicateImeis: [], error: 'No scanned mobile units provided.' };
    }

    const existingImeiSet = new Set(mobileUnits.map((u) => normalizeImeiDigits(u.imei)));
    const batchSeen = new Set<string>();
    const duplicateImeis: string[] = [];
    const validEntries: typeof units = [];

    for (const u of units) {
      const cleanImei = normalizeImeiDigits(u.imei);
      if (!isValidImeiDigits(cleanImei)) {
        const msg = `Invalid IMEI "${u.imei}". IMEI must be 14 to 16 digits.`;
        showToast({ type: 'error', title: 'Invalid IMEI', description: msg });
        return { success: false, addedCount: 0, duplicateImeis, error: msg };
      }
      if (existingImeiSet.has(cleanImei) || batchSeen.has(cleanImei)) {
        duplicateImeis.push(cleanImei);
        continue;
      }
      batchSeen.add(cleanImei);
      validEntries.push({ ...u, imei: cleanImei });
    }

    if (duplicateImeis.length > 0) {
      const msg = `Duplicate IMEI blocked: ${duplicateImeis.slice(0, 3).join(', ')}${
        duplicateImeis.length > 3 ? ` (+${duplicateImeis.length - 3} more)` : ''
      }. Remove duplicates before saving.`;
      showToast({ type: 'error', title: 'Duplicate IMEI Blocked', description: msg });
      return { success: false, addedCount: 0, duplicateImeis, error: msg };
    }

    let mobCatId = categories.find((c) => c.id === mobileCategory.id || c.name.toLowerCase().includes('mobile'))?.id;
    if (!mobCatId) {
      mobCatId = mobileCategory.id;
      setCategories((prev) => [...prev, mobileCategory]);
    }

    const updatedProducts = [...products];
    const updatedBrands = [...brands];
    const newBrandsCreated: Brand[] = [];
    const usedSkuKeys = new Set(updatedProducts.map((p) => normalizeSkuKey(p.sku)));
    const newProductsCreated: Product[] = [];
    let hasProductUpdates = false;
    const timestamp = formatLocalTimestamp(new Date());
    const dateOnly = formatLocalDate(new Date());

    const createdUnits: MobileUnit[] = [];
    const shelfIncrements = new Map<string, { productId: string; shelfId: string; shelfNumber: string; qty: number }>();

    validEntries.forEach((entry, idx) => {
      const shelfObj = shelves.find((s) => s.id === entry.shelfId) || shelves.find((s) => s.id === mobileShelf.id) || shelves[0];
      const resolvedShelfId = shelfObj?.id || '';
      const resolvedShelfNumber = shelfObj?.shelfNumber || 'Main Counter';
      const cleanBrandInput = (entry.brandName || '').trim();
      let brandObj = cleanBrandInput
        ? updatedBrands.find((b) => b.name.trim().toLowerCase() === cleanBrandInput.toLowerCase())
        : undefined;
      if (cleanBrandInput && !brandObj) {
        brandObj = { id: `brd-${Date.now()}-${idx}`, name: cleanBrandInput, status: 'active' };
        updatedBrands.push(brandObj);
        newBrandsCreated.push(brandObj);
      }

      let prod = entry.productId
        ? updatedProducts.find((p) => p.id === entry.productId)
        : updatedProducts.find(
            (p) =>
              p.trackingType === 'serialized' &&
              p.name.trim().toLowerCase() === entry.modelName.trim().toLowerCase()
          );

      if (!prod) {
        const brandId = brandObj?.id || '';
        const brandName = brandObj?.name || cleanBrandInput;
        const skuSlug = entry.modelName
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
          .slice(0, 14);
        let candidateSku = `MOB-${skuSlug || 'PHONE'}-${Math.floor(100 + Math.random() * 899)}`;
        while (usedSkuKeys.has(normalizeSkuKey(candidateSku))) {
          candidateSku = `MOB-${skuSlug || 'PHONE'}-${Math.floor(1000 + Math.random() * 8999)}`;
        }
        usedSkuKeys.add(normalizeSkuKey(candidateSku));

        prod = {
          id: `prd-mob-${Date.now()}-${idx}`,
          name: entry.modelName.trim(),
          sku: candidateSku,
          barcode: '',
          categoryId: mobCatId!,
          categoryName: 'Mobile Phones (IMEI)',
          brandId,
          brandName,
          unit: 'Unit',
          purchaseCost: roundPKR(entry.purchaseCost),
          sellingPrice: roundPKR(entry.sellingPrice),
          minStockLevel: 2,
          status: 'active',
          trackingType: 'serialized',
          description: `Serialized mobile phone (${[brandName, entry.modelName.trim()].filter(Boolean).join(' ')})`,
          createdAt: dateOnly,
          updatedAt: dateOnly,
        };
        updatedProducts.unshift(prod);
        newProductsCreated.push(prod);
      } else if (prod.trackingType === 'serialized') {
        const nextCost = roundPKR(entry.purchaseCost);
        const nextSell = roundPKR(entry.sellingPrice);
        if ((nextCost > 0 && nextCost !== prod.purchaseCost) || (nextSell > 0 && nextSell !== prod.sellingPrice)) {
          const updatedProd: Product = {
            ...prod,
            purchaseCost: nextCost > 0 ? nextCost : prod.purchaseCost,
            sellingPrice: nextSell > 0 ? nextSell : prod.sellingPrice,
            updatedAt: dateOnly,
          };
          const prodIdx = updatedProducts.findIndex((p) => p.id === prod!.id);
          if (prodIdx >= 0) updatedProducts[prodIdx] = updatedProd;
          prod = updatedProd;
          hasProductUpdates = true;
        }
      }

      const resolvedPhoneType: MobilePhoneType = entry.phoneType || 'iphone';
      const resolvedBh =
        entry.batteryHealth === undefined || entry.batteryHealth === null
          ? null
          : Math.min(100, Math.max(1, Math.round(entry.batteryHealth)));

      const unitObj: MobileUnit = {
        id: `mobu-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        imei: entry.imei,
        productId: prod.id,
        modelName: prod.name,
        brandName: cleanBrandInput || prod.brandName || '',
        phoneType: resolvedPhoneType,
        ram: (entry.ram || '').trim(),
        storage: (entry.storage || '').trim(),
        color: (entry.color || '').trim(),
        batteryHealth: resolvedBh,
        ptaStatus: entry.ptaStatus || 'Non-PTA',
        lotNumber: (entry.lotNumber || '').trim() || `LOT-${dateOnly}`,
        supplier: entry.supplier?.trim() || undefined,
        supplierPhone: entry.supplierPhone?.trim() || undefined,
        supplierDealerId: entry.supplierDealerId?.trim() || undefined,
        supplierPurchaseId: entry.supplierPurchaseId?.trim() || undefined,
        shelfId: resolvedShelfId,
        shelfNumber: resolvedShelfNumber,
        purchaseCost: Math.max(0, roundPKR(entry.purchaseCost)),
        sellingPrice: Math.max(0, roundPKR(entry.sellingPrice)),
        status: 'available',
        addedAt: timestamp,
        addedBy: currentUser.name,
        notes: entry.notes?.trim() || undefined,
        idempotencyKey: generateIdempotencyKey('mobu'),
        sourceType: entry.sourceType || 'wholesale_lot',
        sellerName: entry.sellerName?.trim() || undefined,
        sellerPhone: entry.sellerPhone?.trim() || undefined,
        sellerCnic: entry.sellerCnic?.trim() || undefined,
        isCplcClear: entry.isCplcClear ?? (entry.sourceType === 'customer_purchase' ? false : true),
        cplcStatus: entry.cplcStatus || (entry.isCplcClear ? 'clear' : 'pending'),
      };

      createdUnits.push(unitObj);

      const incKey = `${prod.id}::${resolvedShelfId}`;
      const prevInc = shelfIncrements.get(incKey);
      if (prevInc) {
        prevInc.qty += 1;
      } else {
        shelfIncrements.set(incKey, {
          productId: prod.id,
          shelfId: resolvedShelfId,
          shelfNumber: resolvedShelfNumber,
          qty: 1,
        });
      }
    });

    if (newBrandsCreated.length > 0) setBrands(updatedBrands);
    if (newProductsCreated.length > 0 || hasProductUpdates) setProducts(updatedProducts);
    setMobileUnits((prev) => [...createdUnits, ...prev]);
    createdUnits.forEach((u) => markQueryEntityCreated(u.id));
    newProductsCreated.forEach((p) => markQueryEntityCreated(p.id));

    setInventoryLocations((prevLocs) => {
      const next = [...prevLocs];
      shelfIncrements.forEach((inc) => {
        const idx = next.findIndex((l) => l.productId === inc.productId && l.shelfId === inc.shelfId);
        if (idx >= 0) {
          next[idx] = { ...next[idx], quantity: next[idx].quantity + inc.qty };
        } else {
          next.push({
            id: `inv-mob-${Date.now()}-${inc.productId}`,
            productId: inc.productId,
            shelfId: inc.shelfId,
            shelfNumber: inc.shelfNumber,
            quantity: inc.qty,
          });
        }
      });
      return next;
    });

    const lotLabel = createdUnits[0]?.lotNumber || 'LOT';
    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Created',
      entityType: 'MobileUnit',
      entityId: lotLabel,
      summary: `Scanned & added ${createdUnits.length} serialized phone(s) under Lot ${lotLabel}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('mob_lot'),
      entityType: 'mobile_lot',
      action: 'batch_create',
      summary: `Lot Intake ${lotLabel} - ${createdUnits.length} IMEI unit(s)`,
      payload: { lotNumber: lotLabel, units: createdUnits, newProducts: newProductsCreated },
    });

    showToast({
      type: 'success',
      title: `${createdUnits.length} Phone(s) Added to Stock`,
      description: `Lot ${lotLabel} is now live for IMEI search & POS scanning.`,
    });

    return { success: true, addedCount: createdUnits.length, duplicateImeis: [] };
  };

  const updateMobileUnit = (unitId: string, updates: Partial<MobileUnit>) => {
    if (currentUser.role === 'sales_worker' && !currentUser.permissionOverrides?.canAdjustInventory) {
      return { success: false, error: 'Unauthorized: Manager or Owner privileges required.' };
    }
    const existing = mobileUnits.find((u) => u.id === unitId);
    if (!existing) return { success: false, error: 'Mobile unit not found.' };

    if (updates.status && updates.status !== existing.status) {
      if (updates.status === 'sold') {
        return { success: false, error: 'Cannot mark a phone as sold directly. Use POS checkout.' };
      }
      if (existing.status === 'sold') {
        return { success: false, error: 'Cannot change status of a sold phone directly. Reverse the invoice instead.' };
      }
    }

    const nextUpdates: Partial<MobileUnit> = { ...updates };
    if (updates.imei && updates.imei !== existing.imei) {
      const cleanImei = normalizeImeiDigits(updates.imei);
      if (!isValidImeiDigits(cleanImei)) {
        return { success: false, error: 'IMEI must be 14 to 16 digits.' };
      }
      if (mobileUnits.some((u) => u.id !== unitId && normalizeImeiDigits(u.imei) === cleanImei)) {
        return { success: false, error: `IMEI ${cleanImei} already belongs to another unit.` };
      }
      nextUpdates.imei = cleanImei;
    }

    const nextShelfId = nextUpdates.shelfId || existing.shelfId;
    const nextShelfObj = shelves.find((s) => s.id === nextShelfId);
    const nextShelfNumber = nextShelfObj?.shelfNumber || nextUpdates.shelfNumber || existing.shelfNumber;
    const nextStatus = nextUpdates.status || existing.status;

    if (nextUpdates.shelfId && nextShelfObj) {
      nextUpdates.shelfNumber = nextShelfObj.shelfNumber;
    }

    setMobileUnits((prev) =>
      prev.map((u) =>
        u.id === unitId
          ? {
              ...u,
              ...nextUpdates,
              purchaseCost: nextUpdates.purchaseCost !== undefined ? roundPKR(nextUpdates.purchaseCost) : u.purchaseCost,
              sellingPrice: nextUpdates.sellingPrice !== undefined ? roundPKR(nextUpdates.sellingPrice) : u.sellingPrice,
            }
          : u
      )
    );

    // Keep parent serialized model's catalog price in sync when unit cost/selling price is edited
    if (
      (nextUpdates.purchaseCost !== undefined && roundPKR(nextUpdates.purchaseCost) > 0) ||
      (nextUpdates.sellingPrice !== undefined && roundPKR(nextUpdates.sellingPrice) > 0)
    ) {
      const nextCost =
        nextUpdates.purchaseCost !== undefined ? roundPKR(nextUpdates.purchaseCost) : undefined;
      const nextSell =
        nextUpdates.sellingPrice !== undefined ? roundPKR(nextUpdates.sellingPrice) : undefined;
      const todayStr = formatLocalDate(new Date());
      setProducts((prev) =>
        prev.map((p) =>
          p.id === existing.productId && p.trackingType === 'serialized'
            ? {
                ...p,
                purchaseCost: nextCost && nextCost > 0 ? nextCost : p.purchaseCost,
                sellingPrice: nextSell && nextSell > 0 ? nextSell : p.sellingPrice,
                updatedAt: todayStr,
              }
            : p
        )
      );
    }

    // If purchaseCost changed on a phone linked to an active supplier purchase, adjust that bill by costDelta
    const nextPurchaseCost =
      nextUpdates.purchaseCost !== undefined ? roundPKR(nextUpdates.purchaseCost) : existing.purchaseCost;
    const costDelta = roundPKR(nextPurchaseCost - (existing.purchaseCost || 0));
    if (costDelta !== 0) {
      const linkedPurchase = findLinkedSupplierPurchaseForMobileUnit(existing, supplierPurchases);
      if (linkedPurchase && !linkedPurchase.isReversed) {
        setSupplierPurchases((prev) =>
          prev.map((pur) => {
            if (pur.id !== linkedPurchase.id || pur.isReversed) return pur;
            const nextTotal = Math.max(0, roundPKR(pur.totalAmount + costDelta));
            const nextOwed = Math.max(0, roundPKR(nextTotal - pur.amountPaid));
            const nextStatus: SupplierPurchase['status'] =
              nextOwed === 0 ? 'paid' : pur.amountPaid > 0 ? 'partial' : 'unpaid';
            return {
              ...pur,
              totalAmount: nextTotal,
              balanceOwed: nextOwed,
              status: nextStatus,
            };
          })
        );
      }
    }

    const wasAvailable = existing.status === 'available';
    const isNowAvailable = nextStatus === 'available';
    const shelfChanged = nextShelfId !== existing.shelfId;

    if (wasAvailable !== isNowAvailable || (wasAvailable && isNowAvailable && shelfChanged)) {
      setInventoryLocations((prev) => {
        const next = [...prev];
        const adjustQty = (shelfId: string, shelfNumber: string, delta: number) => {
          const idx = next.findIndex((l) => l.productId === existing.productId && l.shelfId === shelfId);
          if (idx >= 0) {
            next[idx] = { ...next[idx], quantity: Math.max(0, next[idx].quantity + delta) };
          } else if (delta > 0) {
            next.push({
              id: `inv-mob-${Date.now()}-${shelfId}`,
              productId: existing.productId,
              shelfId,
              shelfNumber,
              quantity: delta,
            });
          }
        };

        if (wasAvailable && !isNowAvailable) {
          adjustQty(existing.shelfId, existing.shelfNumber, -1);
        } else if (!wasAvailable && isNowAvailable) {
          adjustQty(nextShelfId, nextShelfNumber, +1);
        } else if (wasAvailable && isNowAvailable && shelfChanged) {
          adjustQty(existing.shelfId, existing.shelfNumber, -1);
          adjustQty(nextShelfId, nextShelfNumber, +1);
        }
        return next;
      });
    }

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('mob_upd'),
      entityType: 'mobile_lot',
      action: 'update',
      summary: `Updated IMEI ${existing.imei} (${existing.modelName})`,
      payload: { unitId, updates: nextUpdates },
    });

    showToast({
      type: 'success',
      title: 'Phone Unit Updated',
      description: `Saved updates for IMEI ${nextUpdates.imei || existing.imei}.`,
    });
    return { success: true };
  };

  return {
    findMobileUnitByImei,
    recordSupplierPurchase,
    recordSupplierPayment,
    reverseSupplierPurchase,
    reverseSupplierPayment,
    addMobileUnitsBatch,
    updateMobileUnit,
  };
}
