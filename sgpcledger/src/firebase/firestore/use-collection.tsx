'use client';

import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import {
  Query,
  onSnapshot,
  DocumentData,
  FirestoreError,
  QuerySnapshot,
  CollectionReference,
} from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

/** Utility type to add an 'id' field to a given type T. */
export type WithId<T> = T & { id: string };

/**
 * Interface for the return value of the useCollection hook.
 * @template T Type of the document data.
 */
export interface UseCollectionResult<T> {
  data: WithId<T>[] | null; // Document data with ID, or null.
  isLoading: boolean;       // True if loading.
  error: FirestoreError | Error | null; // Error object, or null.
}

/* Internal implementation of Query:
  https://github.com/firebase/firebase-js-sdk/blob/c5f08a9bc5da0d2b0207802c972d53724ccef055/packages/firestore/src/lite-api/reference.ts#L143
*/
export interface InternalQuery extends Query<DocumentData> {
  _query: {
    path: {
      canonicalString(): string;
      toString(): string;
    }
  }
}

/**
 * Global Ultra-Fast In-Memory Cache (L1 Cache)
 * Provides 0ms instantaneous reads on page navigation, tab switches, and re-renders.
 */
const globalQueryMemoryCache = new Map<string, any[]>();
const globalQueryTimestampCache = new Map<string, number>();

/** Helper to extract a unique, canonical cache key from a CollectionRef or Query */
export function getQueryCacheKey(refOrQuery: any): string | null {
  if (!refOrQuery) return null;
  try {
    if (refOrQuery.type === 'collection') {
      return (refOrQuery as CollectionReference).path;
    }
    if (refOrQuery._query?.path) {
      const pathStr = refOrQuery._query.path.canonicalString
        ? refOrQuery._query.path.canonicalString()
        : refOrQuery._query.path.toString();
      
      // Include stringified constraints if present
      const constraints = refOrQuery._query?.explicitOrderBy || [];
      const filters = refOrQuery._query?.filters || [];
      return `${pathStr}__${JSON.stringify(constraints)}__${JSON.stringify(filters)}`;
    }
    return String(refOrQuery);
  } catch {
    return null;
  }
}

/** Clear all in-memory query caches */
export function clearGlobalQueryCache() {
  globalQueryMemoryCache.clear();
  globalQueryTimestampCache.clear();
}

/** Get cache statistics */
export function getGlobalQueryCacheStats() {
  return {
    cachedQueriesCount: globalQueryMemoryCache.size,
    keys: Array.from(globalQueryMemoryCache.keys()),
  };
}

/**
 * React hook to subscribe to a Firestore collection or query in real-time.
 * Features an Ultra-Fast Memory Cache for 0ms instantaneous rendering.
 */
export function useCollection<T = any>(
  memoizedTargetRefOrQuery: ((CollectionReference<DocumentData> | Query<DocumentData>) & { __memo?: boolean }) | null | undefined,
): UseCollectionResult<T> {
  type ResultItemType = WithId<T>;
  type StateDataType = ResultItemType[] | null;

  const cacheKey = getQueryCacheKey(memoizedTargetRefOrQuery);
  const initialCachedData = React.useMemo<StateDataType>(() => {
    if (!cacheKey) return null;
    const mem = globalQueryMemoryCache.get(cacheKey) as StateDataType;
    if (mem) return mem;
    if (typeof window !== 'undefined') {
      try {
        const disk = localStorage.getItem(`sgpc_l2_q_${cacheKey}`);
        if (disk) {
          const parsed = JSON.parse(disk);
          if (Array.isArray(parsed)) {
            globalQueryMemoryCache.set(cacheKey, parsed);
            return parsed;
          }
        }
      } catch (_) {}
    }
    return null;
  }, [cacheKey]);

  // Initialize with cached memory/disk data for 0ms initial render!
  const [data, setData] = useState<StateDataType>(initialCachedData || null);
  const [isLoading, setIsLoading] = useState<boolean>(!initialCachedData && !!memoizedTargetRefOrQuery);
  const [error, setError] = useState<FirestoreError | Error | null>(null);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!memoizedTargetRefOrQuery) {
      setData(null);
      setIsLoading(false);
      setError(null);
      return;
    }

    const key = getQueryCacheKey(memoizedTargetRefOrQuery);
    let cached = key ? (globalQueryMemoryCache.get(key) as StateDataType) : null;
    if (!cached && key && typeof window !== 'undefined') {
      try {
        const disk = localStorage.getItem(`sgpc_l2_q_${key}`);
        if (disk) {
          cached = JSON.parse(disk);
          if (Array.isArray(cached)) {
            globalQueryMemoryCache.set(key, cached);
          }
        }
      } catch (_) {}
    }

    if (cached) {
      setData(cached);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
    setError(null);

    // Stale-While-Revalidate onSnapshot listener
    const unsubscribe = onSnapshot(
      memoizedTargetRefOrQuery,
      { includeMetadataChanges: false },
      (snapshot: QuerySnapshot<DocumentData>) => {
        const results: ResultItemType[] = [];
        for (const doc of snapshot.docs) {
          results.push({ ...(doc.data() as T), id: doc.id });
        }

        // Store into global ultra-fast memory cache
        if (key) {
          globalQueryMemoryCache.set(key, results);
          globalQueryTimestampCache.set(key, Date.now());
          // Offload synchronous disk serialization off the critical render frame
          if (typeof window !== 'undefined') {
            const saveToDisk = () => {
              try {
                localStorage.setItem(`sgpc_l2_q_${key}`, JSON.stringify(results));
              } catch (_) {}
            };
            if ('requestIdleCallback' in window) {
              (window as any).requestIdleCallback(saveToDisk, { timeout: 1000 });
            } else {
              setTimeout(saveToDisk, 50);
            }
          }
        }

        if (isMountedRef.current) {
          setData(results);
          setError(null);
          setIsLoading(false);
        }
      },
      (err: FirestoreError) => {
        // If offline or service unavailable, maintain cached data without fatal error
        const isOffline = (typeof navigator !== 'undefined' && !navigator.onLine) || err.code === 'unavailable' || err.message?.toLowerCase().includes('offline');
        if (isOffline) {
          if (isMountedRef.current) {
            setIsLoading(false);
          }
          return;
        }

        const path: string =
          memoizedTargetRefOrQuery.type === 'collection'
            ? (memoizedTargetRefOrQuery as CollectionReference).path
            : (memoizedTargetRefOrQuery as unknown as InternalQuery)._query.path.canonicalString();

        const contextualError = new FirestorePermissionError({
          operation: 'list',
          path,
        });

        if (isMountedRef.current) {
          setError(contextualError);
          setIsLoading(false);
        }

        // trigger global error propagation
        errorEmitter.emit('permission-error', contextualError);
      }
    );

    return () => {
      // Delay unsubscription slightly to avoid Firebase SDK HMR target ID (ca9/b815) races
      setTimeout(() => unsubscribe(), 10);
    };
  }, [memoizedTargetRefOrQuery]);

  if (memoizedTargetRefOrQuery && !memoizedTargetRefOrQuery.__memo) {
    throw new Error(memoizedTargetRefOrQuery + ' was not properly memoized using useMemoFirebase');
  }

  return { data, isLoading, error };
}