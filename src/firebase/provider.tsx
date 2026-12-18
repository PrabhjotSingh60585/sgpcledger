'use client';

import React, { DependencyList, createContext, useContext, ReactNode, useMemo, useState, useEffect } from 'react';
import { FirebaseApp } from 'firebase/app';
import { Firestore } from 'firebase/firestore';
import { Auth, User, onAuthStateChanged } from 'firebase/auth';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';
import { getActiveOfflineSession, createSyntheticOfflineFirebaseUser } from '@/lib/offline-auth';

interface FirebaseProviderProps {
  children: ReactNode;
  firebaseApp: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
}

// Internal state for user authentication
interface UserAuthState {
  user: User | null;
  isUserLoading: boolean;
  userError: Error | null;
}

// Combined state for the Firebase context
export interface FirebaseContextState {
  areServicesAvailable: boolean; // True if core services (app, firestore, auth instance) are provided
  firebaseApp: FirebaseApp | null;
  firestore: Firestore | null;
  auth: Auth | null; // The Auth service instance
  // User authentication state
  user: User | null;
  isUserLoading: boolean; // True during initial auth check
  userError: Error | null; // Error from auth listener
}

// Return type for useFirebase()
export interface FirebaseServicesAndUser {
  firebaseApp: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
  user: User | null;
  isUserLoading: boolean;
  userError: Error | null;
}

// Return type for useUser() - specific to user auth state
export interface UserHookResult { // Renamed from UserAuthHookResult for consistency if desired, or keep as UserAuthHookResult
  user: User | null;
  isUserLoading: boolean;
  userError: Error | null;
  loading: boolean;
}

// React Context
export const FirebaseContext = createContext<FirebaseContextState | undefined>(undefined);

/**
 * FirebaseProvider manages and provides Firebase services and user authentication state.
 * Fully offline capable with seamless offline session restoration.
 */
export const FirebaseProvider: React.FC<FirebaseProviderProps> = ({
  children,
  firebaseApp,
  firestore,
  auth,
}) => {
  const [userAuthState, setUserAuthState] = useState<UserAuthState>(() => {
    if (auth?.currentUser && !auth.currentUser.isAnonymous) {
      return {
        user: auth.currentUser,
        isUserLoading: false,
        userError: null,
      };
    }
    // Check initial offline session if in browser
    if (typeof window !== 'undefined') {
      const offlineProfile = getActiveOfflineSession();
      if (offlineProfile) {
        return {
          user: createSyntheticOfflineFirebaseUser(offlineProfile),
          isUserLoading: false,
          userError: null,
        };
      }
    }
    return {
      user: null,
      isUserLoading: true,
      userError: null,
    };
  });

  // Effect to subscribe to Firebase auth state changes and offline session events
  useEffect(() => {
    const checkOfflineFallback = () => {
      const offlineProfile = getActiveOfflineSession();
      if (offlineProfile) {
        const syntheticUser = createSyntheticOfflineFirebaseUser(offlineProfile);
        setUserAuthState({ user: syntheticUser, isUserLoading: false, userError: null });
        return true;
      }
      return false;
    };

    const handleAuthEvent = () => {
      const hasOffline = checkOfflineFallback();
      if (!hasOffline && (!auth?.currentUser || auth.currentUser.isAnonymous)) {
        setUserAuthState({ user: auth?.currentUser || null, isUserLoading: false, userError: null });
      }
    };

    window.addEventListener('sgpc-auth-changed', handleAuthEvent);

    if (!auth) {
      const hasOffline = checkOfflineFallback();
      if (!hasOffline) {
        setUserAuthState({ user: null, isUserLoading: false, userError: new Error("Auth service not provided.") });
      }
      return () => {
        window.removeEventListener('sgpc-auth-changed', handleAuthEvent);
      };
    }

    // Safety timeout: Ensure loading state does not hang on mobile when Firebase Auth is slow or offline.
    // IMPORTANT: This must never resolve before Firebase has restored the persisted browser session.
    // Resolving early reported `user: null` while the session was still being restored, which made the
    // dashboard shell treat a normal slide open/reload as "signed out" and bounce to /login.
    // `onAuthStateChanged` always fires once restoration settles (even with a null user), so this
    // timer is only a fallback for a stuck SDK.
    const safetyTimer = setTimeout(() => {
      setUserAuthState((prev) => {
        if (prev.isUserLoading) {
          const hasOffline = checkOfflineFallback();
          if (!hasOffline) {
            return { ...prev, isUserLoading: false };
          }
        }
        return prev;
      });
    }, 6000);

    const unsubscribe = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        clearTimeout(safetyTimer);
        if (firebaseUser && !firebaseUser.isAnonymous) {
          setUserAuthState({ user: firebaseUser, isUserLoading: false, userError: null });
        } else {
          // If no online non-anonymous firebaseUser, check if an active offline session is present
          const hasOffline = checkOfflineFallback();
          if (!hasOffline) {
            setUserAuthState({ user: firebaseUser || null, isUserLoading: false, userError: null });
          }
        }
      },
      (error) => {
        clearTimeout(safetyTimer);
        console.error("FirebaseProvider: onAuthStateChanged error:", error);
        const hasOffline = checkOfflineFallback();
        if (!hasOffline) {
          setUserAuthState({ user: null, isUserLoading: false, userError: error });
        }
      }
    );

    return () => {
      clearTimeout(safetyTimer);
      unsubscribe();
      window.removeEventListener('sgpc-auth-changed', handleAuthEvent);
    };
  }, [auth]);

  // Memoize the context value
  const contextValue = useMemo((): FirebaseContextState => {
    const servicesAvailable = !!(firebaseApp && firestore && auth);
    return {
      areServicesAvailable: servicesAvailable,
      firebaseApp: servicesAvailable ? firebaseApp : null,
      firestore: servicesAvailable ? firestore : null,
      auth: servicesAvailable ? auth : null,
      user: userAuthState.user,
      isUserLoading: userAuthState.isUserLoading,
      userError: userAuthState.userError,
    };
  }, [firebaseApp, firestore, auth, userAuthState]);

  return (
    <FirebaseContext.Provider value={contextValue}>
      <FirebaseErrorListener />
      {children}
    </FirebaseContext.Provider>
  );
};

/**
 * Hook to access core Firebase services and user authentication state.
 * Throws error if core services are not available or used outside provider.
 */
export const useFirebase = (): FirebaseServicesAndUser => {
  const context = useContext(FirebaseContext);

  if (context === undefined) {
    throw new Error('useFirebase must be used within a FirebaseProvider.');
  }

  if (!context.areServicesAvailable || !context.firebaseApp || !context.firestore || !context.auth) {
    throw new Error('Firebase core services not available. Check FirebaseProvider props.');
  }

  return {
    firebaseApp: context.firebaseApp,
    firestore: context.firestore,
    auth: context.auth,
    user: context.user,
    isUserLoading: context.isUserLoading,
    userError: context.userError,
  };
};

/** Hook to access Firebase Auth instance. */
export const useAuth = (): Auth => {
  const { auth } = useFirebase();
  return auth;
};

/** Hook to access Firestore instance. */
export const useFirestore = (): Firestore => {
  const { firestore } = useFirebase();
  return firestore;
};

/** Hook to access Firebase App instance. */
export const useFirebaseApp = (): FirebaseApp => {
  const { firebaseApp } = useFirebase();
  return firebaseApp;
};

type MemoFirebase <T> = T & {__memo?: boolean};

export function useMemoFirebase<T>(factory: () => T, deps: DependencyList): T | (MemoFirebase<T>) {
  const memoized = useMemo(factory, deps);
  
  if(typeof memoized !== 'object' || memoized === null) return memoized;
  (memoized as MemoFirebase<T>).__memo = true;
  
  return memoized;
}

/**
 * Hook specifically for accessing the authenticated user's state.
 * This provides the User object, loading status, and any auth errors.
 * @returns {UserHookResult} Object with user, isUserLoading, userError.
 */
export const useUser = (): UserHookResult => { // Renamed from useAuthUser
  const { user, isUserLoading, userError } = useFirebase(); // Leverages the main hook
  return { user, isUserLoading, userError, loading: isUserLoading };
};