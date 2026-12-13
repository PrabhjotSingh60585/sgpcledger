'use client';

import * as React from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { resolveCapabilityFlags } from '@/lib/nextgen/capability-registry';

export const CAPABILITY_SETTINGS_COLLECTION = 'capability_settings';
export const CAPABILITY_SETTINGS_DOC_ID = 'nextgen';

export interface NextgenCapabilitiesState {
  flags: Record<string, boolean>;
  loading: boolean;
  error: string | null;
}

/**
 * Read the institution-wide NextGen capability flags.
 *
 * The document is `capability_settings/nextgen` with a `flags` map. A missing
 * document, a missing key or a non-boolean value all resolve to false, so every
 * capability stays off until an administrator saves it as true.
 */
export function useNextgenCapabilities(): NextgenCapabilitiesState {
  const db = useFirestore();
  const [state, setState] = React.useState<NextgenCapabilitiesState>(() => ({
    flags: resolveCapabilityFlags(null),
    loading: true,
    error: null,
  }));

  React.useEffect(() => {
    if (!db) {
      setState({ flags: resolveCapabilityFlags(null), loading: false, error: 'Firestore is unavailable.' });
      return;
    }
    const unsubscribe = onSnapshot(
      doc(db, CAPABILITY_SETTINGS_COLLECTION, CAPABILITY_SETTINGS_DOC_ID),
      (snapshot) => {
        const stored = snapshot.exists() ? snapshot.data()?.flags : null;
        setState({
          flags: resolveCapabilityFlags(stored as Record<string, unknown> | null),
          loading: false,
          error: null,
        });
      },
      (error) => {
        setState({
          flags: resolveCapabilityFlags(null),
          loading: false,
          error: error.message || 'Capability settings could not be loaded.',
        });
      }
    );
    return () => unsubscribe();
  }, [db]);

  return state;
}
