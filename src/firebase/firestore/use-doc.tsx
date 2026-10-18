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

/** Global in-memory cache for documents */
const globalDocMemoryCache = new Map<string, any>();

export function clearGlobalDocCache() {
  globalDocMemoryCache.clear();
}

/**
 * React hook to subscribe to a single Firestore document in real-time.
 * Features ultra-fast in-memory cache for instantaneous 0ms rendering.
 */
export function useDoc<T = any>(
  memoizedDocRef: DocumentReference<DocumentData> | null | undefined,
): UseDocResult<T> {
  type StateDataType = WithId<T> | null;

  const pathKey = memoizedDocRef ? memoizedDocRef.path : null;
  const initialCachedData = React.useMemo<StateDataType>(() => {
    if (!pathKey) return null;
    const mem = globalDocMemoryCache.get(pathKey) as StateDataType;
    if (mem) return mem;
    if (typeof window !== 'undefined') {
      try {
        const disk = localStorage.getItem(`sgpc_l2_d_${pathKey}`);
        if (disk) {
          const parsed = JSON.parse(disk);
          if (parsed && typeof parsed === 'object') {
            globalDocMemoryCache.set(pathKey, parsed);
            return parsed;
          }
        }
      } catch (_) {}
    }
    return null;
  }, [pathKey]);

  const [data, setData] = useState<StateDataType>(initialCachedData || null);
  const [isLoading, setIsLoading] = useState<boolean>(!initialCachedData && !!memoizedDocRef);
  const [error, setError] = useState<FirestoreError | Error | null>(null);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!memoizedDocRef) {
      setData(null);
      setIsLoading(false);
      setError(null);
      return;
    }

    const path = memoizedDocRef.path;
    let cached = globalDocMemoryCache.get(path) as StateDataType;
    if (!cached && typeof window !== 'undefined') {
      try {
        const disk = localStorage.getItem(`sgpc_l2_d_${path}`);
        if (disk) {
          cached = JSON.parse(disk);
          if (cached) globalDocMemoryCache.set(path, cached);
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

    const unsubscribe = onSnapshot(
      memoizedDocRef,
      { includeMetadataChanges: false },
      (snapshot: DocumentSnapshot<DocumentData>) => {
        if (snapshot.exists()) {
          const docData = { ...(snapshot.data() as T), id: snapshot.id };
          globalDocMemoryCache.set(path, docData);
          if (typeof window !== 'undefined') {
            const saveDocToDisk = () => {
              try {
                localStorage.setItem(`sgpc_l2_d_${path}`, JSON.stringify(docData));
              } catch (_) {}
            };
            if ('requestIdleCallback' in window) {
              (window as any).requestIdleCallback(saveDocToDisk, { timeout: 1000 });
            } else {
              setTimeout(saveDocToDisk, 50);
            }
          }
          if (isMountedRef.current) {
            setData(docData);
            setError(null);
            setIsLoading(false);
          }
        } else {
          globalDocMemoryCache.delete(path);
          if (typeof window !== 'undefined') {
            try {
              localStorage.removeItem(`sgpc_l2_d_${path}`);
            } catch (_) {}
          }
          if (isMountedRef.current) {
            setData(null);
            setError(null);
            setIsLoading(false);
          }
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

        const contextualError = new FirestorePermissionError({
          operation: 'get',
          path: memoizedDocRef.path,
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
  }, [memoizedDocRef]);

  return { data, isLoading, error };
}