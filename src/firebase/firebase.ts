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

function cleanOrphanedFirestoreLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('firestore_clients_') || key.startsWith('firestore_mutations_'))) {
        keysToRemove.push(key);
      }
    }
    // If there are accumulated stale client keys (> 20), or localStorage is nearing capacity, clear them
    if (keysToRemove.length > 5) {
      keysToRemove.forEach((k) => {
        try { localStorage.removeItem(k); } catch (_) {}
      });
    }
  } catch (_) {}
}

function getSafeFirestore(app: FirebaseApp): Firestore {
  if (typeof window === 'undefined') {
    return getFirestore(app);
  }

  // Pre-clean any stale client heartbeat keys that may have accumulated and breached quota
  cleanOrphanedFirestoreLocalStorage();

  // Try 1: Standard persistent local cache (IndexedDB based)
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache(),
    });
  } catch (err1) {
    console.warn('Persistent local cache init failed, attempting cleanup fallback:', err1);
    
    // Purge any conflicting client keys
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.includes('firestore')) {
          localStorage.removeItem(k);
        }
      }
    } catch (_) {}

    // Try 2: Standard getFirestore
    try {
      return getFirestore(app);
    } catch (err2) {
      console.warn('Default getFirestore fallback failed:', err2);
      return getFirestore(app);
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
