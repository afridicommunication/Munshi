/**
 * High-speed IndexedDB Persistence Engine for Munshi Wholesale CRM.
 * Stores workspace snapshots, sales, payments, loans, inventory, outbox queues,
 * and thermal receipt print jobs asynchronously without localStorage 5MB quota limits.
 */

const IDB_NAME = 'munshi_wholesale_crm_idb_v1';
const IDB_VERSION = 2;
const STORE_KV = 'workspace_kv';
const STORE_SALES_LEDGER = 'instant_sales_ledger';
const STORE_THERMAL_PRINT_QUEUE = 'thermal_print_queue';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openMunshiIdb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_SALES_LEDGER)) {
          const salesStore = db.createObjectStore(STORE_SALES_LEDGER, { keyPath: 'id' });
          salesStore.createIndex('shopScope', 'shopScope', { unique: false });
          salesStore.createIndex('invoiceNumber', 'invoiceNumber', { unique: false });
          salesStore.createIndex('savedAtMs', 'savedAtMs', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_THERMAL_PRINT_QUEUE)) {
          const printStore = db.createObjectStore(STORE_THERMAL_PRINT_QUEUE, { keyPath: 'id' });
          printStore.createIndex('shopScope', 'shopScope', { unique: false });
          printStore.createIndex('status', 'status', { unique: false });
          printStore.createIndex('createdAtMs', 'createdAtMs', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('[Munshi IndexedDB] Falling back to localStorage:', req.error);
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbSetKey<T = unknown>(key: string, value: T): Promise<boolean> {
  const db = await openMunshiIdb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      store.put({
        key,
        value,
        updatedAtMs: Date.now(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbGetKey<T = unknown>(key: string): Promise<T | undefined> {
  const db = await openMunshiIdb();
  if (!db) return undefined;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => {
        const row = req.result as { key: string; value: T } | undefined;
        resolve(row ? row.value : undefined);
      };
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

export interface InstantSavedSaleRecord<TSale = unknown, TPayment = unknown> {
  id: string;
  shopScope: string;
  invoiceNumber: string;
  sale: TSale;
  upfrontPayment?: TPayment | null;
  savedAtMs: number;
}

/**
 * Atomically persists a completed or offline-queued sale into IndexedDB immediately upon checkout.
 */
export async function idbSaveInstantSale<TSale extends { id: string; invoiceNumber: string }, TPayment = unknown>(
  shopScope: string,
  sale: TSale,
  upfrontPayment?: TPayment | null
): Promise<boolean> {
  const db = await openMunshiIdb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_SALES_LEDGER, STORE_KV], 'readwrite');
      const salesStore = tx.objectStore(STORE_SALES_LEDGER);
      const record: InstantSavedSaleRecord<TSale, TPayment> = {
        id: `${shopScope}::${sale.id}`,
        shopScope,
        invoiceNumber: sale.invoiceNumber,
        sale,
        upfrontPayment: upfrontPayment ?? null,
        savedAtMs: Date.now(),
      };
      salesStore.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbLoadWorkspaceSnapshot(
  storagePrefix: string,
  keys: readonly string[]
): Promise<Record<string, unknown>> {
  const results: Record<string, unknown> = {};
  await Promise.all(
    keys.map(async (k) => {
      const val = await idbGetKey(`${storagePrefix}_${k}`);
      if (val !== undefined) {
        results[k] = val;
      }
    })
  );
  return results;
}

export async function idbSaveWorkspaceSnapshot(
  storagePrefix: string,
  entries: Record<string, unknown>
): Promise<boolean> {
  const db = await openMunshiIdb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      const now = Date.now();
      for (const [k, value] of Object.entries(entries)) {
        store.put({
          key: `${storagePrefix}_${k}`,
          value,
          updatedAtMs: now,
        });
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbClearWorkspaceSnapshot(
  storagePrefix: string,
  keys: readonly string[]
): Promise<boolean> {
  const db = await openMunshiIdb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      for (const k of keys) {
        store.delete(`${storagePrefix}_${k}`);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export interface ThermalPrintQueueRecord {
  id: string;
  shopScope: string;
  invoiceNumber: string;
  printerName: string;
  serviceUrl: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'printed' | 'failed';
  attempts: number;
  errorMessage?: string;
  createdAtMs: number;
  updatedAtMs: number;
  printedAtMs?: number;
}

export async function idbEnqueueThermalPrintJob(job: ThermalPrintQueueRecord): Promise<boolean> {
  const db = await openMunshiIdb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_THERMAL_PRINT_QUEUE, 'readwrite');
      tx.objectStore(STORE_THERMAL_PRINT_QUEUE).put(job);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbUpdateThermalPrintJob(
  id: string,
  patch: Partial<ThermalPrintQueueRecord>
): Promise<boolean> {
  const db = await openMunshiIdb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_THERMAL_PRINT_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_THERMAL_PRINT_QUEUE);
      const req = store.get(id);
      req.onsuccess = () => {
        const existing = req.result as ThermalPrintQueueRecord | undefined;
        if (!existing) return;
        store.put({
          ...existing,
          ...patch,
          updatedAtMs: Date.now(),
        });
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbListThermalPrintJobs(
  shopScope: string
): Promise<ThermalPrintQueueRecord[]> {
  const db = await openMunshiIdb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_THERMAL_PRINT_QUEUE, 'readonly');
      const index = tx.objectStore(STORE_THERMAL_PRINT_QUEUE).index('shopScope');
      const req = index.getAll(shopScope);
      req.onsuccess = () => {
        const rows = (req.result as ThermalPrintQueueRecord[]) || [];
        rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
        resolve(rows.slice(0, 50));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}
