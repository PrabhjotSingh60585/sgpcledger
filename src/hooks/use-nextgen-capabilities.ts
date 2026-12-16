'use client';

import * as React from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { resolveCapabilityFlags } from '@/lib/nextgen/capability-registry';

export const CAPABILITY_SETTINGS_COLLECTION = 'capability_settings';
export const CAPABILITY_SETTINGS_DOC_ID = 'nextgen';
const CACHED_FLAGS_KEY = 'sgpc_nextgen_flags_cache_v1';

export interface NextgenCapabilitiesState {
  flags: Record<string, boolean>;
  rawFlags: Record<string, unknown> | null;
  policyVerified: boolean;
  loading: boolean;
  error: string | null;
}

function readCachedRawFlags(): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHED_FLAGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { flags?: unknown };
    return parsed?.flags && typeof parsed.flags === 'object' ? (parsed.flags as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Read the institution-wide NextGen capability flags.
 *
 * The document is `capability_settings/nextgen` with a `flags` map. In Stable
 * 1.0, missing documents/keys resolve to `true` by default while explicit
 * `false` entries disable capabilities as an administrator kill switch.
 * When Firestore is unavailable, `policyVerified` stays `false` so callers
 * can fail closed on privileged writes while keeping verified cached reads.
 */
export function useNextgenCapabilities(): NextgenCapabilitiesState {
  const db = useFirestore();
  const [state, setState] = React.useState<NextgenCapabilitiesState>(() => {
    const cached = readCachedRawFlags();
    return {
      flags: resolveCapabilityFlags(cached),
      rawFlags: cached,
      policyVerified: false,
      loading: true,
      error: null,
    };
  });

  React.useEffect(() => {
    if (!db) {
      const cached = readCachedRawFlags();
      setState({
        flags: resolveCapabilityFlags(cached),
        rawFlags: cached,
        policyVerified: false,
        loading: false,
        error: 'Firestore is unavailable.',
      });
      return;
    }
    const unsubscribe = onSnapshot(
      doc(db, CAPABILITY_SETTINGS_COLLECTION, CAPABILITY_SETTINGS_DOC_ID),
      (snapshot) => {
        const stored = snapshot.exists() ? (snapshot.data()?.flags as Record<string, unknown> | null) : null;
        if (typeof window !== 'undefined' && stored && typeof stored === 'object') {
          try {
            window.localStorage.setItem(CACHED_FLAGS_KEY, JSON.stringify({ flags: stored, savedAt: Date.now() }));
          } catch {
            /* Storage unavailable. */
          }
        }
        setState({
          flags: resolveCapabilityFlags(stored),
          rawFlags: stored,
          policyVerified: true,
          loading: false,
          error: null,
        });
      },
      (error) => {
        const cached = readCachedRawFlags();
        setState({
          flags: resolveCapabilityFlags(cached),
          rawFlags: cached,
          policyVerified: false,
          loading: false,
          error: error.message || 'Capability settings could not be loaded.',
        });
      }
    );
    return () => unsubscribe();
  }, [db]);

  return state;
}
