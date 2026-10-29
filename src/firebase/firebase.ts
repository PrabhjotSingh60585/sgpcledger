'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  memoryLocalCache,
  CACHE_SIZE_UNLIMITED,
  type Firestore,
} from 'firebase/firestore';
import { installLocalStorageSafetyGuard, pruneBloatedLocalStorageKeys } from '@/lib/storage-safety';

/**
 * PRODUCTION SINGLETON INITIALIZATION
 * Safe singleton pattern that prevents multiple Firestore initializations across React re-renders and SSR.
 * Integrates storage quota safety and multi-level cache fallback to completely eliminate
 * "FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815)" QuotaExceededError crashes.
 */
export const firebaseApp: FirebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

function getSafeFirestore(app: FirebaseApp): Firestore {
  if (typeof window === 'undefined') {
    return getFirestore(app);
  }

  // Pre-emptively install localStorage protection & prune dead caches
  installLocalStorageSafetyGuard();

  // Tier 1: Multi-Tab Persistent Cache
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
        cacheSizeBytes: CACHE_SIZE_UNLIMITED,
      }),
    });
  } catch (err: any) {
    // If already started, getFirestore(app) returns the active instance
    if (err?.code === 'failed-precondition' || String(err?.message || '').includes('already been started')) {
      return getFirestore(app);
    }

    console.warn('[Firestore] Multi-tab persistent cache failed. Attempting Single-Tab Persistent Cache fallback:', err?.message || err);
    pruneBloatedLocalStorageKeys(true);

    // Tier 2: Single-Tab Persistent Cache
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentSingleTabManager({ forceOwnership: true }),
          cacheSizeBytes: CACHE_SIZE_UNLIMITED,
        }),
      });
    } catch (singleErr: any) {
      if (singleErr?.code === 'failed-precondition' || String(singleErr?.message || '').includes('already been started')) {
        return getFirestore(app);
      }

      console.warn('[Firestore] Single-tab persistent cache failed. Attempting In-Memory Cache fallback:', singleErr?.message || singleErr);

      // Tier 3: In-Memory Cache (Immune to all browser storage & quota errors)
      try {
        return initializeFirestore(app, {
          localCache: memoryLocalCache(),
        });
      } catch (memErr: any) {
        if (memErr?.code === 'failed-precondition' || String(memErr?.message || '').includes('already been started')) {
          return getFirestore(app);
        }
        console.warn('[Firestore] Falling back to standard getFirestore:', memErr);
        return getFirestore(app);
      }
    }
  }
}

export const firestore: Firestore = getSafeFirestore(firebaseApp);
export const auth: Auth = getAuth(firebaseApp);

export function initializeFirebase() {
  return {
    firebaseApp,
    auth,
    firestore,
  };
}
