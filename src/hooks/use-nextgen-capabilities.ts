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
 * The document is `capability_settings/nextgen` with a `flags` map. In Stable
 * 1.0, missing documents/keys resolve to `true` by default while explicit
 * `false` entries disable capabilities as an administrator kill switch.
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
