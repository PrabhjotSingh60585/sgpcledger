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
import { bumpCacheGeneration, getCacheGeneration, getCacheScopeToken, subscribeCacheScope } from './cache-identity';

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
    };
  };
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

function stableSerialize(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (value instanceof Date) return `date:${value.toISOString()}`;
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`).join(',')}}`;
  }
  return String(value);
}

function canonicalField(field: any): string {
  return String(field?.canonicalString?.() || field?._internalPath || field || '');
}

function canonicalBound(bound: any): string {
  if (!bound) return '';
  if (Array.isArray(bound.fields)) {
    return `${bound.before ? 'before' : 'after'}:${bound.fields.map(canonicalField).join(',')}`;
  }
  return stableSerialize(bound);
}

/**
 * Builds a collision-resistant cache key from a CollectionRef or Query.
 *
 * The key includes Firebase project/database, collection path (including
 * collection-group identity), typed filters and values, order, limit, bounds,
 * and the authenticated principal/permission epoch. It does not rely on
 * private Query internals alone: any missing descriptor produces a stable
 * fallback derived from the public reference path.
 */
export function getQueryCacheKey(refOrQuery: any): string | null {
  if (!refOrQuery) return null;
  try {
    const scopeToken = getCacheScopeToken();
    const firestore = refOrQuery.firestore;
    const databaseId = firestore?._databaseId;
    const dbToken = databaseId
      ? `${databaseId.projectId || ''}/${databaseId.database || '(default)'}`
      : 'default-db';

    if (refOrQuery.type === 'collection') {
      return `c:${dbToken}:${refOrQuery.path}:${scopeToken}`;
    }

    const internal = refOrQuery._query || refOrQuery.query || {};
    const pathObj = internal.path;
    const pathStr = pathObj
      ? (pathObj.canonicalString ? pathObj.canonicalString() : String(pathObj))
      : String(refOrQuery.path || '');

    const collectionGroup = internal.collectionGroup
      ? canonicalField(internal.collectionGroup)
      : '';
    const queryKind = collectionGroup ? `g:${collectionGroup}` : 'q';

    const constraints = Array.isArray(internal.explicitOrderBy)
      ? internal.explicitOrderBy
          .map((c: any) => `${canonicalField(c.field)}:${String(c.dir || '')}`)
          .join(';')
      : '';
    const filters = Array.isArray(internal.filters)
      ? internal.filters
          .map((f: any) => {
            const value = f.value?.value !== undefined ? stableSerialize(f.value) : stableSerialize(f.value);
            return `${canonicalField(f.field)}:${String(f.op || '')}:${value}`;
          })
          .join(';')
      : '';
    const limit = internal.limit !== null && internal.limit !== undefined
      ? `${String(internal.limit)}:${String(internal.limitType || '')}`
      : '';
    const startAt = canonicalBound(internal.startAt);
    const endAt = canonicalBound(internal.endAt);

    return `${queryKind}:${dbToken}:${pathStr}__order=${constraints}__filters=${filters}__limit=${limit}__start=${startAt}__end=${endAt}__scope=${scopeToken}`;
  } catch {
    return null;
  }
}

/** Clear all in-memory query caches and invalidate pending callbacks. */
export function clearGlobalQueryCache() {
  bumpCacheGeneration();
  globalQueryMemoryCache.clear();
}

/** Get cache statistics */
export function getGlobalQueryCacheStats() {
  return {
    cachedQueriesCount: globalQueryMemoryCache.size(),
    generation: getCacheGeneration(),
    keys: globalQueryMemoryCache.keys(),
  };
}

type QueryState<T> = {
  key: string | null;
  data: WithId<T>[] | null;
  isLoading: boolean;
  error: FirestoreError | Error | null;
};

/**
 * React hook to subscribe to a Firestore collection or query in real-time.
 * Features a bounded memory cache scoped by exact query identity. Data from a
 * previous query/scope is hidden immediately when the target changes.
 */
export function useCollection<T = any>(
  memoizedTargetRefOrQuery: ((CollectionReference<DocumentData> | Query<DocumentData>) & { __memo?: boolean }) | null | undefined,
): UseCollectionResult<T> {
  type ResultItemType = WithId<T>;
  type StateDataType = ResultItemType[] | null;

  // Observe identity changes rather than waiting for an unrelated render.
  React.useSyncExternalStore(subscribeCacheScope, getCacheScopeToken, getCacheScopeToken);
  const cacheKey = getQueryCacheKey(memoizedTargetRefOrQuery);
  const initialCachedData = React.useMemo<StateDataType>(() => {
    if (!cacheKey) return null;
    return globalQueryMemoryCache.get(cacheKey) as StateDataType;
  }, [cacheKey]);

  const [state, setState] = useState<QueryState<T>>(() => ({
    key: cacheKey,
    data: initialCachedData || null,
    isLoading: !initialCachedData && !!memoizedTargetRefOrQuery,
    error: null,
  }));

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (!memoizedTargetRefOrQuery) {
      setState({ key: null, data: null, isLoading: false, error: null });
      return () => { active = false; };
    }

    const key = cacheKey;
    const cached = key ? (globalQueryMemoryCache.get(key) as StateDataType) : null;

    // Replace state for the new key. Never keep the old query's rows while
    // loading the new institution/scope.
    setState({
      key,
      data: cached ?? null,
      isLoading: !cached,
      error: null,
    });

    const unsubscribe = onSnapshot(
      memoizedTargetRefOrQuery,
      { includeMetadataChanges: false },
      (snapshot: QuerySnapshot<DocumentData>) => {
        if (!active || getQueryCacheKey(memoizedTargetRefOrQuery) !== key) return;

        const results: ResultItemType[] = [];
        for (const doc of snapshot.docs) {
          results.push({ ...(doc.data() as T), id: doc.id });
        }

        if (key) {
          globalQueryMemoryCache.set(key, results);
        }

        if (isMountedRef.current) {
          setState({ key, data: results, isLoading: false, error: null });
        }
      },
      (err: FirestoreError) => {
        if (!active || getQueryCacheKey(memoizedTargetRefOrQuery) !== key) return;
        // If offline or service unavailable, retain only data already loaded
        // for this exact key and stop loading. Missing data stays null.
        const isOffline = (typeof navigator !== 'undefined' && !navigator.onLine) || err.code === 'unavailable' || err.message?.toLowerCase().includes('offline');
        if (isOffline) {
          if (isMountedRef.current) {
            setState((prev) => ({
              key,
              data: prev.key === key ? prev.data : cached,
              isLoading: false,
              error: err,
            }));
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
          setState({
            key,
            data: null,
            isLoading: false,
            error: contextualError,
          });
        }

        // trigger global error propagation
        errorEmitter.emit('permission-error', contextualError);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [memoizedTargetRefOrQuery, cacheKey]);

  if (memoizedTargetRefOrQuery && !memoizedTargetRefOrQuery.__memo) {
    throw new Error(memoizedTargetRefOrQuery + ' was not properly memoized using useMemoFirebase');
  }

  const current = state.key === cacheKey
    ? state
    : {
        key: cacheKey,
        data: initialCachedData || null,
        isLoading: !initialCachedData && !!memoizedTargetRefOrQuery,
        error: null,
      };

  return { data: current.data, isLoading: current.isLoading, error: current.error };
}
