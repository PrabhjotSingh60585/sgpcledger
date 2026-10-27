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
 * Global Bounded In-Memory Cache (L1 Cache) with LRU eviction and 5-minute TTL.
 * Avoids main-thread blocking synchronous localStorage serialization of entire collections
 * (which exceeds the 5MB browser quota and triggers UI freezes).
 */
const MAX_QUERY_CACHE_SIZE = 50;
const QUERY_CACHE_TTL_MS = 5 * 60 * 1000;

class BoundedQueryCache {
  private cache = new Map<string, { data: any[]; timestamp: number }>();

  get(key: string): any[] | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > QUERY_CACHE_TTL_MS) {
      this.cache.delete(key);
      return null;
    }
    // Refresh LRU order
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.data;
  }

  set(key: string, data: any[]): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= MAX_QUERY_CACHE_SIZE) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, { data, timestamp: Date.now() });
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  keys(): string[] {
    return Array.from(this.cache.keys());
  }
}

const globalQueryMemoryCache = new BoundedQueryCache();

/** Helper to extract a unique, canonical cache key from a CollectionRef or Query without deep circular serialization */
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
      
      const constraints = Array.isArray(refOrQuery._query?.explicitOrderBy)
        ? refOrQuery._query.explicitOrderBy.map((c: any) => `${c.field?.canonicalString?.() || c.field || ''}:${c.dir || ''}`).join(';')
        : '';
      const filters = Array.isArray(refOrQuery._query?.filters)
        ? refOrQuery._query.filters.map((f: any) => `${f.field?.canonicalString?.() || f.field || ''}:${f.op || ''}:${String(f.value ?? '')}`).join(';')
        : '';
      return `${pathStr}__${constraints}__${filters}`;
    }
    return String(refOrQuery);
  } catch {
    return null;
  }
}

/** Clear all in-memory query caches */
export function clearGlobalQueryCache() {
  globalQueryMemoryCache.clear();
}

/** Get cache statistics */
export function getGlobalQueryCacheStats() {
  return {
    cachedQueriesCount: globalQueryMemoryCache.size(),
    keys: globalQueryMemoryCache.keys(),
  };
}

/**
 * React hook to subscribe to a Firestore collection or query in real-time.
 * Features a bounded memory cache for 0ms instantaneous rendering.
 */
export function useCollection<T = any>(
  memoizedTargetRefOrQuery: ((CollectionReference<DocumentData> | Query<DocumentData>) & { __memo?: boolean }) | null | undefined,
): UseCollectionResult<T> {
  type ResultItemType = WithId<T>;
  type StateDataType = ResultItemType[] | null;

  const cacheKey = getQueryCacheKey(memoizedTargetRefOrQuery);
  const initialCachedData = React.useMemo<StateDataType>(() => {
    if (!cacheKey) return null;
    return globalQueryMemoryCache.get(cacheKey) as StateDataType;
  }, [cacheKey]);

  // Initialize with cached memory data for 0ms initial render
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
    const cached = key ? (globalQueryMemoryCache.get(key) as StateDataType) : null;

    if (cached) {
      setData(cached);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
    setError(null);

    // Live onSnapshot listener
    const unsubscribe = onSnapshot(
      memoizedTargetRefOrQuery,
      { includeMetadataChanges: false },
      (snapshot: QuerySnapshot<DocumentData>) => {
        const results: ResultItemType[] = [];
        for (const doc of snapshot.docs) {
          results.push({ ...(doc.data() as T), id: doc.id });
        }

        // Store into global bounded memory cache
        if (key) {
          globalQueryMemoryCache.set(key, results);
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
      unsubscribe();
    };
  }, [memoizedTargetRefOrQuery]);

  if (memoizedTargetRefOrQuery && !memoizedTargetRefOrQuery.__memo) {
    throw new Error(memoizedTargetRefOrQuery + ' was not properly memoized using useMemoFirebase');
  }

  return { data, isLoading, error };
}