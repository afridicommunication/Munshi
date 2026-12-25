import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  AuditLog,
  BackendConnectionConfig,
  DealerLoan,
  Expense,
  OfflineQueuedSale,
  OwnerCapitalEntry,
  Payment,
  Sale,
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  ToastMessage,
} from '../../types';
import {
  getRuntimeApiToken,
  loadBackendConfig,
  pushOutboxOperation,
  saveBackendConfig,
  testBackendHealth,
} from '../../lib/apiAdapter';
import { formatLocalTimestamp } from '../../lib/dateUtils';
import {
  getPrefixesForOutboxEntity,
  invalidateAllQueries,
  invalidateQueries,
  markQueryEntityCreated,
  markQueryEntityDeleted,
  unmarkQueryEntityCreated,
  unmarkQueryEntityDeleted,
} from '../../store/useQueryCacheStore';
import {
  buildOutboxFailureToast,
  extractOutboxEntityRefs,
  getOutboxRetryDelayMs,
  orderOutboxOpsFifo,
} from '../../lib/outboxHelpers';

interface UseOutboxSyncEngineParams {
  isAuthenticated: boolean;
  isCloudSession: boolean;
  isHydratingWorkspace: boolean;
  initialOfflineQueueKey: string | null;
  initialOutboxKey: string | null;
  activeOfflineQueueKey: string | null;
  activeOutboxKey: string | null;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  logAudit: (
    actionVerb: AuditLog['actionVerb'],
    entityType: AuditLog['entityType'],
    entityId: string,
    summary: string,
    beforeState?: string,
    afterState?: string
  ) => void;
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  setDealerLoans: React.Dispatch<React.SetStateAction<DealerLoan[]>>;
  setSupplierPurchases: React.Dispatch<React.SetStateAction<SupplierPurchase[]>>;
  setSupplierPayments: React.Dispatch<React.SetStateAction<SupplierPayment[]>>;
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  setOwnerCapitalEntries: React.Dispatch<React.SetStateAction<OwnerCapitalEntry[]>>;
}

export function useOutboxSyncEngine(params: UseOutboxSyncEngineParams) {
  const {
    isAuthenticated,
    isCloudSession,
    isHydratingWorkspace,
    initialOfflineQueueKey,
    initialOutboxKey,
    activeOfflineQueueKey,
    activeOutboxKey,
    showToast,
    logAudit,
    setSales,
    setPayments,
    setDealerLoans,
    setSupplierPurchases,
    setSupplierPayments,
    setExpenses,
    setOwnerCapitalEntries,
  } = params;

  const [navigatorOnline, setNavigatorOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOfflineState] = useState<boolean>(false);
  const isOnline = navigatorOnline && !simulatedOffline;

  const [backendConfig, setBackendConfig] = useState<BackendConnectionConfig>(() => loadBackendConfig());
  const [isSyncingOutbox, setIsSyncingOutbox] = useState<boolean>(false);
  const [isSyncDrawerOpen, setIsSyncDrawerOpen] = useState<boolean>(false);
  const notifiedFailuresRef = useRef<Set<string>>(new Set());
  const inFlightOpIdsRef = useRef<Set<string>>(new Set());
  const rollbackCallbacksRef = useRef<Map<string, () => void>>(new Map());
  const isSyncingRef = useRef<boolean>(false);

  const markEntityIdsSynced = useCallback(
    (
      syncedOps: Array<
        Pick<SyncOutboxOperation, 'entityType' | 'payload'> & {
          serverData?: Record<string, unknown>;
        }
      >
    ) => {
      if (syncedOps.length === 0) return;
      const idsByType = new Map<string, Set<string>>();
      const numbersByType = new Map<string, Map<string, string>>();
      const recordCanonicalNumber = (bucket: string, rawEntity: unknown, numberField: string) => {
        if (!rawEntity || typeof rawEntity !== 'object') return;
        const obj = rawEntity as Record<string, unknown>;
        const id = typeof obj.id === 'string' ? obj.id.trim() : '';
        const docNumber = typeof obj[numberField] === 'string' ? obj[numberField].trim() : '';
        if (!id || !docNumber) return;
        let map = numbersByType.get(bucket);
        if (!map) {
          map = new Map<string, string>();
          numbersByType.set(bucket, map);
        }
        map.set(id, docNumber);
      };

      for (const op of syncedOps) {
        const refs = extractOutboxEntityRefs(op);
        for (const ref of refs) {
          let set = idsByType.get(ref.bucket);
          if (!set) {
            set = new Set<string>();
            idsByType.set(ref.bucket, set);
          }
          set.add(ref.id);
        }
        if (op.serverData) {
          recordCanonicalNumber('sale', op.serverData.sale, 'invoiceNumber');
          recordCanonicalNumber('payment', op.serverData.upfrontPayment, 'paymentNumber');
          recordCanonicalNumber('payment', op.serverData.payment, 'paymentNumber');
          recordCanonicalNumber('dealer_loan', op.serverData.loan, 'loanNumber');
          recordCanonicalNumber('supplier_purchase', op.serverData.supplierPurchase, 'purchaseNumber');
          recordCanonicalNumber('supplier_payment', op.serverData.supplierPayment, 'paymentNumber');
          recordCanonicalNumber('expense', op.serverData.expense, 'expenseNumber');
          recordCanonicalNumber('owner_capital', op.serverData.ownerCapitalEntry, 'entryNumber');
        }
      }

      const saleIds = idsByType.get('sale');
      const saleNumbers = numbersByType.get('sale');
      if (saleIds?.size) {
        setSales((prev) =>
          prev.map((s) =>
            saleIds.has(s.id)
              ? {
                  ...s,
                  syncStatus: 'synced',
                  ...(saleNumbers?.get(s.id) ? { invoiceNumber: saleNumbers.get(s.id)! } : {}),
                }
              : s
          )
        );
      }
      const payIds = idsByType.get('payment');
      const payNumbers = numbersByType.get('payment');
      if (payIds?.size) {
        setPayments((prev) =>
          prev.map((p) =>
            payIds.has(p.id)
              ? {
                  ...p,
                  syncStatus: 'synced',
                  ...(payNumbers?.get(p.id) ? { paymentNumber: payNumbers.get(p.id)! } : {}),
                }
              : p
          )
        );
      }
      const loanIds = idsByType.get('dealer_loan');
      const loanNumbers = numbersByType.get('dealer_loan');
      if (loanIds?.size) {
        setDealerLoans((prev) =>
          prev.map((l) =>
            loanIds.has(l.id)
              ? {
                  ...l,
                  syncStatus: 'synced',
                  ...(loanNumbers?.get(l.id) ? { loanNumber: loanNumbers.get(l.id)! } : {}),
                }
              : l
          )
        );
      }
      const spurIds = idsByType.get('supplier_purchase');
      const spurNumbers = numbersByType.get('supplier_purchase');
      if (spurIds?.size) {
        setSupplierPurchases((prev) =>
          prev.map((p) =>
            spurIds.has(p.id)
              ? {
                  ...p,
                  syncStatus: 'synced',
                  ...(spurNumbers?.get(p.id) ? { purchaseNumber: spurNumbers.get(p.id)! } : {}),
                }
              : p
          )
        );
      }
      const spayIds = idsByType.get('supplier_payment');
      const spayNumbers = numbersByType.get('supplier_payment');
      if (spayIds?.size) {
        setSupplierPayments((prev) =>
          prev.map((p) =>
            spayIds.has(p.id)
              ? {
                  ...p,
                  syncStatus: 'synced',
                  ...(spayNumbers?.get(p.id) ? { paymentNumber: spayNumbers.get(p.id)! } : {}),
                }
              : p
          )
        );
      }
      const expIds = idsByType.get('expense');
      const expNumbers = numbersByType.get('expense');
      if (expIds?.size) {
        setExpenses((prev) =>
          prev.map((e) =>
            expIds.has(e.id)
              ? {
                  ...e,
                  syncStatus: 'synced',
                  ...(expNumbers?.get(e.id) ? { expenseNumber: expNumbers.get(e.id)! } : {}),
                }
              : e
          )
        );
      }
      const ownIds = idsByType.get('owner_capital');
      const ownNumbers = numbersByType.get('owner_capital');
      if (ownIds?.size) {
        setOwnerCapitalEntries((prev) =>
          prev.map((o) =>
            ownIds.has(o.id)
              ? {
                  ...o,
                  syncStatus: 'synced',
                  ...(ownNumbers?.get(o.id) ? { entryNumber: ownNumbers.get(o.id)! } : {}),
                }
              : o
          )
        );
      }
    },
    [
      setSales,
      setPayments,
      setDealerLoans,
      setSupplierPurchases,
      setSupplierPayments,
      setExpenses,
      setOwnerCapitalEntries,
    ]
  );

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedSale[]>(() => {
    if (!initialOfflineQueueKey) return [];
    try {
      const saved = localStorage.getItem(initialOfflineQueueKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [syncOutbox, setSyncOutbox] = useState<SyncOutboxOperation[]>(() => {
    if (!initialOutboxKey) return [];
    try {
      const saved = localStorage.getItem(initialOutboxKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const setSimulatedOffline = useCallback(
    (offline: boolean) => {
      setSimulatedOfflineState(offline);
      showToast({
        type: offline ? 'warning' : 'success',
        title: offline ? 'Offline Mode Active' : 'Connection Restored',
        description: offline
          ? 'You are now working offline. Invoicing, IMEI scanning, loans & ledger lookups continue normally.'
          : 'Back online. Queued transactions are ready to sync.',
      });
    },
    [showToast]
  );

  const updateBackendConfig = useCallback((partial: Partial<BackendConnectionConfig>) => {
    setBackendConfig((prev) => {
      const next: BackendConnectionConfig = { ...prev, ...partial };
      saveBackendConfig(next);
      return next;
    });
  }, []);

  const testBackendConnection = useCallback(
    async (urlOverride?: string) => {
      const targetUrl = (urlOverride ?? backendConfig.apiBaseUrl).trim();
      const result = await testBackendHealth(targetUrl);
      const nowStr = formatLocalTimestamp(new Date(), true);
      updateBackendConfig({
        lastHealthCheckAt: nowStr,
        lastHealthStatus: result.ok ? 'healthy' : 'unreachable',
      });
      return result;
    },
    [backendConfig.apiBaseUrl, updateBackendConfig]
  );

  useEffect(() => {
    const handleOnline = () => setNavigatorOnline(true);
    const handleOffline = () => setNavigatorOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (isHydratingWorkspace || !isAuthenticated || !activeOfflineQueueKey) return;
    try {
      localStorage.setItem(activeOfflineQueueKey, JSON.stringify(offlineQueue));
    } catch (e) {
      console.error('Error saving offline queue:', e);
    }
  }, [offlineQueue, activeOfflineQueueKey, isHydratingWorkspace, isAuthenticated]);

  useEffect(() => {
    if (isHydratingWorkspace || !isAuthenticated || !activeOutboxKey) return;
    try {
      localStorage.setItem(activeOutboxKey, JSON.stringify(syncOutbox));
    } catch (e) {
      console.error('Error saving sync outbox:', e);
    }
  }, [syncOutbox, activeOutboxKey, isHydratingWorkspace, isAuthenticated]);

  const revertRejectedOutboxOp = useCallback(
    (op: Pick<SyncOutboxOperation, 'action' | 'entityType' | 'payload'> & { opId?: string }) => {
      const refs = extractOutboxEntityRefs(op);
      const topId =
        typeof op.payload?.id === 'string' && op.payload.id.trim() ? op.payload.id.trim() : '';
      const unitId =
        typeof op.payload?.unitId === 'string' && op.payload.unitId.trim()
          ? op.payload.unitId.trim()
          : '';
      const allIds = new Set<string>([
        ...refs.map((r) => r.id),
        ...(topId ? [topId] : []),
        ...(unitId ? [unitId] : []),
      ]);

      for (const id of allIds) {
        unmarkQueryEntityCreated(id);
        unmarkQueryEntityDeleted(id);
      }

      if (op.opId) {
        const customRollback = rollbackCallbacksRef.current.get(op.opId);
        if (customRollback) {
          rollbackCallbacksRef.current.delete(op.opId);
          try {
            customRollback();
          } catch {
            // ignore rollback errors
          }
        }
      }

      if (op.action === 'create' && refs.length > 0) {
        const byBucket = new Map<string, Set<string>>();
        for (const ref of refs) {
          let set = byBucket.get(ref.bucket);
          if (!set) {
            set = new Set<string>();
            byBucket.set(ref.bucket, set);
          }
          set.add(ref.id);
        }

        const saleIds = byBucket.get('sale');
        if (saleIds?.size) setSales((prev) => prev.filter((s) => !saleIds.has(s.id)));
        const payIds = byBucket.get('payment');
        if (payIds?.size) setPayments((prev) => prev.filter((p) => !payIds.has(p.id)));
        const loanIds = byBucket.get('dealer_loan');
        if (loanIds?.size) setDealerLoans((prev) => prev.filter((l) => !loanIds.has(l.id)));
        const spIds = byBucket.get('supplier_purchase');
        if (spIds?.size) setSupplierPurchases((prev) => prev.filter((p) => !spIds.has(p.id)));
        const spayIds = byBucket.get('supplier_payment');
        if (spayIds?.size) setSupplierPayments((prev) => prev.filter((p) => !spayIds.has(p.id)));
        const expIds = byBucket.get('expense');
        if (expIds?.size) setExpenses((prev) => prev.filter((e) => !expIds.has(e.id)));
        const ownIds = byBucket.get('owner_capital');
        if (ownIds?.size) setOwnerCapitalEntries((prev) => prev.filter((o) => !ownIds.has(o.id)));
      }

      invalidateAllQueries();
    },
    [
      setSales,
      setPayments,
      setDealerLoans,
      setSupplierPurchases,
      setSupplierPayments,
      setExpenses,
      setOwnerCapitalEntries,
    ]
  );

  const enqueueOutboxOperation = useCallback(
    (opParams: {
      idempotencyKey: string;
      entityType: SyncOutboxOperation['entityType'];
      action: SyncOutboxOperation['action'];
      summary: string;
      payload: Record<string, unknown>;
      onRollback?: () => void;
    }) => {
      // Track optimistic create/delete IDs immediately so every page reflects the change in 0ms
      const refs = extractOutboxEntityRefs(opParams);
      const topId =
        typeof opParams.payload?.id === 'string' && opParams.payload.id.trim()
          ? opParams.payload.id.trim()
          : '';
      const unitId =
        typeof opParams.payload?.unitId === 'string' && opParams.payload.unitId.trim()
          ? opParams.payload.unitId.trim()
          : '';
      const allIds = new Set<string>([
        ...refs.map((r) => r.id),
        ...(topId ? [topId] : []),
        ...(unitId ? [unitId] : []),
      ]);
      if (opParams.action === 'create' || opParams.action === 'batch_create') {
        for (const id of allIds) markQueryEntityCreated(id);
      } else if (opParams.action === 'delete') {
        for (const id of allIds) markQueryEntityDeleted(id);
      }
      // Note: Do NOT invalidate before the write completes — optimistic createdIds/deletedIds
      // reflect the change in 0ms; we invalidate targeted prefixes once the server confirms.

      const hasLiveTarget =
        backendConfig.mode === 'hybrid' &&
        ((isCloudSession && Boolean(getRuntimeApiToken())) || Boolean(backendConfig.apiBaseUrl));
      const shouldQueue = !isOnline || hasLiveTarget;
      if (!shouldQueue) return;

      const op: SyncOutboxOperation = {
        opId: `op-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        idempotencyKey: opParams.idempotencyKey,
        entityType: opParams.entityType,
        action: opParams.action,
        summary: opParams.summary,
        payload: opParams.payload,
        createdAt: formatLocalTimestamp(new Date(), true),
        status: 'pending',
        retryCount: 0,
      };

      if (opParams.onRollback) {
        rollbackCallbacksRef.current.set(op.opId, opParams.onRollback);
      }

      setSyncOutbox((prev) => [op, ...prev]);

      if (isOnline && hasLiveTarget) {
        inFlightOpIdsRef.current.add(op.opId);
        pushOutboxOperation(backendConfig, op)
          .then((res) => {
            if (res.success) {
              rollbackCallbacksRef.current.delete(op.opId);
              invalidateQueries(getPrefixesForOutboxEntity(op.entityType));
            }
            const nowStr = formatLocalTimestamp(new Date(), true);
            setSyncOutbox((prev) =>
              prev.map((item) =>
                item.opId === op.opId
                  ? res.success
                    ? {
                        ...item,
                        status: 'synced',
                        syncedAt: nowStr,
                        lastError: undefined,
                        httpStatus: res.httpStatus,
                        errorCategory: undefined,
                        retryable: undefined,
                        retryAfterMs: undefined,
                      }
                    : {
                        ...item,
                        status: 'failed',
                        retryCount: item.retryCount + 1,
                        lastError: res.error,
                        httpStatus: res.httpStatus,
                        errorCategory: res.errorCategory,
                        retryable: res.retryable,
                        retryAfterMs: res.retryAfterMs,
                      }
                  : item
              )
            );
            if (res.success) {
              notifiedFailuresRef.current.delete(op.opId);
              markEntityIdsSynced([{ ...op, serverData: res.data }]);
              updateBackendConfig({ lastSyncedAt: nowStr });
            } else if (res.retryable === false) {
              notifiedFailuresRef.current.add(op.opId);
              revertRejectedOutboxOp(op);
              showToast(
                buildOutboxFailureToast({
                  failedOps: [
                    {
                      summary: op.summary,
                      lastError: res.error,
                      errorCategory: res.errorCategory,
                      retryable: res.retryable,
                    },
                  ],
                })
              );
            }
            // Retryable failures stay silent while the outbox auto-retries up to 3 times.
          })
          .finally(() => {
            inFlightOpIdsRef.current.delete(op.opId);
          });
      }
    },
    [
      isOnline,
      backendConfig,
      isCloudSession,
      markEntityIdsSynced,
      revertRejectedOutboxOp,
      showToast,
      updateBackendConfig,
    ]
  );

  const syncOutboxNow = useCallback(
    async (
      options: boolean | { includeNonRetryable?: boolean; silent?: boolean; autoSync?: boolean } = true
    ) => {
      const includeNonRetryable =
        typeof options === 'boolean' ? options : (options?.includeNonRetryable ?? true);
      const silent =
        typeof options === 'object' && options !== null ? Boolean(options.silent) : false;
      const autoSync =
        typeof options === 'object' && options !== null ? Boolean(options.autoSync) : false;

      const filteredPending = syncOutbox.filter((op) => {
        if (inFlightOpIdsRef.current.has(op.opId)) return false;
        if (op.status === 'pending') return true;
        if (op.status === 'failed') {
          if (!includeNonRetryable && op.retryable === false) return false;
          return true;
        }
        return false;
      });
      const pendingOps: SyncOutboxOperation[] = orderOutboxOpsFifo(filteredPending);
      if (pendingOps.length === 0 && offlineQueue.length === 0) {
        return { syncedCount: 0, failedCount: 0 };
      }
      if (!isOnline) {
        if (!silent) {
          showToast({
            type: 'warning',
            title: 'Still Offline',
            description: 'Queued transactions are safely stored locally and will sync once internet returns.',
          });
        }
        return { syncedCount: 0, failedCount: pendingOps.length };
      }

      if (isSyncingRef.current) {
        return { syncedCount: 0, failedCount: 0 };
      }
      isSyncingRef.current = true;
      setIsSyncingOutbox(true);
      let syncedCount = 0;
      let failedCount = 0;
      const syncedOps: Array<SyncOutboxOperation & { serverData?: Record<string, unknown> }> = [];
      const failedOps: SyncOutboxOperation[] = [];
      const nowStr = formatLocalTimestamp(new Date(), true);

      const updatedMap = new Map<string, SyncOutboxOperation>();

      const hasLiveTarget =
        backendConfig.mode === 'hybrid' &&
        ((isCloudSession && Boolean(getRuntimeApiToken())) || Boolean(backendConfig.apiBaseUrl));

      try {
        for (const op of pendingOps) {
          if (hasLiveTarget) {
            const res = await pushOutboxOperation(backendConfig, op);
            if (res.success) {
              syncedCount += 1;
              syncedOps.push({ ...op, serverData: res.data });
              notifiedFailuresRef.current.delete(op.opId);
              rollbackCallbacksRef.current.delete(op.opId);
              updatedMap.set(op.opId, {
                ...op,
                status: 'synced',
                syncedAt: nowStr,
                lastError: undefined,
                httpStatus: res.httpStatus,
                errorCategory: undefined,
                retryable: undefined,
                retryAfterMs: undefined,
              });
            } else {
              failedCount += 1;
              const nextRetryCount = op.retryCount + 1;
              const exhaustedRetries = res.retryable === false || nextRetryCount >= 4;
              const failedOp: SyncOutboxOperation = {
                ...op,
                status: 'failed',
                retryCount: nextRetryCount,
                lastError: res.error,
                httpStatus: res.httpStatus,
                errorCategory: res.errorCategory,
                retryable: exhaustedRetries ? false : res.retryable,
                retryAfterMs: res.retryAfterMs,
              };
              if (exhaustedRetries) {
                revertRejectedOutboxOp(op);
              }
              failedOps.push(failedOp);
              updatedMap.set(op.opId, failedOp);
              if (res.errorCategory === 'auth' || res.errorCategory === 'rate_limit') {
                break;
              }
            }
          } else {
            syncedCount += 1;
            syncedOps.push(op);
            updatedMap.set(op.opId, {
              ...op,
              status: 'synced',
              syncedAt: nowStr,
              lastError: undefined,
              errorCategory: undefined,
              retryable: undefined,
            });
          }
        }

        setSyncOutbox((prev) => prev.map((op) => updatedMap.get(op.opId) || op));
        if (failedCount === 0 && offlineQueue.length > 0) {
          const legacyCount = offlineQueue.length;
          setOfflineQueue([]);
          if (activeOfflineQueueKey) {
            localStorage.removeItem(activeOfflineQueueKey);
          }
          if (syncedCount === 0) syncedCount = legacyCount;
        }

        if (syncedCount > 0) {
          markEntityIdsSynced(syncedOps);
          invalidateAllQueries();
          updateBackendConfig({ lastSyncedAt: nowStr });
          logAudit(
            'Updated',
            'Settings',
            'SYNC-OUTBOX',
            `Synchronized ${syncedCount} queued offline operation(s) (${
              backendConfig.mode === 'hybrid' ? 'Live Backend API' : 'Local Ledger'
            }).`
          );
          if (!silent && !autoSync) {
            showToast({
              type: 'success',
              title: 'Offline Queue Synced',
              description: `${syncedCount} transaction(s) synchronized cleanly${
                failedCount > 0 ? ` (${failedCount} failed — see alert)` : ''
              }.`,
            });
          }
        }

        if (failedCount > 0) {
          const alertableOps = silent
            ? failedOps.filter(
                (op) =>
                  (op.retryable === false || op.retryCount >= 4) &&
                  !notifiedFailuresRef.current.has(op.opId)
              )
            : failedOps;
          if (alertableOps.length > 0) {
            for (const op of alertableOps) {
              notifiedFailuresRef.current.add(op.opId);
            }
            showToast(buildOutboxFailureToast({ failedOps: alertableOps, fallbackCount: failedCount }));
          }
        }

        return { syncedCount, failedCount };
      } finally {
        isSyncingRef.current = false;
        setIsSyncingOutbox(false);
      }
    },
    [
      syncOutbox,
      offlineQueue,
      isOnline,
      backendConfig,
      isCloudSession,
      activeOfflineQueueKey,
      markEntityIdsSynced,
      revertRejectedOutboxOp,
      updateBackendConfig,
      logAudit,
      showToast,
    ]
  );

  const clearSyncedOutbox = useCallback(() => {
    setSyncOutbox((prev) => prev.filter((op) => op.status !== 'synced'));
  }, []);

  const syncOfflineSales = useCallback(() => {
    const count =
      syncOutbox.filter((o) => o.status === 'pending' || o.status === 'failed').length ||
      offlineQueue.length;
    void syncOutboxNow({ includeNonRetryable: true, silent: false });
    return { syncedCount: count };
  }, [syncOutbox, offlineQueue.length, syncOutboxNow]);

  const pendingSyncCount = syncOutbox.filter(
    (o) => o.status === 'pending' || o.status === 'failed'
  ).length;

  const retryableOps = syncOutbox.filter(
    (o) =>
      !inFlightOpIdsRef.current.has(o.opId) &&
      (o.status === 'pending' || (o.status === 'failed' && o.retryable !== false && o.retryCount < 4))
  );
  const autoRetryableCount = retryableOps.length;
  const hasOnlyFreshOnlinePending =
    isOnline && retryableOps.length > 0 && retryableOps.every((o) => o.status === 'pending');
  const nextRetryDelayMs = hasOnlyFreshOnlinePending ? 15_000 : getOutboxRetryDelayMs(retryableOps);

  useEffect(() => {
    if (!isOnline || !backendConfig.autoSyncOnReconnect || (autoRetryableCount === 0 && offlineQueue.length === 0)) {
      return;
    }
    const timer = setTimeout(() => {
      void syncOutboxNow({ includeNonRetryable: false, silent: true, autoSync: true });
    }, nextRetryDelayMs);

    const handleTriggerSync = () => {
      void syncOutboxNow({ includeNonRetryable: false, silent: true, autoSync: true });
    };
    window.addEventListener('online', handleTriggerSync);
    window.addEventListener('focus', handleTriggerSync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', handleTriggerSync);
      window.removeEventListener('focus', handleTriggerSync);
    };
  }, [
    isOnline,
    backendConfig.autoSyncOnReconnect,
    autoRetryableCount,
    offlineQueue.length,
    nextRetryDelayMs,
    syncOutboxNow,
  ]);

  return {
    navigatorOnline,
    simulatedOffline,
    setSimulatedOffline,
    isOnline,
    backendConfig,
    updateBackendConfig,
    testBackendConnection,
    isSyncingOutbox,
    isSyncDrawerOpen,
    setIsSyncDrawerOpen,
    offlineQueue,
    setOfflineQueue,
    syncOutbox,
    setSyncOutbox,
    pendingSyncCount,
    enqueueOutboxOperation,
    syncOutboxNow,
    clearSyncedOutbox,
    syncOfflineSales,
  };
}
