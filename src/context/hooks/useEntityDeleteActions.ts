import type React from 'react';
import {
  AuditLog,
  BackendConnectionConfig,
  Brand,
  Category,
  Dealer,
  DealerLoan,
  InventoryLocation,
  MobileUnit,
  Payment,
  Product,
  Sale,
  StockAdjustment,
  StockMovement,
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  ToastMessage,
  User,
} from '../../types';
import {
  adjustPaymentBreakdownToAppliedAmount,
  countOtherMobileUnitsForPurchase,
  findLinkedSupplierPurchaseForMobileUnit,
  planMobileUnitPurchaseReconciliation,
  resolveEffectivePaymentSelection,
  roundPKR,
} from '../../lib/financialEngine';
import {
  deleteSupplierPaymentApi,
  deleteSupplierPurchaseApi,
  generateIdempotencyKey,
} from '../../lib/apiAdapter';
import {
  invalidateAllQueries,
  markQueryEntityDeleted,
  unmarkQueryEntityDeleted,
} from '../../store/useQueryCacheStore';

interface UseEntityDeleteActionsParams {
  currentUser: User;
  isCloudSession: boolean;
  isOnline: boolean;
  backendConfig: BackendConnectionConfig;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  canDeleteEntity: () => boolean;
  purgeLocalHistory: (tokens: Array<string | undefined | null>) => void;
  enqueueOutboxOperation: (params: {
    idempotencyKey: string;
    entityType: SyncOutboxOperation['entityType'];
    action: SyncOutboxOperation['action'];
    summary: string;
    payload: Record<string, unknown>;
    onRollback?: () => void;
  }) => void;
  allUsers: User[];
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  dealers: Dealer[];
  setDealers: React.Dispatch<React.SetStateAction<Dealer[]>>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  brands: Brand[];
  setBrands: React.Dispatch<React.SetStateAction<Brand[]>>;
  sales: Sale[];
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  payments: Payment[];
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  dealerLoans: DealerLoan[];
  setDealerLoans: React.Dispatch<React.SetStateAction<DealerLoan[]>>;
  supplierPurchases: SupplierPurchase[];
  setSupplierPurchases: React.Dispatch<React.SetStateAction<SupplierPurchase[]>>;
  supplierPayments: SupplierPayment[];
  setSupplierPayments: React.Dispatch<React.SetStateAction<SupplierPayment[]>>;
  mobileUnits: MobileUnit[];
  setMobileUnits: React.Dispatch<React.SetStateAction<MobileUnit[]>>;
  setInventoryLocations: React.Dispatch<React.SetStateAction<InventoryLocation[]>>;
  stockMovements: StockMovement[];
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  stockAdjustments: StockAdjustment[];
  setStockAdjustments: React.Dispatch<React.SetStateAction<StockAdjustment[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
}

export function useEntityDeleteActions(params: UseEntityDeleteActionsParams) {
  const {
    currentUser,
    isCloudSession,
    isOnline,
    backendConfig,
    showToast,
    canDeleteEntity,
    purgeLocalHistory,
    enqueueOutboxOperation,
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
  } = params;

  const deleteSale = (saleId: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete invoices.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const sale = sales.find((s) => s.id === saleId);
    if (!sale) return { success: false, error: 'Invoice not found.' };

    const tokens: string[] = [sale.id, sale.invoiceNumber];

    if (!sale.isReversed) {
      const unitIdsToRestore = new Set<string>();
      sale.items.forEach((item) => {
        setInventoryLocations((prev) => {
          const idx = prev.findIndex(
            (l) => l.productId === item.productId && l.shelfId === item.shelfId
          );
          if (idx >= 0) {
            return prev.map((l, i) => (i === idx ? { ...l, quantity: l.quantity + item.quantity } : l));
          }
          return prev;
        });
        (item.mobileUnitIds || []).forEach((uid) => unitIdsToRestore.add(uid));
      });
      if (unitIdsToRestore.size > 0) {
        setMobileUnits((prev) =>
          prev.map((u) =>
            unitIdsToRestore.has(u.id)
              ? {
                ...u,
                status: 'available',
                soldSaleId: undefined,
                soldInvoiceNumber: undefined,
                soldToDealerId: undefined,
                soldToDealerName: undefined,
                soldAt: undefined,
                soldPrice: undefined,
              }
              : u
          )
        );
      }
    }

    const updatedPayments: Payment[] = [];
    for (const p of payments) {
      const allocs = p.allocations || [];
      const matching = allocs.filter((a) => a.saleId === saleId);
      if (matching.length === 0) {
        updatedPayments.push(p);
        continue;
      }
      const remaining = allocs.filter((a) => a.saleId !== saleId);
      if (remaining.length === 0) {
        tokens.push(p.id, p.paymentNumber);
      } else {
        const removedSum = matching.reduce((s, a) => s + a.amount, 0);
        const nextAmount = Math.max(0, p.amount - removedSum);
        if (nextAmount <= 0) {
          tokens.push(p.id, p.paymentNumber);
        } else {
          updatedPayments.push({ ...p, amount: nextAmount, allocations: remaining });
        }
      }
    }
    const prevSalesSnapshot = sales;
    const prevPaymentsSnapshot = payments;
    const prevMobileUnitsSnapshot = mobileUnits;

    setPayments(updatedPayments);
    setSales((prev) => prev.filter((s) => s.id !== saleId));
    markQueryEntityDeleted(saleId);
    purgeLocalHistory(tokens);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('sal_del'),
      entityType: 'sale',
      action: 'delete',
      summary: `Deleted invoice ${sale.invoiceNumber}`,
      payload: { id: saleId },
      onRollback: () => {
        unmarkQueryEntityDeleted(saleId);
        setSales(prevSalesSnapshot);
        setPayments(prevPaymentsSnapshot);
        setMobileUnits(prevMobileUnitsSnapshot);
        if (!sale.isReversed) {
          sale.items.forEach((item) => {
            setInventoryLocations((prev) =>
              prev.map((l) =>
                l.productId === item.productId && l.shelfId === item.shelfId
                  ? { ...l, quantity: Math.max(0, l.quantity - item.quantity) }
                  : l
              )
            );
          });
        }
      },
    });
    showToast({
      type: 'success',
      title: 'Invoice Deleted',
      description: `${sale.invoiceNumber}, linked payments, and history were removed.`,
    });
    return { success: true };
  };

  const deletePayment = (paymentId: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete payments.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const payment = payments.find((p) => p.id === paymentId);
    if (!payment) return { success: false, error: 'Payment not found.' };

    if (!payment.isReversed && payment.allocations && payment.allocations.length > 0) {
      const allocMap = new Map<string, number>();
      payment.allocations.forEach((a) => {
        allocMap.set(a.saleId, (allocMap.get(a.saleId) || 0) + a.amount);
      });
      setSales((prev) =>
        prev.map((s) => {
          const dec = allocMap.get(s.id);
          if (!dec || s.isReversed) return s;
          const nextPaid = Math.max(0, s.amountPaid - dec);
          const nextOut = Math.max(0, s.total - nextPaid);
          const nextStatus: Sale['status'] =
            nextOut <= 0 ? 'paid' : nextPaid > 0 ? 'partial' : 'outstanding';
          return { ...s, amountPaid: nextPaid, outstandingAmount: nextOut, status: nextStatus };
        })
      );
    }

    const prevPaymentsSnapshot = payments;
    const prevSalesSnapshot = sales;

    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
    markQueryEntityDeleted(paymentId);
    purgeLocalHistory([payment.id, payment.paymentNumber]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('pay_del'),
      entityType: 'payment',
      action: 'delete',
      summary: `Deleted payment ${payment.paymentNumber}`,
      payload: { id: paymentId },
      onRollback: () => {
        unmarkQueryEntityDeleted(paymentId);
        setPayments(prevPaymentsSnapshot);
        setSales(prevSalesSnapshot);
      },
    });
    showToast({
      type: 'success',
      title: 'Payment Deleted',
      description: `${payment.paymentNumber} and its history were removed.`,
    });
    return { success: true };
  };

  const deleteDealerLoan = (loanId: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete dealer loans.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const loan = dealerLoans.find((l) => l.id === loanId);
    if (!loan) return { success: false, error: 'Loan not found.' };

    setDealerLoans((prev) => prev.filter((l) => l.id !== loanId));
    markQueryEntityDeleted(loanId);
    purgeLocalHistory([loan.id, loan.loanNumber]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('ln_del'),
      entityType: 'loan',
      action: 'delete',
      summary: `Deleted loan ${loan.loanNumber}`,
      payload: { id: loanId },
      onRollback: () => {
        unmarkQueryEntityDeleted(loanId);
        setDealerLoans((prev) => (prev.some((l) => l.id === loan.id) ? prev : [loan, ...prev]));
      },
    });
    showToast({
      type: 'success',
      title: 'Loan Deleted',
      description: `${loan.loanNumber} and its history were removed.`,
    });
    return { success: true };
  };

  const applySupplierPurchaseDeletionLocally = (
    purchaseId: string,
    currentPayments: SupplierPayment[]
  ): { nextPayments: SupplierPayment[]; removedPaymentTokens: string[] } => {
    const removedPaymentTokens: string[] = [];
    const nextPayments: SupplierPayment[] = [];

    for (const sp of currentPayments) {
      const allocs = sp.allocations || [];
      const matchingAllocs = allocs.filter((a) => a.purchaseId === purchaseId);
      const remainingAllocs = allocs.filter((a) => a.purchaseId !== purchaseId);
      const removedSum = matchingAllocs.reduce((sum, a) => sum + Number(a.amount || 0), 0);

      if (matchingAllocs.length === 0 && sp.purchaseId !== purchaseId) {
        nextPayments.push(sp);
        continue;
      }

      if (remainingAllocs.length === 0 && (sp.purchaseId === purchaseId || sp.amount <= removedSum + 0.01)) {
        removedPaymentTokens.push(sp.id, sp.paymentNumber);
        continue;
      }

      const nextAmount = Math.max(0, roundPKR(sp.amount - removedSum));
      if (nextAmount <= 0) {
        removedPaymentTokens.push(sp.id, sp.paymentNumber);
        continue;
      }

      if (sp.paymentBreakdown && removedSum > 0) {
        const adjustedParts = adjustPaymentBreakdownToAppliedAmount(sp.paymentBreakdown, nextAmount);
        const resolved = resolveEffectivePaymentSelection(
          sp.paymentMethod,
          adjustedParts,
          sp.referenceNumber
        );
        nextPayments.push({
          ...sp,
          amount: nextAmount,
          paymentMethod: resolved.paymentMethod,
          paymentBreakdown: resolved.paymentBreakdown,
          allocations: remainingAllocs,
        });
      } else {
        nextPayments.push({
          ...sp,
          amount: nextAmount,
          allocations: remainingAllocs,
        });
      }
    }

    return { nextPayments, removedPaymentTokens };
  };

  const trimExcessPaymentsLocally = (
    purchaseId: string,
    excessAmount: number,
    currentPayments: SupplierPayment[]
  ): { nextPayments: SupplierPayment[]; removedPaymentTokens: string[] } => {
    let remainingExcess = Math.max(0, roundPKR(excessAmount));
    const removedPaymentTokens: string[] = [];
    if (remainingExcess <= 0) {
      return { nextPayments: currentPayments, removedPaymentTokens };
    }

    const nextPayments: SupplierPayment[] = [];
    for (const sp of currentPayments) {
      if (remainingExcess <= 0) {
        nextPayments.push(sp);
        continue;
      }

      const allocs = sp.allocations || [];
      const targetAlloc = allocs.find((a) => a.purchaseId === purchaseId);
      if (!targetAlloc || targetAlloc.amount <= 0) {
        nextPayments.push(sp);
        continue;
      }

      const deduct = Math.min(remainingExcess, roundPKR(targetAlloc.amount));
      remainingExcess = Math.max(0, roundPKR(remainingExcess - deduct));

      const updatedAllocs = allocs
        .map((a) =>
          a.purchaseId === purchaseId ? { ...a, amount: Math.max(0, roundPKR(a.amount - deduct)) } : a
        )
        .filter((a) => a.amount > 0);

      const nextAmount = Math.max(0, roundPKR(sp.amount - deduct));
      if (nextAmount <= 0 || (updatedAllocs.length === 0 && sp.purchaseId === purchaseId)) {
        removedPaymentTokens.push(sp.id, sp.paymentNumber);
        continue;
      }

      if (sp.paymentBreakdown) {
        const adjustedParts = adjustPaymentBreakdownToAppliedAmount(sp.paymentBreakdown, nextAmount);
        const resolved = resolveEffectivePaymentSelection(
          sp.paymentMethod,
          adjustedParts,
          sp.referenceNumber
        );
        nextPayments.push({
          ...sp,
          amount: nextAmount,
          paymentMethod: resolved.paymentMethod,
          paymentBreakdown: resolved.paymentBreakdown,
          allocations: updatedAllocs,
        });
      } else {
        nextPayments.push({
          ...sp,
          amount: nextAmount,
          allocations: updatedAllocs,
        });
      }
    }

    return { nextPayments, removedPaymentTokens };
  };

  const deleteSupplierPurchase = (purchaseId: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete supplier purchases.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const pur = supplierPurchases.find((p) => p.id === purchaseId);
    if (!pur) return { success: false, error: 'Supplier purchase not found.' };

    const prevPaymentsSnapshot = supplierPayments;
    const prevPurchasesSnapshot = supplierPurchases;
    const { nextPayments, removedPaymentTokens } = applySupplierPurchaseDeletionLocally(
      purchaseId,
      supplierPayments
    );
    setSupplierPayments(nextPayments);
    setSupplierPurchases((prev) => prev.filter((p) => p.id !== purchaseId));
    purgeLocalHistory([pur.id, pur.purchaseNumber, ...removedPaymentTokens]);
    markQueryEntityDeleted(purchaseId);

    if (isCloudSession && isOnline) {
      void deleteSupplierPurchaseApi(purchaseId, backendConfig.apiBaseUrl).then((res) => {
        if (!res.ok) {
          unmarkQueryEntityDeleted(purchaseId);
          setSupplierPayments(prevPaymentsSnapshot);
          setSupplierPurchases(prevPurchasesSnapshot);
          invalidateAllQueries();
          showToast({
            type: 'error',
            title: 'Could Not Delete Purchase',
            description: res.error || 'Server rejected the delete. Record has been restored.',
          });
        } else {
          invalidateAllQueries();
        }
      });
    } else {
      enqueueOutboxOperation({
        idempotencyKey: generateIdempotencyKey('spur_del'),
        entityType: 'supplier_purchase',
        action: 'delete',
        summary: `Deleted supplier purchase ${pur.purchaseNumber}`,
        payload: { id: purchaseId },
      });
    }
    return { success: true };
  };

  const deleteSupplierPayment = (paymentId: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete supplier payments.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const sp = supplierPayments.find((p) => p.id === paymentId);
    if (!sp) return { success: false, error: 'Supplier payment not found.' };

    const prevPurchasesSnapshot = supplierPurchases;
    const prevPaymentsSnapshot = supplierPayments;
    if (!sp.isReversed && (sp.allocations || []).length > 0) {
      const allocMap = new Map<string, number>(
        (sp.allocations || []).map((a) => [a.purchaseId, Number(a.amount) || 0] as [string, number])
      );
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
    setSupplierPayments((prev) => prev.filter((p) => p.id !== paymentId));
    purgeLocalHistory([sp.id, sp.paymentNumber]);
    markQueryEntityDeleted(paymentId);

    if (isCloudSession && isOnline) {
      void deleteSupplierPaymentApi(paymentId, backendConfig.apiBaseUrl).then((res) => {
        if (!res.ok) {
          unmarkQueryEntityDeleted(paymentId);
          setSupplierPurchases(prevPurchasesSnapshot);
          setSupplierPayments(prevPaymentsSnapshot);
          invalidateAllQueries();
          showToast({
            type: 'error',
            title: 'Could Not Delete Payment',
            description: res.error || 'Server rejected the delete. Record has been restored.',
          });
        } else {
          invalidateAllQueries();
        }
      });
    } else {
      enqueueOutboxOperation({
        idempotencyKey: generateIdempotencyKey('spay_del'),
        entityType: 'supplier_payment',
        action: 'delete',
        summary: `Deleted supplier payment ${sp.paymentNumber}`,
        payload: { id: paymentId },
      });
    }
    return { success: true };
  };

  const deleteDealer = (id: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete dealers.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const dealer = dealers.find((d) => d.id === id);
    if (!dealer) return { success: false, error: 'Dealer not found.' };
    if (dealer.isWalkIn) {
      const msg = 'Default Cash Customer cannot be deleted.';
      showToast({ type: 'error', title: 'Protected Account', description: msg });
      return { success: false, error: msg };
    }

    const dealerSales = sales.filter((s) => s.dealerId === id);
    const dealerPayments = payments.filter((p) => p.dealerId === id);
    const dealerLoansList = dealerLoans.filter((l) => l.dealerId === id);
    const dealerSupPurchases = supplierPurchases.filter((p) => p.dealerId === id);
    const dealerSupPayments = supplierPayments.filter((p) => p.dealerId === id);

    const restoreUnits = new Set<string>();
    dealerSales.forEach((sale) => {
      if (!sale.isReversed) {
        sale.items.forEach((item) => {
          setInventoryLocations((prev) =>
            prev.map((l) =>
              l.productId === item.productId && l.shelfId === item.shelfId
                ? { ...l, quantity: l.quantity + item.quantity }
                : l
            )
          );
          (item.mobileUnitIds || []).forEach((uid) => restoreUnits.add(uid));
        });
      }
    });

    setMobileUnits((prev) =>
      prev.map((u) => {
        const clearSupply = u.supplierDealerId === id ? { supplierDealerId: undefined } : {};
        if (restoreUnits.has(u.id) || u.soldToDealerId === id) {
          return {
            ...u,
            ...clearSupply,
            status: 'available',
            soldSaleId: undefined,
            soldInvoiceNumber: undefined,
            soldToDealerId: undefined,
            soldToDealerName: undefined,
            soldAt: undefined,
            soldPrice: undefined,
          };
        }
        return u.supplierDealerId === id ? { ...u, ...clearSupply } : u;
      })
    );

    const tokens = [
      dealer.id,
      dealer.businessName,
      ...dealerSales.flatMap((s) => [s.id, s.invoiceNumber]),
      ...dealerPayments.flatMap((p) => [p.id, p.paymentNumber]),
      ...dealerLoansList.flatMap((l) => [l.id, l.loanNumber]),
      ...dealerSupPurchases.flatMap((p) => [p.id, p.purchaseNumber]),
      ...dealerSupPayments.flatMap((p) => [p.id, p.paymentNumber]),
    ];

    const prevSalesSnapshot = sales;
    const prevPaymentsSnapshot = payments;
    const prevLoansSnapshot = dealerLoans;
    const prevSupPurchasesSnapshot = supplierPurchases;
    const prevSupPaymentsSnapshot = supplierPayments;
    const prevMobileUnitsSnapshot = mobileUnits;

    setSales((prev) => prev.filter((s) => s.dealerId !== id));
    setPayments((prev) => prev.filter((p) => p.dealerId !== id));
    setDealerLoans((prev) => prev.filter((l) => l.dealerId !== id));
    setSupplierPurchases((prev) => prev.filter((p) => p.dealerId !== id));
    setSupplierPayments((prev) => prev.filter((p) => p.dealerId !== id));
    setDealers((prev) => prev.filter((d) => d.id !== id));
    markQueryEntityDeleted(id);
    purgeLocalHistory(tokens);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('dlr_del'),
      entityType: 'dealer',
      action: 'delete',
      summary: `Deleted dealer ${dealer.businessName}`,
      payload: { id },
      onRollback: () => {
        unmarkQueryEntityDeleted(id);
        setDealers((prev) => (prev.some((d) => d.id === dealer.id) ? prev : [dealer, ...prev]));
        setSales(prevSalesSnapshot);
        setPayments(prevPaymentsSnapshot);
        setDealerLoans(prevLoansSnapshot);
        setSupplierPurchases(prevSupPurchasesSnapshot);
        setSupplierPayments(prevSupPaymentsSnapshot);
        setMobileUnits(prevMobileUnitsSnapshot);
      },
    });
    showToast({
      type: 'success',
      title: 'Dealer Deleted',
      description: `${dealer.businessName} and all linked invoices, payments, and history were deleted.`,
    });
    return { success: true };
  };

  const deleteProduct = (id: string) => {
    if (
      !canDeleteEntity() &&
      currentUser.role === 'sales_worker' &&
      !currentUser.permissionOverrides?.canAdjustInventory
    ) {
      const msg = 'Manager or Owner privileges required to delete products.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const prod = products.find((p) => p.id === id);
    if (!prod) return { success: false, error: 'Product not found.' };

    const prodMobiles = mobileUnits.filter((u) => u.productId === id);
    const orphanSaleIds = new Set<string>();
    const nextSales: Sale[] = [];
    for (const s of sales) {
      const remainingItems = s.items.filter((it) => it.productId !== id);
      if (remainingItems.length === 0) {
        orphanSaleIds.add(s.id);
      } else {
        nextSales.push(remainingItems.length === s.items.length ? s : { ...s, items: remainingItems });
      }
    }
    const orphanSales = sales.filter((s) => orphanSaleIds.has(s.id));
    const orphanPaymentIds = new Set<string>();
    const nextPayments = payments.filter((p) => {
      if (!p.allocations || p.allocations.length === 0) return true;
      const keep = p.allocations.some((a) => !orphanSaleIds.has(a.saleId));
      if (!keep) orphanPaymentIds.add(p.id);
      return keep;
    });

    const tokens = [
      prod.id,
      prod.sku,
      prod.name,
      ...prodMobiles.flatMap((m) => [m.id, m.imei]),
      ...orphanSales.flatMap((s) => [s.id, s.invoiceNumber]),
      ...payments.filter((p) => orphanPaymentIds.has(p.id)).flatMap((p) => [p.id, p.paymentNumber]),
    ];

    const prevSalesSnapshot = sales;
    const prevPaymentsSnapshot = payments;
    const prevMovements = stockMovements.filter((m) => m.productId === id);
    const prevAdjustments = stockAdjustments.filter((a) => a.productId === id);
    let removedLocations: InventoryLocation[] = [];

    setSales(nextSales);
    setPayments(nextPayments);
    setMobileUnits((prev) => prev.filter((u) => u.productId !== id));
    setStockMovements((prev) => prev.filter((m) => m.productId !== id));
    setStockAdjustments((prev) => prev.filter((a) => a.productId !== id));
    setInventoryLocations((prev) => {
      removedLocations = prev.filter((l) => l.productId === id);
      return prev.filter((l) => l.productId !== id);
    });
    setProducts((prev) => prev.filter((p) => p.id !== id));
    markQueryEntityDeleted(id);
    prodMobiles.forEach((m) => markQueryEntityDeleted(m.id));
    purgeLocalHistory(tokens);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('prd_del'),
      entityType: 'product',
      action: 'delete',
      summary: `Deleted product ${prod.name}`,
      payload: { id },
      onRollback: () => {
        unmarkQueryEntityDeleted(id);
        prodMobiles.forEach((m) => unmarkQueryEntityDeleted(m.id));
        setProducts((prev) => (prev.some((p) => p.id === prod.id) ? prev : [prod, ...prev]));
        if (prodMobiles.length > 0) {
          setMobileUnits((prev) => {
            const existing = new Set(prev.map((u) => u.id));
            return [...prodMobiles.filter((u) => !existing.has(u.id)), ...prev];
          });
        }
        if (removedLocations.length > 0) {
          setInventoryLocations((prev) => {
            const existing = new Set(prev.map((l) => l.id));
            return [...removedLocations.filter((l) => !existing.has(l.id)), ...prev];
          });
        }
        if (prevMovements.length > 0) {
          setStockMovements((prev) => [...prevMovements, ...prev]);
        }
        if (prevAdjustments.length > 0) {
          setStockAdjustments((prev) => [...prevAdjustments, ...prev]);
        }
        setSales(prevSalesSnapshot);
        setPayments(prevPaymentsSnapshot);
      },
    });
    showToast({
      type: 'success',
      title: 'Product Deleted',
      description: `${prod.name} and its history were removed.`,
    });
    return { success: true };
  };

  const deleteMobileUnit = (unitId: string) => {
    if (
      !canDeleteEntity() &&
      currentUser.role === 'sales_worker' &&
      !currentUser.permissionOverrides?.canAdjustInventory
    ) {
      const msg = 'Manager or Owner privileges required to delete serialized phones.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const unit = mobileUnits.find((u) => u.id === unitId);
    if (!unit) return { success: false, error: 'Phone unit not found.' };
    if (unit.status === 'sold') {
      const msg = `IMEI ${unit.imei} is marked SOLD${unit.soldInvoiceNumber ? ` on ${unit.soldInvoiceNumber}` : ''
        }. Reverse or delete the linked invoice before deleting this unit.`;
      showToast({ type: 'error', title: 'Cannot Delete Sold Phone', description: msg });
      return { success: false, error: msg };
    }

    if (unit.status === 'available') {
      setInventoryLocations((prev) =>
        prev.map((l) =>
          l.productId === unit.productId && l.shelfId === unit.shelfId
            ? { ...l, quantity: Math.max(0, l.quantity - 1) }
            : l
        )
      );
    }

    const historyTokens: string[] = [unit.id, unit.imei];
    let ledgerSummaryNote = '';

    const linkedPur = findLinkedSupplierPurchaseForMobileUnit(unit, supplierPurchases);
    if (linkedPur) {
      const otherLinkedUnitsCount = countOtherMobileUnitsForPurchase(unit, linkedPur, mobileUnits);
      const plan = planMobileUnitPurchaseReconciliation({
        unit,
        purchase: linkedPur,
        otherLinkedUnitsCount,
      });

      if (plan.mode === 'delete_purchase') {
        const { nextPayments, removedPaymentTokens } = applySupplierPurchaseDeletionLocally(
          linkedPur.id,
          supplierPayments
        );
        setSupplierPayments(nextPayments);
        setSupplierPurchases((prev) => prev.filter((p) => p.id !== linkedPur.id));
        historyTokens.push(linkedPur.id, linkedPur.purchaseNumber, ...removedPaymentTokens);
        ledgerSummaryNote = ` Linked supplier bill ${linkedPur.purchaseNumber} was also removed from Payable Khata.`;
      } else {
        setSupplierPurchases((prev) =>
          prev.map((p) =>
            p.id === linkedPur.id
              ? {
                ...p,
                totalAmount: plan.nextTotal,
                amountPaid: plan.nextAmountPaid,
                balanceOwed: plan.nextBalanceOwed,
                status: plan.nextStatus,
                itemsSummary: plan.nextSummary ?? p.itemsSummary,
              }
              : p
          )
        );
        if (plan.excessPaid > 0) {
          const { nextPayments, removedPaymentTokens } = trimExcessPaymentsLocally(
            linkedPur.id,
            plan.excessPaid,
            supplierPayments
          );
          setSupplierPayments(nextPayments);
          historyTokens.push(...removedPaymentTokens);
        }
        ledgerSummaryNote = ` Supplier bill ${linkedPur.purchaseNumber} was adjusted to Rs. ${plan.nextTotal.toLocaleString()}.`;
      }
    }

    const prevSupPurchasesSnapshot = supplierPurchases;
    const prevSupPaymentsSnapshot = supplierPayments;

    setMobileUnits((prev) => prev.filter((u) => u.id !== unitId));
    markQueryEntityDeleted(unitId);
    purgeLocalHistory(historyTokens);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('mob_del'),
      entityType: 'mobile_lot',
      action: 'delete',
      summary: `Deleted IMEI ${unit.imei}`,
      payload: { unitId },
      onRollback: () => {
        unmarkQueryEntityDeleted(unitId);
        setMobileUnits((prev) => (prev.some((u) => u.id === unit.id) ? prev : [unit, ...prev]));
        if (unit.status === 'available') {
          setInventoryLocations((prev) =>
            prev.map((l) =>
              l.productId === unit.productId && l.shelfId === unit.shelfId
                ? { ...l, quantity: l.quantity + 1 }
                : l
            )
          );
        }
        if (linkedPur) {
          setSupplierPurchases(prevSupPurchasesSnapshot);
          setSupplierPayments(prevSupPaymentsSnapshot);
        }
      },
    });
    showToast({
      type: 'success',
      title: 'Phone Deleted',
      description: `IMEI ${unit.imei} and its history were removed.${ledgerSummaryNote}`,
    });
    return { success: true };
  };

  const deleteCategory = (id: string) => {
    if (!canDeleteEntity() && currentUser.role === 'sales_worker') {
      const msg = 'Manager or Owner privileges required to delete categories.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const cat = categories.find((c) => c.id === id);
    if (!cat) return { success: false, error: 'Category not found.' };

    setProducts((prev) =>
      prev.map((p) => (p.categoryId === id ? { ...p, categoryId: '', categoryName: '' } : p))
    );
    setCategories((prev) => prev.filter((c) => c.id !== id));
    purgeLocalHistory([cat.id, cat.name]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('cat_del'),
      entityType: 'category',
      action: 'delete',
      summary: `Deleted category ${cat.name}`,
      payload: { id },
    });
    showToast({
      type: 'success',
      title: 'Category Deleted',
      description: `${cat.name} and its history were removed.`,
    });
    return { success: true };
  };

  const deleteBrand = (id: string) => {
    if (!canDeleteEntity() && currentUser.role === 'sales_worker') {
      const msg = 'Manager or Owner privileges required to delete brands.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const brand = brands.find((b) => b.id === id);
    if (!brand) return { success: false, error: 'Brand not found.' };

    setProducts((prev) =>
      prev.map((p) => (p.brandId === id ? { ...p, brandId: '', brandName: '' } : p))
    );
    setBrands((prev) => prev.filter((b) => b.id !== id));
    purgeLocalHistory([brand.id, brand.name]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('brd_del'),
      entityType: 'brand',
      action: 'delete',
      summary: `Deleted brand ${brand.name}`,
      payload: { id },
    });
    showToast({
      type: 'success',
      title: 'Brand Deleted',
      description: `${brand.name} and its history were removed.`,
    });
    return { success: true };
  };

  const deleteEmployee = (id: string) => {
    if (currentUser.role !== 'owner') {
      const msg = 'Only the Shop Owner can delete staff members.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const target = allUsers.find((u) => u.id === id);
    if (!target) return { success: false, error: 'Staff member not found.' };
    if (target.id === currentUser.id) {
      const msg = 'You cannot delete your own owner account.';
      showToast({ type: 'error', title: 'Action Blocked', description: msg });
      return { success: false, error: msg };
    }

    setAllUsers((prev) => prev.filter((u) => u.id !== id));
    purgeLocalHistory([target.id, target.name, target.email]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('emp_del'),
      entityType: 'employee',
      action: 'delete',
      summary: `Removed staff member ${target.name}`,
      payload: { id },
    });
    showToast({
      type: 'success',
      title: 'Staff Removed',
      description: `${target.name} and related history were removed.`,
    });
    return { success: true };
  };

  const deleteStockMovement = (id: string) => {
    if (!canDeleteEntity() && currentUser.role === 'sales_worker') {
      const msg = 'Manager or Owner privileges required.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const mov = stockMovements.find((m) => m.id === id);
    if (!mov) return { success: false, error: 'Movement record not found.' };

    setStockMovements((prev) => prev.filter((m) => m.id !== id));
    purgeLocalHistory([mov.id]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('mov_del'),
      entityType: 'stock',
      action: 'delete',
      summary: `Deleted stock movement ${mov.productName}`,
      payload: { id, kind: 'movement' },
    });
    showToast({ type: 'success', title: 'Movement Deleted' });
    return { success: true };
  };

  const deleteStockAdjustment = (id: string) => {
    if (!canDeleteEntity() && currentUser.role === 'sales_worker') {
      const msg = 'Manager or Owner privileges required.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const adj = stockAdjustments.find((a) => a.id === id);
    if (!adj) return { success: false, error: 'Adjustment record not found.' };

    setStockAdjustments((prev) => prev.filter((a) => a.id !== id));
    purgeLocalHistory([adj.id]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('adj_del'),
      entityType: 'stock',
      action: 'delete',
      summary: `Deleted stock adjustment ${adj.productName}`,
      payload: { id, kind: 'adjustment' },
    });
    showToast({ type: 'success', title: 'Adjustment Deleted' });
    return { success: true };
  };

  const deleteAuditLog = (id: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Owner or Manager can delete audit logs.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    setAuditLogs((prev) => prev.filter((l) => l.id !== id));
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('aud_del'),
      entityType: 'audit',
      action: 'delete',
      summary: 'Deleted audit log entry',
      payload: { id },
    });
    showToast({ type: 'success', title: 'History Entry Deleted' });
    return { success: true };
  };

  const clearAuditLogs = () => {
    if (!canDeleteEntity()) {
      const msg = 'Only Owner or Manager can clear audit history.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    setAuditLogs([]);
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('aud_clr'),
      entityType: 'audit',
      action: 'delete',
      summary: 'Cleared all audit history',
      payload: { clearAll: true },
    });
    showToast({ type: 'success', title: 'Audit History Cleared' });
    return { success: true };
  };

  return {
    deleteSale,
    deletePayment,
    deleteDealerLoan,
    deleteSupplierPurchase,
    deleteSupplierPayment,
    deleteDealer,
    deleteProduct,
    deleteMobileUnit,
    deleteCategory,
    deleteBrand,
    deleteEmployee,
    deleteStockMovement,
    deleteStockAdjustment,
    deleteAuditLog,
    clearAuditLogs,
  };
}
