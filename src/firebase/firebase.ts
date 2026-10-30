'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { Capacitor } from '@capacitor/core';
import {
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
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
 * Native app sessions intentionally use in-memory Firebase Auth persistence.
 * Android clears process memory on force-stop, so the next cold launch requires
 * a fresh sign-in. Browser sessions retain the existing Firebase persistence.
 */
export const firebaseApp: FirebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

const isNativeApp =
  typeof window !== 'undefined' && Capacitor.isNativePlatform();

// A cached offline session is an authentication session, not just cached data.
// Never restore it after a native app process has been restarted. Keep the
// offline credential vault so the user can explicitly authenticate again.
if (isNativeApp) {
  try {
    window.localStorage.removeItem('sgpc_active_offline_session');
  } catch (error) {
    console.warn('[Auth] Could not clear the previous native offline session:', error);
  }
}

function createAuth(app: FirebaseApp): Auth {
  if (!isNativeApp) return getAuth(app);

  try {
    return initializeAuth(app, { persistence: inMemoryPersistence });
  } catch (error: any) {
    // Another module may already have initialized Auth for this Firebase app.
    // Reuse it rather than crashing startup. This fallback is logged because
    // it may retain the persistence mode chosen by the first initializer.
    if (
      error?.code === 'auth/already-initialized' ||
      String(error?.message || '').toLowerCase().includes('already initialized')
    ) {
      console.warn('[Auth] Native Auth was initialized earlier; reusing the existing instance.');
      return getAuth(app);
    }
    throw error;
  }
}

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
export const auth: Auth = createAuth(firebaseApp);

export function initializeFirebase() {
  return {
    firebaseApp,
    auth,
    firestore,
  };
}
