'use client';

import { firebaseApp, auth, firestore, initializeFirebase } from './firebase';

export { firebaseApp, auth, firestore, initializeFirebase };

export function getSdks(app = firebaseApp) {
  return {
    firebaseApp: app,
    auth,
    firestore,
  };
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './non-blocking-updates';
export * from './non-blocking-login';
export * from './errors';
export * from './error-emitter';
