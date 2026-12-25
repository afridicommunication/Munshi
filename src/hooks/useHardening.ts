import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Debounces a rapidly changing value (e.g., search query over 1,000+ rows).
 * Immediately clears when the value becomes empty for snappy reset UX.
 */
export function useDebouncedValue<T>(value: T, delayMs: number = 150): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    if (value === '' || value === null || value === undefined) {
      setDebounced(value);
      return;
    }
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Synchronous ref-backed double-submit lock with brief cooldown.
 * Prevents duplicate bills, loans, payments, or dealers when users rapidly double-click
 * or double-press F10 / Ctrl+Enter before React finishes re-rendering.
 */
export function useSubmitLock(cooldownMs: number = 450) {
  const lockRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const runLocked = useCallback(
    async <T,>(fn: () => T | Promise<T>): Promise<T | undefined> => {
      if (lockRef.current) return undefined;
      lockRef.current = true;
      setIsLocked(true);

      try {
        return await fn();
      } finally {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          lockRef.current = false;
          setIsLocked(false);
          timerRef.current = null;
        }, cooldownMs);
      }
    },
    [cooldownMs]
  );

  return { isLocked, runLocked };
}
