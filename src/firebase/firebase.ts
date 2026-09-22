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
  // Completely disable persistentLocalCache to prevent all 'Unexpected state (ID: ca9)' assertion crashes
  // These crashes are notoriously common in Firebase JS SDK v10/v11 with React/Next.js HMR and Strict Mode.
  return getFirestore(app);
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
