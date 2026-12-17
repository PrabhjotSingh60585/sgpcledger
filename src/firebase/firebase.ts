'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  browserSessionPersistence,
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
 * Native app sessions use in-memory persistence. Browser sessions use
 * browserSessionPersistence, so closing the browser session ends authentication
 * instead of silently restoring a persistent login on the next browser launch.
 */
export const firebaseApp: FirebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// A cached offline session is an authentication session, not just cached data.
// Never restore it after a native app process has been restarted. Keep the
// offline credential vault so the user can explicitly authenticate again.
if (typeof window !== 'undefined') {
  try {
    // Remove legacy localStorage-based offline sessions. Offline login state is
    // now scoped to sessionStorage and cannot survive a closed browser session.
    window.localStorage.removeItem('sgpc_active_offline_session');
  } catch (error) {
    console.warn('[Auth] Could not clear the previous browser offline session:', error);
  }

  // Global suppression shield for legacy cached Firestore ID:ca9 / ID:b815 stream assertions
  window.addEventListener('unhandledrejection', (event) => {
    const msg = String(event?.reason?.message || event?.reason || '');
    if (msg.includes('ca9') || msg.includes('b815') || (msg.includes('FIRESTORE') && msg.includes('INTERNAL ASSERTION FAILED'))) {
      console.warn('[Firestore Shield] Intercepted legacy Firestore stream assertion:', msg);
      event.preventDefault();
      event.stopImmediatePropagation?.();
    }
  });

  window.addEventListener('error', (event) => {
    const msg = String(event?.message || event?.error?.message || '');
    if (msg.includes('ca9') || msg.includes('b815') || (msg.includes('FIRESTORE') && msg.includes('INTERNAL ASSERTION FAILED'))) {
      console.warn('[Firestore Shield] Intercepted legacy Firestore stream assertion error:', msg);
      event.preventDefault();
      event.stopImmediatePropagation?.();
    }
  });
}

function createAuth(app: FirebaseApp): Auth {
  try {
    return initializeAuth(app, {
      persistence: browserSessionPersistence,
    });
  } catch (error: unknown) {
    // Another module may already have initialized Auth for this Firebase app.
    // Reuse it rather than crashing startup. This fallback is logged because
    // it may retain the persistence mode chosen by the first initializer.
    if (
      (error as { code?: string; message?: string })?.code === 'auth/already-initialized' ||
      String((error as { code?: string; message?: string })?.message || '').toLowerCase().includes('already initialized')
    ) {
      console.warn('[Auth] Auth was initialized earlier; reusing the existing instance. Check that no module initializes Firebase Auth before firebase.ts.');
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
  } catch (err: unknown) {
    if ((err as { code?: string; message?: string })?.code === 'failed-precondition' || String((err as { code?: string; message?: string })?.message || '').includes('already been started')) {
      return getFirestore(app);
    }

    console.warn('[Firestore] Multi-tab persistent cache failed. Attempting Single-Tab Persistent Cache fallback:', (err as { code?: string; message?: string })?.message || err);
    pruneBloatedLocalStorageKeys(true);

    // Tier 2: Single-Tab Persistent Cache
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentSingleTabManager({ forceOwnership: true }),
          cacheSizeBytes: CACHE_SIZE_UNLIMITED,
        }),
      });
    } catch (singleErr: unknown) {
      if ((singleErr as { code?: string; message?: string })?.code === 'failed-precondition' || String((singleErr as { code?: string; message?: string })?.message || '').includes('already been started')) {
        return getFirestore(app);
      }

      console.warn('[Firestore] Single-tab persistent cache failed. Attempting In-Memory Cache fallback:', (singleErr as { code?: string; message?: string })?.message || singleErr);

      // Tier 3: In-Memory Cache (Immune to all browser storage & quota errors)
      try {
        return initializeFirestore(app, {
          localCache: memoryLocalCache(),
        });
      } catch (memErr: unknown) {
        if ((memErr as { code?: string; message?: string })?.code === 'failed-precondition' || String((memErr as { code?: string; message?: string })?.message || '').includes('already been started')) {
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
