import { useCallback } from 'react';
import type React from 'react';
import {
  AuditLog,
  BackendConnectionConfig,
  ClosedShiftPostingMode,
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
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  ToastMessage,
  User,
} from '../../types';
import {
  computeDayCashBreakdown,
  computeDayOwnerCashMovements,
  computeExpectedClosingCash,
  computeExpensesForDate,
  roundPKR,
  verifyFinancialIntegrity,
} from '../../lib/financialEngine';
import {
  buildNextBusinessDayTimestamp,
  formatLocalDate,
  formatLocalTimestamp,
  isValidBusinessTimestamp,
} from '../../lib/dateUtils';
import { deleteExpenseApi, deleteOwnerCapitalApi, generateIdempotencyKey } from '../../lib/apiAdapter';
import {
  invalidateAllQueries,
  markQueryEntityDeleted,
  unmarkQueryEntityDeleted,
} from '../../store/useQueryCacheStore';
import { canUserReverseOrDeleteTransactions } from '../../lib/hardening';
import { nextSequentialDocNumber } from '../../lib/outboxHelpers';
import type { AppContextType } from '../appContextTypes';

interface UseRegisterAndFinanceActionsParams {
  currentUser: User;
  isCloudSession: boolean;
  isOnline: boolean;
  backendConfig: BackendConnectionConfig;
  resolvedFeatures: ResolvedFeatureMap;
  isFeatureEnabled: (key: FeatureKey) => boolean;
  openUpgradeModal: (key: FeatureKey) => void;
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
  canDeleteEntity: () => boolean;
  purgeLocalHistory: (tokens: Array<string | undefined | null>) => void;
  dealers: Dealer[];
  sales: Sale[];
  dealerLoans: DealerLoan[];
  payments: Payment[];
  mobileUnits: MobileUnit[];
  products: Product[];
  inventoryLocations: InventoryLocation[];
  supplierPurchases: SupplierPurchase[];
  supplierPayments: SupplierPayment[];
  supplierPaymentsRef: React.MutableRefObject<SupplierPayment[]>;
  expenses: Expense[];
  expensesRef: React.MutableRefObject<Expense[]>;
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  ownerCapitalEntries: OwnerCapitalEntry[];
  ownerCapitalRef: React.MutableRefObject<OwnerCapitalEntry[]>;
  setOwnerCapitalEntries: React.Dispatch<React.SetStateAction<OwnerCapitalEntry[]>>;
  dailyRegistersRef: React.MutableRefObject<DailyRegister[]>;
  setDailyRegisters: React.Dispatch<React.SetStateAction<DailyRegister[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
}

export function useRegisterAndFinanceActions(params: UseRegisterAndFinanceActionsParams) {
  const {
    currentUser,
    isCloudSession,
    isOnline,
    backendConfig,
    resolvedFeatures,
    isFeatureEnabled,
    openUpgradeModal,
    showToast,
    logAudit,
    enqueueOutboxOperation,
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
  } = params;

  const canManageClosedRegister = useCallback(
    () => canUserReverseOrDeleteTransactions(currentUser),
    [currentUser]
  );

  const getClosedRegisterForDate = useCallback(
    (businessDate: string): DailyRegister | undefined =>
      dailyRegistersRef.current.find(
        (r) => r.businessDate === businessDate && r.status === 'closed'
      ),
    [dailyRegistersRef]
  );

  const applyReopenRegister = useCallback(
    (id: string): { success: boolean; businessDate?: string; error?: string } => {
      if (!canManageClosedRegister()) {
        return {
          success: false,
          error: 'Only Owner or Manager can reopen a closed day.',
        };
      }
      const target = dailyRegistersRef.current.find((r) => r.id === id);
      if (!target) return { success: false, error: 'Register not found.' };

      const nextList = dailyRegistersRef.current.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'open' as const,
              actualClosingCash: null,
              variance: null,
              closedById: null,
              closedByName: null,
              closedAt: null,
            }
          : r
      );
      dailyRegistersRef.current = nextList;
      setDailyRegisters(nextList);
      logAudit('Updated', 'DailyRegister', id, `Reopened daily register (${target.businessDate})`);
      enqueueOutboxOperation({
        idempotencyKey: generateIdempotencyKey('reg_reopen'),
        entityType: 'daily_register',
        action: 'update',
        summary: `Reopened daily register (${target.businessDate})`,
        payload: { id, action: 'reopen' },
      });
      return { success: true, businessDate: target.businessDate };
    },
    [canManageClosedRegister, dailyRegistersRef, setDailyRegisters, enqueueOutboxOperation, logAudit]
  );

  const resolveTransactionTimestamp = useCallback(
    (
      requestedTimestamp?: string,
      closedShiftMode?: ClosedShiftPostingMode
    ): { ok: boolean; timestamp?: string; error?: string } => {
      if (requestedTimestamp && isValidBusinessTimestamp(requestedTimestamp)) {
        return { ok: true, timestamp: requestedTimestamp.trim() };
      }

      const now = new Date();
      const todayDate = formatLocalDate(now);
      if (closedShiftMode === 'next_business_day') {
        return { ok: true, timestamp: buildNextBusinessDayTimestamp(todayDate) };
      }
      if (closedShiftMode === 'reopen_today') {
        const closedReg = getClosedRegisterForDate(todayDate);
        if (closedReg) {
          const reopened = applyReopenRegister(closedReg.id);
          if (!reopened.success) {
            return { ok: false, error: reopened.error || 'Unable to reopen closed shift.' };
          }
        }
      }
      return { ok: true, timestamp: formatLocalTimestamp(now) };
    },
    [applyReopenRegister, getClosedRegisterForDate]
  );

  const runFinancialIntegrityCheck = () => {
    return verifyFinancialIntegrity({
      dealers,
      sales,
      loans: dealerLoans,
      payments,
      mobileUnits,
      products,
      inventoryLocations,
      supplierPurchases,
      supplierPayments,
      expenses,
      ownerCapitalEntries,
    });
  };

  const addExpense: AppContextType['addExpense'] = (expenseData) => {
    if (!isFeatureEnabled('expenses.management')) {
      const msg = 'Expense Management add-on is not enabled for this workspace.';
      openUpgradeModal('expenses.management');
      return { success: false, error: msg };
    }
    const cleanTitle = (expenseData.title || '').trim();
    if (!cleanTitle) {
      return { success: false, error: 'Please enter an expense title or description.' };
    }
    const cleanAmount = roundPKR(Number(expenseData.amount));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      return { success: false, error: 'Expense amount must be greater than zero.' };
    }
    const cleanDate =
      expenseData.expenseDate && /^\d{4}-\d{2}-\d{2}$/.test(expenseData.expenseDate.trim())
        ? expenseData.expenseDate.trim()
        : formatLocalDate(new Date());

    const expenseNumber = nextSequentialDocNumber(
      'EXP',
      7000,
      expensesRef.current.map((e) => e.expenseNumber)
    );

    const newExpense: Expense = {
      id: `exp-${Date.now()}`,
      expenseNumber,
      category: expenseData.category,
      title: cleanTitle,
      amount: cleanAmount,
      paymentMethod: expenseData.paymentMethod,
      expenseDate: cleanDate,
      recordedAt: formatLocalTimestamp(new Date()),
      recordedById: currentUser.id,
      recordedByName: currentUser.name,
      referenceNumber: (expenseData.referenceNumber || '').trim() || undefined,
      notes: (expenseData.notes || '').trim() || undefined,
      syncStatus: isCloudSession ? 'pending_sync' : 'synced',
    };

    expensesRef.current = [newExpense, ...expensesRef.current];
    setExpenses((prev) => [newExpense, ...prev]);

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Created',
      entityType: 'Expense',
      entityId: expenseNumber,
      summary: `Recorded ${expenseData.category} expense ${expenseNumber} ("${cleanTitle}") — Rs. ${cleanAmount.toLocaleString()} via ${expenseData.paymentMethod}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('exp'),
      entityType: 'expense',
      action: 'create',
      summary: `${expenseNumber} · ${cleanTitle} · Rs. ${cleanAmount.toLocaleString()}`,
      payload: newExpense as unknown as Record<string, unknown>,
    });

    showToast({
      type: 'success',
      title: `Expense ${expenseNumber} Saved`,
      description: `Rs. ${cleanAmount.toLocaleString()} recorded under ${expenseData.category} (${expenseData.paymentMethod}).`,
    });
    return { success: true, expense: newExpense };
  };

  const reverseExpense: AppContextType['reverseExpense'] = (expenseId, reason) => {
    if (!canDeleteEntity()) {
      return { success: false, error: 'Unauthorized: Reversing expenses requires Manager or Owner privileges.' };
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      return { success: false, error: 'Please provide a clear reversal reason (min 5 characters).' };
    }
    const target = expensesRef.current.find((e) => e.id === expenseId);
    if (!target) return { success: false, error: 'Expense record not found.' };
    if (target.isReversed) return { success: false, error: 'This expense is already reversed.' };

    const timestamp = formatLocalTimestamp(new Date());
    setExpenses((prev) =>
      prev.map((e) =>
        e.id === expenseId
          ? {
              ...e,
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: currentUser.name,
              reversalReason: cleanReason,
            }
          : e
      )
    );

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Reversed',
      entityType: 'Expense',
      entityId: target.expenseNumber,
      summary: `Reversed expense ${target.expenseNumber} ("${target.title}") of Rs. ${target.amount.toLocaleString()}. Reason: ${cleanReason}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('exp_rev'),
      entityType: 'expense',
      action: 'reverse',
      summary: `Reversed ${target.expenseNumber}`,
      payload: { targetType: 'expense', expenseId: target.id, reason: cleanReason },
    });

    showToast({
      type: 'warning',
      title: `Expense ${target.expenseNumber} Reversed`,
      description: `Restored Rs. ${target.amount.toLocaleString()} from ${target.category}.`,
    });
    return { success: true };
  };

  const deleteExpense: AppContextType['deleteExpense'] = (expenseId) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete expense entries.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const target = expensesRef.current.find((e) => e.id === expenseId);
    if (!target) return { success: false, error: 'Expense not found.' };

    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
    purgeLocalHistory([target.id, target.expenseNumber]);
    markQueryEntityDeleted(expenseId);

    if (isCloudSession && isOnline) {
      void deleteExpenseApi(expenseId, backendConfig.apiBaseUrl).then((res) => {
        if (!res.ok) {
          // Revert optimistic delete and notify user on server error
          unmarkQueryEntityDeleted(expenseId);
          setExpenses((prev) => (prev.some((e) => e.id === target.id) ? prev : [target, ...prev]));
          invalidateAllQueries();
          showToast({
            type: 'error',
            title: 'Could Not Delete Expense',
            description: res.error || 'Server rejected the delete. Record has been restored.',
          });
        } else {
          invalidateAllQueries();
        }
      });
    } else {
      enqueueOutboxOperation({
        idempotencyKey: generateIdempotencyKey('exp_del'),
        entityType: 'expense',
        action: 'delete',
        summary: `Deleted expense ${target.expenseNumber}`,
        payload: { id: expenseId },
      });
    }
    return { success: true };
  };

  const addOwnerCapitalEntry: AppContextType['addOwnerCapitalEntry'] = (entryData) => {
    if (!isFeatureEnabled('cash.owner_drawings')) {
      return { success: false, error: 'Owner Drawings & Capital Returns module is not enabled.' };
    }
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can record profit drawings or capital deposits.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const cleanAmount = roundPKR(Number(entryData.amount));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      return { success: false, error: 'Amount must be greater than zero.' };
    }
    const cleanDate =
      entryData.entryDate && /^\d{4}-\d{2}-\d{2}$/.test(entryData.entryDate.trim())
        ? entryData.entryDate.trim()
        : formatLocalDate(new Date());

    const entryNumber = nextSequentialDocNumber(
      'OWN',
      8000,
      ownerCapitalRef.current.map((o) => o.entryNumber)
    );

    const newEntry: OwnerCapitalEntry = {
      id: `own-${Date.now()}`,
      entryNumber,
      entryType: entryData.entryType,
      amount: cleanAmount,
      paymentMethod: entryData.paymentMethod,
      entryDate: cleanDate,
      recordedAt: formatLocalTimestamp(new Date()),
      recordedById: currentUser.id,
      recordedByName: currentUser.name,
      notes: (entryData.notes || '').trim() || undefined,
      syncStatus: isCloudSession ? 'pending_sync' : 'synced',
    };

    ownerCapitalRef.current = [newEntry, ...ownerCapitalRef.current];
    setOwnerCapitalEntries((prev) => [newEntry, ...prev]);

    const verbLabel = entryData.entryType === 'withdrawal' ? 'Profit Withdrawal' : 'Capital Returned';
    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Created',
      entityType: 'OwnerCapital',
      entityId: entryNumber,
      summary: `Owner ${verbLabel} ${entryNumber} — Rs. ${cleanAmount.toLocaleString()} (${entryData.paymentMethod})`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('own'),
      entityType: 'owner_capital',
      action: 'create',
      summary: `${entryNumber} · ${verbLabel} · Rs. ${cleanAmount.toLocaleString()}`,
      payload: newEntry as unknown as Record<string, unknown>,
    });

    showToast({
      type: 'success',
      title: `${verbLabel} Recorded (${entryNumber})`,
      description: `Rs. ${cleanAmount.toLocaleString()} via ${entryData.paymentMethod}${
        entryData.paymentMethod === 'Cash' ? ' — Daily Closing Cash Drawer updated.' : '.'
      }`,
    });
    return { success: true, entry: newEntry };
  };

  const reverseOwnerCapitalEntry: AppContextType['reverseOwnerCapitalEntry'] = (entryId, reason) => {
    if (!canDeleteEntity()) {
      return { success: false, error: 'Unauthorized: Reversing owner entries requires Manager or Owner privileges.' };
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      return { success: false, error: 'Please provide a clear reversal reason (min 5 characters).' };
    }
    const target = ownerCapitalRef.current.find((o) => o.id === entryId);
    if (!target) return { success: false, error: 'Owner entry not found.' };
    if (target.isReversed) return { success: false, error: 'This owner entry is already reversed.' };

    const timestamp = formatLocalTimestamp(new Date());
    setOwnerCapitalEntries((prev) =>
      prev.map((o) =>
        o.id === entryId
          ? {
              ...o,
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: currentUser.name,
              reversalReason: cleanReason,
            }
          : o
      )
    );

    const newAudit: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: formatLocalTimestamp(new Date(), true),
      actorId: currentUser.id,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actionVerb: 'Reversed',
      entityType: 'OwnerCapital',
      entityId: target.entryNumber,
      summary: `Reversed Owner ${
        target.entryType === 'withdrawal' ? 'Withdrawal' : 'Deposit'
      } ${target.entryNumber} of Rs. ${target.amount.toLocaleString()}. Reason: ${cleanReason}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('own_rev'),
      entityType: 'owner_capital',
      action: 'reverse',
      summary: `Reversed ${target.entryNumber}`,
      payload: { targetType: 'owner_capital', ownerEntryId: target.id, reason: cleanReason },
    });

    showToast({
      type: 'warning',
      title: `Entry ${target.entryNumber} Reversed`,
      description: `Reverted Rs. ${target.amount.toLocaleString()} owner ${target.entryType}.`,
    });
    return { success: true };
  };

  const deleteOwnerCapitalEntry: AppContextType['deleteOwnerCapitalEntry'] = (entryId) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Store Owner or authorized Manager can delete owner entries.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const target = ownerCapitalRef.current.find((o) => o.id === entryId);
    if (!target) return { success: false, error: 'Owner entry not found.' };

    setOwnerCapitalEntries((prev) => prev.filter((o) => o.id !== entryId));
    purgeLocalHistory([target.id, target.entryNumber]);

    if (isCloudSession && isOnline) {
      void deleteOwnerCapitalApi(entryId, backendConfig.apiBaseUrl);
    } else {
      enqueueOutboxOperation({
        idempotencyKey: generateIdempotencyKey('own_del'),
        entityType: 'owner_capital',
        action: 'delete',
        summary: `Deleted owner entry ${target.entryNumber}`,
        payload: { id: entryId },
      });
    }
    showToast({
      type: 'success',
      title: 'Owner Entry Deleted',
      description: `${target.entryNumber} was removed.`,
    });
    return { success: true };
  };

  const openDailyRegister = (regParams: {
    businessDate: string;
    openingCash: number;
    openingNotes?: string;
  }) => {
    const cleanDate = (regParams.businessDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return { success: false, error: 'Invalid date format.' };
    }
    const existing = dailyRegistersRef.current.find((r) => r.businessDate === cleanDate);
    if (existing) {
      const msg =
        existing.status === 'open'
          ? `Register for ${cleanDate} is already open.`
          : `Register for ${cleanDate} is already closed. Reopen it first if needed.`;
      showToast({ type: 'warning', title: 'Register Already Exists', description: msg });
      return { success: false, error: msg };
    }

    const openingCash = Math.max(0, roundPKR(Number(regParams.openingCash || 0)));
    const newId = `reg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nowStr = formatLocalTimestamp(new Date());

    const reg: DailyRegister = {
      id: newId,
      businessDate: cleanDate,
      status: 'open',
      openingCash,
      openedById: currentUser.id,
      openedByName: currentUser.name,
      openedAt: nowStr,
      openingNotes: (regParams.openingNotes || '').trim(),
      cashSalesTotal: 0,
      cashPaymentsReceived: 0,
      cashLoansGiven: 0,
      cashSupplierPayments: 0,
      cashExpenses: 0,
      expectedClosingCash: openingCash,
      actualClosingCash: null,
      variance: null,
      closedById: null,
      closedByName: null,
      closedAt: null,
      closingNotes: '',
    };

    const nextList = [reg, ...dailyRegistersRef.current];
    dailyRegistersRef.current = nextList;
    setDailyRegisters(nextList);
    logAudit(
      'Created',
      'DailyRegister',
      reg.id,
      `Opened counter (${cleanDate}) with Rs. ${openingCash.toLocaleString()}`
    );
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('reg_open'),
      entityType: 'daily_register',
      action: 'create',
      summary: `Opened daily register (${cleanDate})`,
      payload: {
        id: reg.id,
        businessDate: cleanDate,
        openingCash,
        openingNotes: reg.openingNotes,
      },
    });
    showToast({
      type: 'success',
      title: 'Counter Opened',
      description: `${cleanDate} opened with Rs. ${openingCash.toLocaleString()}`,
    });
    return { success: true, register: reg };
  };

  const updateDailyRegisterOpening = (
    id: string,
    regParams: { openingCash: number; openingNotes?: string }
  ) => {
    const target = dailyRegistersRef.current.find((r) => r.id === id);
    if (!target) return { success: false, error: 'Register not found.' };
    if (target.status === 'closed') {
      const msg = 'Reopen the closed register first before updating Opening Cash.';
      showToast({ type: 'warning', title: 'Register Is Closed', description: msg });
      return { success: false, error: msg };
    }

    const openingCash = Math.max(0, roundPKR(Number(regParams.openingCash ?? target.openingCash)));
    const openingNotes =
      regParams.openingNotes !== undefined ? regParams.openingNotes.trim() : target.openingNotes;

    const expensesEnabled = resolvedFeatures['expenses.management']?.state === 'enabled';
    const ownerDrawingsEnabled = resolvedFeatures['cash.owner_drawings']?.state === 'enabled';
    const extraExpenses = expensesEnabled ? Math.max(0, roundPKR(Number(target.cashExpenses || 0))) : 0;
    const openExpBreakdown = computeExpensesForDate({
      businessDate: target.businessDate,
      expenses,
      overrideRegisterExpenses: extraExpenses,
      expensesEnabled,
    });
    const openOwnerMoves = ownerDrawingsEnabled
      ? computeDayOwnerCashMovements(ownerCapitalEntries, target.businessDate)
      : { ownerCashAdded: 0, ownerDrawingsCash: 0 };

    const breakdown = computeDayCashBreakdown({
      businessDate: target.businessDate,
      payments,
      dealerLoans,
      supplierPayments: supplierPaymentsRef.current,
    });
    const expectedClosingCash = computeExpectedClosingCash({
      openingCash,
      cashSalesTotal: breakdown.cashSalesTotal,
      cashPaymentsReceived: breakdown.cashPaymentsReceived,
      ownerCashAdded: openOwnerMoves.ownerCashAdded,
      cashLoansGiven: breakdown.cashLoansGiven,
      cashSupplierPayments: breakdown.cashSupplierPayments,
      cashExpenses: openExpBreakdown.cashExpensesTotal,
      ownerDrawingsCash: openOwnerMoves.ownerDrawingsCash,
    });

    const updated: DailyRegister = {
      ...target,
      openingCash,
      openingNotes,
      cashSalesTotal: breakdown.cashSalesTotal,
      cashPaymentsReceived: breakdown.cashPaymentsReceived,
      cashLoansGiven: breakdown.cashLoansGiven,
      cashSupplierPayments: breakdown.cashSupplierPayments,
      expectedClosingCash,
    };

    const nextList = dailyRegistersRef.current.map((r) => (r.id === id ? updated : r));
    dailyRegistersRef.current = nextList;
    setDailyRegisters(nextList);

    logAudit(
      'Updated',
      'DailyRegister',
      id,
      `Updated opening cash (${target.businessDate}) to Rs. ${openingCash.toLocaleString()}`
    );
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('reg_open_edit'),
      entityType: 'daily_register',
      action: 'update',
      summary: `Updated opening cash (${target.businessDate})`,
      payload: { id, openingCash, openingNotes },
    });
    showToast({
      type: 'success',
      title: 'Opening Cash Updated',
      description: `${target.businessDate} opening set to Rs. ${openingCash.toLocaleString()}`,
    });
    return { success: true, register: updated };
  };

  const closeDailyRegister = (
    id: string,
    regParams: { cashExpenses: number; actualClosingCash: number; closingNotes?: string }
  ) => {
    const target = dailyRegistersRef.current.find((r) => r.id === id);
    if (!target) return { success: false, error: 'Register not found.' };

    const breakdown = computeDayCashBreakdown({
      businessDate: target.businessDate,
      payments,
      dealerLoans,
      supplierPayments: supplierPaymentsRef.current,
    });

    const expensesEnabled = resolvedFeatures['expenses.management']?.state === 'enabled';
    const ownerDrawingsEnabled = resolvedFeatures['cash.owner_drawings']?.state === 'enabled';
    const cashExpenses = expensesEnabled ? Math.max(0, roundPKR(Number(regParams.cashExpenses || 0))) : 0;
    const expBreakdown = computeExpensesForDate({
      businessDate: target.businessDate,
      expenses,
      overrideRegisterExpenses: cashExpenses,
      expensesEnabled,
    });
    const ownerCashMovements = ownerDrawingsEnabled
      ? computeDayOwnerCashMovements(ownerCapitalEntries, target.businessDate)
      : { ownerCashAdded: 0, ownerDrawingsCash: 0 };

    const actualClosingCash = Math.max(0, roundPKR(Number(regParams.actualClosingCash || 0)));
    const expectedClosingCash = computeExpectedClosingCash({
      openingCash: target.openingCash,
      cashSalesTotal: breakdown.cashSalesTotal,
      cashPaymentsReceived: breakdown.cashPaymentsReceived,
      ownerCashAdded: ownerCashMovements.ownerCashAdded,
      cashLoansGiven: breakdown.cashLoansGiven,
      cashSupplierPayments: breakdown.cashSupplierPayments,
      cashExpenses: expBreakdown.cashExpensesTotal,
      ownerDrawingsCash: ownerCashMovements.ownerDrawingsCash,
    });
    const variance = actualClosingCash - expectedClosingCash;
    const closedAt = formatLocalTimestamp(new Date());

    const updated: DailyRegister = {
      ...target,
      status: 'closed',
      cashSalesTotal: breakdown.cashSalesTotal,
      cashPaymentsReceived: breakdown.cashPaymentsReceived,
      cashLoansGiven: breakdown.cashLoansGiven,
      cashSupplierPayments: breakdown.cashSupplierPayments,
      cashExpenses,
      ownerCashAdded: ownerCashMovements.ownerCashAdded,
      ownerDrawingsCash: ownerCashMovements.ownerDrawingsCash,
      expectedClosingCash,
      actualClosingCash,
      variance,
      closedById: currentUser.id,
      closedByName: currentUser.name,
      closedAt,
      closingNotes: (regParams.closingNotes || '').trim(),
    };

    const nextList = dailyRegistersRef.current.map((r) => (r.id === id ? updated : r));
    dailyRegistersRef.current = nextList;
    setDailyRegisters(nextList);
    logAudit(
      'Updated',
      'DailyRegister',
      id,
      `Closed counter (${target.businessDate}) · Expected Rs. ${expectedClosingCash.toLocaleString()}, Counted Rs. ${actualClosingCash.toLocaleString()}`
    );
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('reg_close'),
      entityType: 'daily_register',
      action: 'update',
      summary: `Closed daily register (${target.businessDate})`,
      payload: {
        id,
        action: 'close',
        cashExpenses,
        actualClosingCash,
        closingNotes: updated.closingNotes,
      },
    });
    showToast({
      type: 'success',
      title: 'Day Closed',
      description: `Counted Rs. ${actualClosingCash.toLocaleString()} (Variance ${
        variance >= 0 ? '+' : ''
      }Rs. ${variance.toLocaleString()})`,
    });
    return { success: true, register: updated };
  };

  const reopenDailyRegister = (id: string) => {
    const res = applyReopenRegister(id);
    if (!res.success) {
      showToast({
        type: 'error',
        title: 'Access Denied',
        description: res.error || 'Only Owner or Manager can reopen a closed day.',
      });
      return { success: false, error: res.error };
    }
    showToast({ type: 'info', title: 'Register Reopened', description: res.businessDate });
    return { success: true };
  };

  const deleteDailyRegister = (id: string) => {
    if (!canDeleteEntity()) {
      const msg = 'Only Owner or Manager can delete register records.';
      showToast({ type: 'error', title: 'Access Denied', description: msg });
      return { success: false, error: msg };
    }
    const target = dailyRegistersRef.current.find((r) => r.id === id);
    if (!target) return { success: false, error: 'Register not found.' };

    const nextList = dailyRegistersRef.current.filter((r) => r.id !== id);
    dailyRegistersRef.current = nextList;
    setDailyRegisters(nextList);
    purgeLocalHistory([target.id, target.businessDate]);
    enqueueOutboxOperation({
      idempotencyKey: generateIdempotencyKey('reg_del'),
      entityType: 'daily_register',
      action: 'delete',
      summary: `Deleted daily register (${target.businessDate})`,
      payload: { id },
    });
    showToast({
      type: 'success',
      title: 'Register Deleted',
      description: `${target.businessDate} and its history were removed.`,
    });
    return { success: true };
  };

  return {
    getClosedRegisterForDate,
    resolveTransactionTimestamp,
    runFinancialIntegrityCheck,
    addExpense,
    reverseExpense,
    deleteExpense,
    addOwnerCapitalEntry,
    reverseOwnerCapitalEntry,
    deleteOwnerCapitalEntry,
    openDailyRegister,
    updateDailyRegisterOpening,
    closeDailyRegister,
    reopenDailyRegister,
    deleteDailyRegister,
  };
}
