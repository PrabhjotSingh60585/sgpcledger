'use client';

import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import {
  DocumentReference,
  onSnapshot,
  DocumentData,
  FirestoreError,
  DocumentSnapshot,
} from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { bumpCacheGeneration, getCacheScopeToken, subscribeCacheScope } from './cache-identity';

/** Utility type to add an 'id' field to a given type T. */
type WithId<T> = T & { id: string };

/**
 * Interface for the return value of the useDoc hook.
 * @template T Type of the document data.
 */
export interface UseDocResult<T> {
  data: WithId<T> | null; // Document data with ID, or null.
  isLoading: boolean;       // True if loading.
  error: FirestoreError | Error | null; // Error object, or null.
}

/** Global bounded in-memory cache for documents with LRU eviction (max 100 documents, 5 min TTL) */
const MAX_DOC_CACHE_SIZE = 100;
const DOC_CACHE_TTL_MS = 5 * 60 * 1000;

class BoundedDocCache {
  private cache = new Map<string, { data: any; timestamp: number }>();

  get(key: string): any | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > DOC_CACHE_TTL_MS) {
      this.cache.delete(key);
      return null;
    }
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.data;
  }

  set(key: string, data: any): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= MAX_DOC_CACHE_SIZE) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, { data, timestamp: Date.now() });
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }
}

const globalDocMemoryCache = new BoundedDocCache();

export function clearGlobalDocCache() {
  bumpCacheGeneration();
  globalDocMemoryCache.clear();
}

function getDocCacheKey(refOrDoc: any): string | null {
  if (!refOrDoc) return null;
  try {
    const databaseId = refOrDoc.firestore?._databaseId;
    const dbToken = databaseId
      ? `${databaseId.projectId || ''}/${databaseId.database || '(default)'}`
      : 'default-db';
    return `d:${dbToken}:${refOrDoc.path}:${getCacheScopeToken()}`;
  } catch {
    return null;
  }
}

type DocState<T> = {
  key: string | null;
  data: WithId<T> | null;
  isLoading: boolean;
  error: FirestoreError | Error | null;
};

/**
 * React hook to subscribe to a single Firestore document in real-time.
 * Features a bounded memory cache scoped by database, path, principal and
 * permission epoch. Old document data is hidden immediately on target change.
 */
export function useDoc<T = any>(
  memoizedDocRef: DocumentReference<DocumentData> | null | undefined,
): UseDocResult<T> {
  type StateDataType = WithId<T> | null;

  // A login, permission change or explicit cache clear invalidates the listener key.
  React.useSyncExternalStore(subscribeCacheScope, getCacheScopeToken, getCacheScopeToken);
  const pathKey = getDocCacheKey(memoizedDocRef);
  const initialCachedData = React.useMemo<StateDataType>(() => {
    if (!pathKey) return null;
    return globalDocMemoryCache.get(pathKey) as StateDataType;
  }, [pathKey]);

  const [state, setState] = useState<DocState<T>>(() => ({
    key: pathKey,
    data: initialCachedData || null,
    isLoading: !initialCachedData && !!memoizedDocRef,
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

    if (!memoizedDocRef) {
      setState({ key: null, data: null, isLoading: false, error: null });
      return () => { active = false; };
    }

    const cacheKey = pathKey;
    const cached = cacheKey ? (globalDocMemoryCache.get(cacheKey) as StateDataType) : null;

    setState({
      key: cacheKey,
      data: cached ?? null,
      isLoading: !cached,
      error: null,
    });

    const unsubscribe = onSnapshot(
      memoizedDocRef,
      { includeMetadataChanges: false },
      (snapshot: DocumentSnapshot<DocumentData>) => {
        if (!active || getDocCacheKey(memoizedDocRef) !== cacheKey) return;

        if (snapshot.exists()) {
          const docData = { ...(snapshot.data() as T), id: snapshot.id };
          if (cacheKey) globalDocMemoryCache.set(cacheKey, docData);

          if (isMountedRef.current) {
            setState({ key: cacheKey, data: docData, isLoading: false, error: null });
          }
        } else {
          if (cacheKey) globalDocMemoryCache.delete(cacheKey);

          if (isMountedRef.current) {
            setState({ key: cacheKey, data: null, isLoading: false, error: null });
          }
        }
      },
      (err: FirestoreError) => {
        if (!active || getDocCacheKey(memoizedDocRef) !== cacheKey) return;
        // If offline or service unavailable, retain only data already loaded
        // for this exact key and stop loading. Missing data stays null.
        const isOffline = (typeof navigator !== 'undefined' && !navigator.onLine) || err.code === 'unavailable' || err.message?.toLowerCase().includes('offline');
        if (isOffline) {
          if (isMountedRef.current) {
            setState((prev) => ({
              key: cacheKey,
              data: prev.key === cacheKey ? prev.data : cached,
              isLoading: false,
              error: err,
            }));
          }
          return;
        }

        const contextualError = new FirestorePermissionError({
          operation: 'get',
          path: memoizedDocRef.path,
        });

        if (isMountedRef.current) {
          setState({ key: cacheKey, data: null, isLoading: false, error: contextualError });
        }

        // trigger global error propagation
        errorEmitter.emit('permission-error', contextualError);
      }
    );

    return () => {
      active = false;
      // Delay unsubscription slightly to avoid Firebase SDK HMR target ID (ca9/b815) races
      setTimeout(() => unsubscribe(), 10);
    };
  }, [memoizedDocRef, pathKey]);

  const current = state.key === pathKey
    ? state
    : {
        key: pathKey,
        data: initialCachedData || null,
        isLoading: !initialCachedData && !!memoizedDocRef,
        error: null,
      };

  return { data: current.data, isLoading: current.isLoading, error: current.error };
}
