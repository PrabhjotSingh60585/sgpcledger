'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  CACHE_SIZE_UNLIMITED,
  type Firestore,
} from 'firebase/firestore';

/**
 * PRODUCTION SINGLETON INITIALIZATION
 * Safe singleton pattern that prevents multiple Firestore initializations across React re-renders and SSR.
 */
export const firebaseApp: FirebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

function getSafeFirestore(app: FirebaseApp): Firestore {
  if (typeof window === 'undefined') {
    return getFirestore(app);
  }
  
  // Disable persistence in development to prevent HMR assertion errors (ID: ca9)
  if (process.env.NODE_ENV === 'development') {
    return getFirestore(app);
  }

  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
        cacheSizeBytes: CACHE_SIZE_UNLIMITED,
      }),
    });
  } catch {
    // If initializeFirestore was already called on this FirebaseApp, reuse existing instance
    return getFirestore(app);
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
