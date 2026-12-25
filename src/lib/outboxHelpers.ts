import type { OfflineQueuedSale, SyncOutboxOperation, ToastMessage } from '../types';

export type OutboxSyncedEntityBucket =
  | 'sale'
  | 'payment'
  | 'dealer_loan'
  | 'supplier_purchase'
  | 'supplier_payment'
  | 'expense'
  | 'owner_capital'
  | 'mobile_unit'
  | 'product'
  | 'dealer';

export interface OutboxEntityRef {
  bucket: OutboxSyncedEntityBucket;
  id: string;
}

function readIdProp(obj: unknown): string {
  if (!obj || typeof obj !== 'object') return '';
  const id = (obj as Record<string, unknown>).id;
  return typeof id === 'string' && id.trim().length > 0 ? id.trim() : '';
}

/**
 * Extracts all client-side entity IDs created or mutated by an outbox operation,
 * including nested wrappers (`sale`, `upfrontPayment`, `payment`, `loan`, `supplierPayment`)
 * and normalizing `'loan'` / `'dealer_loan'` aliases to `'dealer_loan'`.
 */
export function extractOutboxEntityRefs(
  op: Pick<SyncOutboxOperation, 'entityType' | 'payload'>
): OutboxEntityRef[] {
  const payload = (op.payload || {}) as Record<string, unknown>;
  const refs: OutboxEntityRef[] = [];
  const seen = new Set<string>();
  const addRef = (bucket: OutboxSyncedEntityBucket, id: string) => {
    if (!id) return;
    const key = `${bucket}::${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    refs.push({ bucket, id });
  };

  const saleId = readIdProp(payload.sale);
  if (saleId) addRef('sale', saleId);

  const upfrontId = readIdProp(payload.upfrontPayment) || (typeof payload.upfrontPaymentId === 'string' ? payload.upfrontPaymentId.trim() : '');
  if (upfrontId) {
    addRef(op.entityType === 'supplier_purchase' ? 'supplier_payment' : 'payment', upfrontId);
  }

  const paymentId = readIdProp(payload.payment);
  if (paymentId) addRef('payment', paymentId);

  const loanId = readIdProp(payload.loan);
  if (loanId) addRef('dealer_loan', loanId);

  const purchaseId = readIdProp(payload.supplierPurchase) || readIdProp(payload.purchase);
  if (purchaseId) addRef('supplier_purchase', purchaseId);

  const supPayId = readIdProp(payload.supplierPayment);
  if (supPayId) addRef('supplier_payment', supPayId);

  const flatId = typeof payload.id === 'string' ? payload.id.trim() : '';
  if (flatId) {
    const et = String(op.entityType);
    if (et === 'sale') addRef('sale', flatId);
    else if (et === 'payment') addRef('payment', flatId);
    else if (et === 'loan' || et === 'dealer_loan') addRef('dealer_loan', flatId);
    else if (et === 'supplier_purchase') addRef('supplier_purchase', flatId);
    else if (et === 'supplier_payment') addRef('supplier_payment', flatId);
    else if (et === 'expense') addRef('expense', flatId);
    else if (et === 'owner_capital') addRef('owner_capital', flatId);
    else if (et === 'mobile_lot' || et === 'mobile_unit') addRef('mobile_unit', flatId);
    else if (et === 'product') addRef('product', flatId);
    else if (et === 'dealer') addRef('dealer', flatId);
  }

  const unitId = typeof payload.unitId === 'string' ? payload.unitId.trim() : '';
  if (unitId) addRef('mobile_unit', unitId);

  if (Array.isArray(payload.units)) {
    for (const u of payload.units) {
      const uid = readIdProp(u);
      if (uid) addRef('mobile_unit', uid);
    }
  }

  return refs;
}

/**
 * Reorders `syncOutbox` (stored newest-first for UI drawer display) into FIFO
 * chronological replay order (oldest queued operation first).
 */
export function orderOutboxOpsFifo<T extends { createdAt?: string }>(ops: readonly T[]): T[] {
  if (ops.length <= 1) return [...ops];
  // Newest items are prepended at index 0, so reversing recovers chronological enqueue order.
  return [...ops]
    .reverse()
    .map((op, index) => ({ op, index }))
    .sort((a, b) => {
      const aTs = a.op.createdAt || '';
      const bTs = b.op.createdAt || '';
      if (aTs && bTs && aTs !== bTs) {
        return aTs < bTs ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.op);
}

const OUTBOX_RETRY_DELAYS_MS = [3000, 10000, 25000] as const;

/**
 * Returns a progressive retry delay (3s -> 10s -> 25s) so temporary Wi-Fi drops
 * do not exhaust all 3 retries within 2.4 seconds.
 */
export function getOutboxRetryDelayMs(pendingOps: Array<Pick<SyncOutboxOperation, 'status' | 'retryCount'>>): number {
  const maxRetry = pendingOps.reduce((max, op) => {
    if (op.status !== 'failed') return max;
    return Math.max(max, op.retryCount || 0);
  }, 0);
  if (maxRetry <= 0) return 800;
  const idx = Math.min(OUTBOX_RETRY_DELAYS_MS.length - 1, Math.max(0, maxRetry - 1));
  return OUTBOX_RETRY_DELAYS_MS[idx];
}

const FAILURE_TITLE_BY_CATEGORY: Record<string, string> = {
  auth: 'Session Expired — Sync Failed (401)',
  permission: 'Permission Denied — Not Saved (403)',
  validation: 'Rejected by Server — Not Created (400)',
  not_found: 'API Endpoint Not Found (404)',
  rate_limit: 'Rate Limit Reached (429)',
  timeout: 'Slow Internet — Request Timed Out',
  server: 'Server Error — Sync Failed (5xx)',
};

/**
 * Builds an explicit toast payload naming which queued operation(s) failed
 * so the user is never left unaware when slow internet or server validation rejects a write.
 */
export function buildOutboxFailureToast(params: {
  failedOps: Array<Pick<SyncOutboxOperation, 'summary' | 'lastError' | 'errorCategory' | 'retryable'>>;
  fallbackCount?: number;
}): Omit<ToastMessage, 'id'> {
  const { failedOps, fallbackCount = 1 } = params;
  const count = failedOps.length || fallbackCount;
  const first = failedOps[0];
  const category = first?.errorCategory;
  const hasPermanent = failedOps.some((o) => o.retryable === false);
  const title =
    (category && FAILURE_TITLE_BY_CATEGORY[category]) ||
    (hasPermanent ? 'Sync Failed — Entry Not Saved' : 'Sync Pending — Connection Issue');

  const names = failedOps
    .map((o) => o.summary)
    .filter(Boolean)
    .slice(0, 2)
    .join(', ');
  const moreSuffix = failedOps.length > 2 ? ` (+${failedOps.length - 2} more)` : '';
  const reason = first?.lastError || 'Server could not confirm this entry.';

  const description = names
    ? `${names}${moreSuffix}: ${reason}`
    : `${count} operation(s) failed to sync: ${reason}`;

  return {
    type: hasPermanent || category === 'auth' || category === 'validation' ? 'error' : 'warning',
    title,
    description,
  };
}

function getCoveredOutboxIdentifiers(
  syncOutbox: ReadonlyArray<Pick<SyncOutboxOperation, 'entityType' | 'idempotencyKey' | 'payload'>>
): Set<string> {
  const covered = new Set<string>();
  for (const op of syncOutbox) {
    if (op.idempotencyKey) covered.add(op.idempotencyKey);
    for (const ref of extractOutboxEntityRefs(op)) {
      if (ref.id) covered.add(ref.id);
    }
  }
  return covered;
}

/**
 * Returns only legacy `offlineQueue` sales that are NOT already represented by an entry in
 * `syncOutbox`, preventing 1 offline POS invoice from displaying or counting as 2 pending syncs.
 */
export function filterLegacyOnlyOfflineSales(
  syncOutbox: ReadonlyArray<Pick<SyncOutboxOperation, 'entityType' | 'idempotencyKey' | 'payload'>>,
  offlineQueue: ReadonlyArray<OfflineQueuedSale>
): OfflineQueuedSale[] {
  if (offlineQueue.length === 0) return [];
  const covered = getCoveredOutboxIdentifiers(syncOutbox);
  return offlineQueue.filter((q) => {
    const idem = q.saleData?.idempotencyKey;
    if (idem && covered.has(idem)) return false;
    if (q.queueId && covered.has(q.queueId)) return false;
    return true;
  });
}

/**
 * Computes the true unique count of unsynced operations across `syncOutbox` and any
 * legacy un-outboxed `offlineQueue` items.
 */
export function computeUniquePendingSyncCount(
  syncOutbox: ReadonlyArray<Pick<SyncOutboxOperation, 'status' | 'entityType' | 'idempotencyKey' | 'payload'>>,
  offlineQueue: ReadonlyArray<OfflineQueuedSale>
): number {
  const outboxPending = syncOutbox.filter(
    (op) => op.status === 'pending' || op.status === 'failed' || op.status === 'syncing'
  ).length;
  const legacyOnlyCount = filterLegacyOnlyOfflineSales(syncOutbox, offlineQueue).length;
  return outboxPending + legacyOnlyCount;
}

/**
 * Generates a collision-free sequential client document number (e.g., `PUR-3019`)
 * by scanning existing numbers for both max numeric suffix and set membership
 * so prior deletions never cause `.length + 1` collisions.
 */
export function nextSequentialDocNumber(
  prefix: string,
  baseSeq: number,
  existingNumbers: ReadonlyArray<string | undefined | null>
): string {
  const used = new Set<string>();
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const seqRegex = new RegExp(`^${escapedPrefix}-(\\d+)$`);
  let maxSuffix = baseSeq;

  for (const raw of existingNumbers) {
    const num = typeof raw === 'string' ? raw.trim() : '';
    if (!num) continue;
    used.add(num);
    const match = num.match(seqRegex);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxSuffix) {
        maxSuffix = parsed;
      }
    }
  }

  let seq = Math.max(baseSeq, maxSuffix, baseSeq + existingNumbers.length) + 1;
  while (used.has(`${prefix}-${seq}`)) {
    seq += 1;
  }
  return `${prefix}-${seq}`;
}
