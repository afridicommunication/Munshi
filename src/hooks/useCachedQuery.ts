import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiResult } from '../lib/apiAdapter';
import {
  buildCacheKey,
  dedupeRequest,
  useQueryCacheStore,
} from '../store/useQueryCacheStore';

interface UseCachedQueryParams<T> {
  /** Unique key inside the active shop scope, for example `dashboard:today`. */
  key: string;
  fetcher: () => Promise<ApiResult<T>>;
  enabled?: boolean;
  /** Data younger than this is served with zero network calls. Default 60s. */
  staleTimeMs?: number;
}

/**
 * Stale-while-revalidate query hook backed by the shop-scoped Zustand cache.
 * - Fresh cache: returns instantly, no request.
 * - Stale cache: returns cached data instantly and refreshes silently.
 * - No cache: `isLoading` is true so the caller can render skeletons.
 */
export function useCachedQuery<T>({
  key,
  fetcher,
  enabled = true,
  staleTimeMs = 5 * 60_000,
}: UseCachedQueryParams<T>) {
  const scope = useQueryCacheStore((s) => s.scope);
  const revision = useQueryCacheStore((s) => s.revision);
  const fullKey = buildCacheKey(scope, key);
  const entry = useQueryCacheStore((s) => s.entries[fullKey]);
  const setEntry = useQueryCacheStore((s) => s.setEntry);

  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const run = useCallback(async () => {
    setIsFetching(true);
    setError(null);
    try {
      const res = await dedupeRequest<ApiResult<T>>(fullKey, () => fetcherRef.current());
      if (res.ok && res.data !== undefined) {
        setEntry(key, res.data);
      } else {
        setError(res.error || 'Could not load data.');
      }
    } catch {
      setError('Network error while loading data.');
    } finally {
      setIsFetching(false);
    }
  }, [fullKey, key, setEntry]);

  const isStale = !entry || entry.fetchedAt === 0;

  useEffect(() => {
    if (!enabled) return;
    const isFresh = entry && entry.fetchedAt > 0 && Date.now() - entry.fetchedAt < staleTimeMs;
    if (isFresh) return;
    void run();
    // Refetch when key changes, cache is invalidated (revision/isStale), or entry is missing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, fullKey, staleTimeMs, run, isStale, revision]);

  return {
    data: entry?.data as T | undefined,
    isLoading: enabled && !entry && isFetching,
    isFetching,
    isStale,
    error,
    refetch: run,
  };
}
