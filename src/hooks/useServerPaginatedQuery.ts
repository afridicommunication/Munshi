import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ApiResult, PaginatedResponse } from '../lib/apiAdapter';
import {
  buildCacheKey,
  dedupeRequest,
  useQueryCacheStore,
} from '../store/useQueryCacheStore';

interface UseServerPaginatedQueryParams<T> {
  canFetch: boolean;
  fetcher: (page: number) => Promise<ApiResult<PaginatedResponse<T>>>;
  deps: unknown[];
  /** Optional prefix in the shop-scoped Zustand query cache (e.g. 'sales', 'products'). */
  cachePrefix?: string;
  /** Default serverMode state (false for opt-in archive, true for default server pagination). */
  defaultServerMode?: boolean;
  /** Freshness window before background revalidation. Default 60s. */
  staleTimeMs?: number;
  /**
   * Optional local optimistic items (already filtered for the active view).
   * When provided:
   * - Page 1 instantly prepends newly created local items not yet in the server response.
   * - Any item present locally overrides the stale server row in 0ms (edits/reversals).
   * - Locally deleted IDs are removed in 0ms.
   */
  optimisticItems?: T[];
  /** Unique ID extractor used for optimistic merge & delete filtering. */
  getId?: (item: T) => string;
}

/**
 * Reusable server-backed pagination hook with shop-scoped Zustand caching
 * and automatic offline fallback when `canFetch` is false.
 */
export function useServerPaginatedQuery<T>({
  canFetch,
  fetcher,
  deps,
  cachePrefix,
  defaultServerMode = false,
  staleTimeMs = 5 * 60_000,
  optimisticItems,
  getId,
}: UseServerPaginatedQueryParams<T>) {
  const [serverMode, setServerMode] = useState(defaultServerMode);
  const [page, setPage] = useState(1);
  const [localData, setLocalData] = useState<PaginatedResponse<T> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const prevDepsRef = useRef<unknown[]>(deps);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const scope = useQueryCacheStore((s) => s.scope);
  const revision = useQueryCacheStore((s) => s.revision);
  const createdIds = useQueryCacheStore((s) => s.createdIds);
  const deletedIds = useQueryCacheStore((s) => s.deletedIds);
  const setEntry = useQueryCacheStore((s) => s.setEntry);

  const depsKey = useMemo(() => {
    try {
      return JSON.stringify(deps);
    } catch {
      return String(deps.length);
    }
  }, [deps]);

  const cacheKey = cachePrefix ? `${cachePrefix}:p${page}:${depsKey}` : null;
  const fullCacheKey = cacheKey ? buildCacheKey(scope, cacheKey) : null;
  const cachedEntry = useQueryCacheStore((s) =>
    fullCacheKey ? s.entries[fullCacheKey] : undefined
  );

  const resetToFirstPage = useCallback(() => {
    setPage(1);
  }, []);

  useEffect(() => {
    const depsChanged =
      prevDepsRef.current.length !== deps.length ||
      deps.some((d, idx) => !Object.is(d, prevDepsRef.current[idx]));
    if (depsChanged) {
      prevDepsRef.current = deps;
      if (page !== 1) {
        setPage(1);
        return;
      }
    }

    if (!serverMode || !canFetch) return;

    const isFresh =
      reloadNonce === 0 &&
      cachedEntry &&
      cachedEntry.fetchedAt > 0 &&
      Date.now() - cachedEntry.fetchedAt < staleTimeMs;
    if (isFresh) return;

    let cancelled = false;
    if (!cachedEntry) {
      setIsLoading(true);
    }
    setError(null);

    const exec = () => fetcherRef.current(page);
    const reqPromise = fullCacheKey ? dedupeRequest(fullCacheKey, exec) : exec();

    reqPromise
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.data) {
          if (cacheKey) {
            setEntry(cacheKey, res.data);
          } else {
            setLocalData(res.data);
          }
        } else {
          setError(res.error || 'Could not load server records.');
        }
      })
      .catch(() => {
        if (!cancelled) setError('Network error while loading server records.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverMode, canFetch, page, reloadNonce, depsKey, fullCacheKey, staleTimeMs, revision]);

  const refresh = useCallback(() => setReloadNonce((n) => n + 1), []);

  const resolvedData = (
    cacheKey ? (cachedEntry?.data as PaginatedResponse<T> | undefined) : localData
  ) ?? null;

  const merged = useMemo(() => {
    const serverItems = resolvedData?.items ?? [];
    const serverTotal = resolvedData?.total ?? 0;

    if (!getId) {
      return { items: serverItems, total: serverTotal };
    }

    // Build lookup of local optimistic items so edits/reversals reflect in 0ms
    const localById = new Map<string, T>();
    if (optimisticItems) {
      for (const item of optimisticItems) {
        localById.set(getId(item), item);
      }
    }

    const serverIds = new Set<string>();
    let removedCount = 0;
    const overlaidServerItems: T[] = [];

    for (const srv of serverItems) {
      const id = getId(srv);
      if (deletedIds[id]) {
        removedCount += 1;
        continue;
      }
      serverIds.add(id);
      const localMatch = localById.get(id);
      if (localMatch) {
        const srvRec = srv as unknown as Record<string, unknown>;
        const mergedItem: Record<string, unknown> = {
          ...(srv as unknown as Record<string, unknown>),
          ...(localMatch as unknown as Record<string, unknown>),
        };
        // Never let 90-day local data overwrite 5-year SQL server-aggregated fields
        for (const aggKey of [
          'balance',
          'totalSales',
          'totalLoans',
          'totalPaid',
          'payableBalance',
          'totalTaken',
          'totalPaidToShop',
          'totalStock',
          'shelves',
        ]) {
          if (srvRec[aggKey] !== undefined) {
            mergedItem[aggKey] = srvRec[aggKey];
          }
        }
        overlaidServerItems.push(mergedItem as T);
      } else {
        overlaidServerItems.push(srv);
      }
    }

    // On page 1, prepend newly created optimistic items not yet returned by server
    let prependedCount = 0;
    const prepended: T[] = [];
    if (page === 1 && optimisticItems && resolvedData) {
      for (const local of optimisticItems) {
        const id = getId(local);
        if (deletedIds[id] || serverIds.has(id)) continue;
        // Include items created optimistically in this session or still pending sync
        const rec = local as unknown as Record<string, unknown>;
        const isPendingOrFresh =
          Boolean(createdIds[id]) ||
          rec.syncStatus === 'pending_sync' ||
          rec.syncStatus === 'pending' ||
          rec.syncStatus === 'queued';
        if (isPendingOrFresh) {
          prepended.push(local);
          prependedCount += 1;
        }
      }
    }

    return {
      items: prepended.length > 0 ? [...prepended, ...overlaidServerItems] : overlaidServerItems,
      total: Math.max(0, serverTotal + prependedCount - removedCount),
    };
  }, [resolvedData, optimisticItems, getId, createdIds, deletedIds, page]);

  return {
    serverMode: serverMode && canFetch,
    setServerMode,
    page,
    setPage,
    resetToFirstPage,
    items: merged.items,
    total: merged.total,
    totalPages: resolvedData?.totalPages ?? 1,
    isLoading: serverMode && canFetch && !resolvedData && isLoading,
    isFetching: isLoading,
    error,
    refresh,
  };
}
