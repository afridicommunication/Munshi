import { create } from 'zustand';

/**
 * Shop-scoped client query cache with stale-while-revalidate invalidation
 * and optimistic delete tracking so UI updates reflect in 0ms across all pages.
 */
export interface QueryCacheEntry<T = unknown> {
  data: T;
  fetchedAt: number;
}

export const ALL_QUERY_CACHE_PREFIXES = [
  'dashboard',
  'sales',
  'mobiles',
  'products',
  'dealers',
  'dealer-summary',
  'payments',
  'expenses',
  'audit-logs',
  'stock-movements',
  'stock-adjustments',
];

const MAX_CACHE_ENTRIES = 80;

function readInitialCacheScope(): string {
  if (typeof window === 'undefined') return 'default';
  try {
    const raw = window.localStorage.getItem('munshi_cloud_session_meta_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { activeShopId?: string; isPlatformAdmin?: boolean };
      if (parsed?.activeShopId) return parsed.activeShopId;
      if (parsed?.isPlatformAdmin) return 'cloud';
      return 'cloud';
    }
    const authStatus = window.localStorage.getItem('wholesale_app_state_v3_auth_status');
    if (authStatus === 'true') return 'demo';
  } catch {
    // ignore storage errors
  }
  return 'default';
}

export function getPrefixesForOutboxEntity(entityType: string): string[] {
  switch (entityType) {
    case 'sale':
      return ['dashboard', 'sales', 'products', 'mobiles', 'dealers', 'dealer-summary', 'payments', 'audit-logs'];
    case 'payment':
      return ['dashboard', 'payments', 'sales', 'dealers', 'dealer-summary', 'audit-logs'];
    case 'loan':
    case 'dealer_loan':
    case 'dealer':
      return ['dashboard', 'dealers', 'dealer-summary', 'audit-logs'];
    case 'expense':
    case 'daily_register':
    case 'owner_capital':
      return ['dashboard', 'expenses', 'audit-logs'];
    case 'mobile_lot':
    case 'mobile_unit':
      return ['dashboard', 'mobiles', 'products', 'audit-logs'];
    case 'product':
    case 'category':
    case 'brand':
    case 'shelf':
      return ['dashboard', 'products', 'mobiles', 'audit-logs'];
    case 'stock':
      return ['dashboard', 'products', 'stock-movements', 'stock-adjustments', 'audit-logs'];
    case 'stock_movement':
      return ['dashboard', 'products', 'stock-movements', 'audit-logs'];
    case 'stock_adjustment':
      return ['dashboard', 'products', 'stock-adjustments', 'audit-logs'];
    case 'supplier_purchase':
    case 'supplier_payment':
      return ['dashboard', 'dealers', 'dealer-summary', 'audit-logs'];
    case 'reversal':
      return ALL_QUERY_CACHE_PREFIXES;
    default:
      return ['dashboard', 'audit-logs'];
  }
}

interface QueryCacheState {
  scope: string;
  revision: number;
  entries: Record<string, QueryCacheEntry>;
  createdIds: Record<string, true>;
  deletedIds: Record<string, true>;
  setScope: (scope: string) => void;
  setEntry: (key: string, data: unknown) => void;
  invalidate: (prefixes: string[]) => void;
  markCreated: (id: string) => void;
  unmarkCreated: (id: string) => void;
  markDeleted: (id: string) => void;
  unmarkDeleted: (id: string) => void;
  clearAll: () => void;
}

export const buildCacheKey = (scope: string, key: string) => `${scope}::${key}`;

export const useQueryCacheStore = create<QueryCacheState>((set) => ({
  scope: readInitialCacheScope(),
  revision: 0,
  entries: {},
  createdIds: {},
  deletedIds: {},
  setScope: (scope) =>
    set((state) =>
      state.scope === scope
        ? state
        : { scope, revision: state.revision + 1, entries: {}, createdIds: {}, deletedIds: {} }
    ),
  setEntry: (key, data) =>
    set((state) => {
      const fullKey = buildCacheKey(state.scope, key);
      const nextEntries: Record<string, QueryCacheEntry> = {
        ...state.entries,
        [fullKey]: { data, fetchedAt: Date.now() },
      };
      const keys = Object.keys(nextEntries);
      if (keys.length > MAX_CACHE_ENTRIES) {
        // Evict oldest entries first
        keys.sort((a, b) => (nextEntries[a].fetchedAt || 0) - (nextEntries[b].fetchedAt || 0));
        const toRemove = keys.length - MAX_CACHE_ENTRIES;
        for (let i = 0; i < toRemove; i++) {
          delete nextEntries[keys[i]];
        }
      }
      return { entries: nextEntries };
    }),
  invalidate: (prefixes) =>
    set((state) => {
      if (prefixes.length === 0) return state;
      const scopedPrefixes = prefixes.map((p) => buildCacheKey(state.scope, p));
      const next: Record<string, QueryCacheEntry> = {};
      for (const [k, v] of Object.entries(state.entries)) {
        if (scopedPrefixes.some((p) => k.startsWith(p))) {
          // Keep existing data visible (no skeleton flash) and mark stale for silent refetch
          next[k] = { ...v, fetchedAt: 0 };
        } else {
          next[k] = v;
        }
      }
      return { entries: next, revision: state.revision + 1 };
    }),
  markCreated: (id) =>
    set((state) => ({
      createdIds: { ...state.createdIds, [id]: true },
    })),
  unmarkCreated: (id) =>
    set((state) => {
      if (!state.createdIds[id]) return state;
      const next = { ...state.createdIds };
      delete next[id];
      return { createdIds: next };
    }),
  markDeleted: (id) =>
    set((state) => ({
      deletedIds: { ...state.deletedIds, [id]: true },
    })),
  unmarkDeleted: (id) =>
    set((state) => {
      if (!state.deletedIds[id]) return state;
      const next = { ...state.deletedIds };
      delete next[id];
      return { deletedIds: next };
    }),
  clearAll: () =>
    set((state) => ({ entries: {}, createdIds: {}, deletedIds: {}, revision: state.revision + 1 })),
}));

/** In-flight request map (module level) so parallel callers share one network call. */
const inflight = new Map<string, Promise<unknown>>();

export function dedupeRequest<T>(fullKey: string, run: () => Promise<T>): Promise<T> {
  const existing = inflight.get(fullKey);
  if (existing) return existing as Promise<T>;
  const p = run().finally(() => {
    inflight.delete(fullKey);
  });
  inflight.set(fullKey, p);
  return p;
}

/** Imperative helpers usable outside React components (mutations, logout, shop switch). */
export const invalidateQueries = (prefixes: string[]) =>
  useQueryCacheStore.getState().invalidate(prefixes);

export const invalidateAllQueries = () =>
  useQueryCacheStore.getState().invalidate(ALL_QUERY_CACHE_PREFIXES);

export const markQueryEntityCreated = (id: string) =>
  useQueryCacheStore.getState().markCreated(id);

export const unmarkQueryEntityCreated = (id: string) =>
  useQueryCacheStore.getState().unmarkCreated(id);

export const markQueryEntityDeleted = (id: string) =>
  useQueryCacheStore.getState().markDeleted(id);

export const unmarkQueryEntityDeleted = (id: string) =>
  useQueryCacheStore.getState().unmarkDeleted(id);

export const clearQueryCache = () => {
  inflight.clear();
  useQueryCacheStore.getState().clearAll();
};

export const setQueryCacheScope = (scope: string) => {
  inflight.clear();
  useQueryCacheStore.getState().setScope(scope);
};
