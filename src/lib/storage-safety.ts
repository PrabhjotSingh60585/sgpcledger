/**
 * STORAGE SAFETY & CLIENT QUOTA RECOVERY
 *
 * Protects localStorage from QuotaExceededError (5MB browser limit)
 * and prevents Firestore v11 multi-tab coordinator assertion failures:
 * "FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: b815)"
 */

const PROTECTED_PREFIXES = [
  'rememberedEmail',
  'sgpc_device_token',
  'sgpc_device_signature',
  'sgpc_trusted_device_',
  'sgpc_offline_credentials',
  'sgpc_offline_user_session',
  'sgpc_active_offline_session',
  'sgpc_2fa_passed_',
  'firebase:authUser',
  'theme',
];

function isProtectedKey(key: string): boolean {
  for (const prefix of PROTECTED_PREFIXES) {
    if (key === prefix || key.startsWith(prefix) || key.includes(prefix)) {
      return true;
    }
  }
  return false;
}

/**
 * Prunes non-essential and bloated cache keys from localStorage.
 * Guaranteed to never delete credentials, offline session keys, or remembered tokens.
 */
export function pruneBloatedLocalStorageKeys(aggressive = false): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;

  let removedCount = 0;

  try {
    const keysToRemove: string[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      // 1. Always purge dead L2 collection query caches (can be 4MB+)
      if (key.startsWith('sgpc_l2_q_')) {
        keysToRemove.push(key);
        continue;
      }

      // 2. Always purge stale Firestore multi-tab client coordinator entries
      if (
        key.startsWith('firestore_clients_') ||
        key.includes('firestore_clients') ||
        (key.startsWith('firestore/') && key.includes('client'))
      ) {
        keysToRemove.push(key);
        continue;
      }

      // 3. In aggressive mode or on quota pressure: purge non-essential local caches
      if (aggressive) {
        if (
          key.startsWith('sgpc_biometric_data_') ||
          key.startsWith('tally_batches') ||
          key.startsWith('sgpc_cached_vouchers') ||
          key.startsWith('sgpc_temp_') ||
          key.startsWith('local_surveys_') ||
          key.startsWith('local_responses_')
        ) {
          if (!isProtectedKey(key)) {
            keysToRemove.push(key);
          }
        }
      }
    }

    for (const key of keysToRemove) {
      try {
        localStorage.removeItem(key);
        removedCount++;
      } catch (_) {}
    }

    // Secondary check: Test if quota is actually restored (can we write 1KB?)
    const testKey = '__sgpc_quota_canary__';
    try {
      localStorage.setItem(testKey, '1'.repeat(1024));
      localStorage.removeItem(testKey);
    } catch (_) {
      // Still no quota: sweep all non-protected keys
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && !isProtectedKey(k)) {
          try {
            localStorage.removeItem(k);
            removedCount++;
          } catch (_) {}
        }
      }
    }
  } catch (e) {
    console.warn('[StorageSafety] Error during cache prune:', e);
  }

  return removedCount;
}

/**
 * Detects whether an error is caused by browser storage quota exhaustion
 * or Firestore multi-tab manager assertion failure.
 */
export function isQuotaOrAssertionError(error: any): boolean {
  if (!error) return false;

  const name = String(error?.name || '');
  const msg = String(error?.message || '');
  const code = error?.code;

  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    code === -2147024882
  ) {
    return true;
  }

  if (
    msg.includes('QuotaExceededError') ||
    msg.includes('exceeded the quota') ||
    msg.includes('quota') ||
    msg.includes('b815') ||
    msg.includes('ca9') ||
    msg.includes('INTERNAL ASSERTION FAILED')
  ) {
    return true;
  }

  return false;
}

/**
 * Safely sets a value in localStorage with automatic quota recovery.
 */
export function safeLocalStorageSet(key: string, value: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;

  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err: unknown) {
    if (isQuotaOrAssertionError(err)) {
      pruneBloatedLocalStorageKeys(true);
      try {
        localStorage.setItem(key, value);
        return true;
      } catch (_) {
        return false;
      }
    }
    return false;
  }
}

/**
 * Installs an emergency auto-recovery hook on window.localStorage.setItem.
 * If quota is exceeded, non-critical caches are automatically purged.
 * If writing an internal firestore tab heartbeat still fails, the error is safely absorbed
 * to prevent the fatal "FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED (ID: b815)" crash.
 */
export function installLocalStorageSafetyGuard(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if ((window as any).__sgpc_storage_guard_installed) return;
  (window as any).__sgpc_storage_guard_installed = true;

  // Intercept uncaught Firestore assertion rejections/errors to prevent Next.js full-screen crashes
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && !(window as any).__sgpc_assertion_guard_installed) {
    (window as any).__sgpc_assertion_guard_installed = true;
    window.addEventListener('unhandledrejection', (event) => {
      if (isQuotaOrAssertionError(event.reason)) {
        console.warn('[StorageSafety] Intercepted Firestore assertion crash in unhandledrejection:', event.reason?.message || event.reason);
        event.preventDefault();
      }
    });
    window.addEventListener('error', (event) => {
      if (isQuotaOrAssertionError(event.error)) {
        console.warn('[StorageSafety] Intercepted Firestore assertion crash in window.onerror:', event.error?.message || event.error);
        event.preventDefault();
      }
    });
  }

  // Immediate proactive cleanup of dead caches on startup
  try {
    pruneBloatedLocalStorageKeys(false);
  } catch (_) {}

  try {
    const originalSetItem = window.localStorage.setItem;
    window.localStorage.setItem = function (key: string, value: string) {
      try {
        originalSetItem.call(window.localStorage, key, value);
      } catch (err: unknown) {
        if (isQuotaOrAssertionError(err)) {
          console.warn(`[StorageSafety] QuotaExceededError writing "${key.slice(0, 45)}...". Purging caches...`);
          pruneBloatedLocalStorageKeys(true);
          try {
            originalSetItem.call(window.localStorage, key, value);
            return;
          } catch (retryErr) {
            // If the key is a Firestore multi-tab client coordinator heartbeat,
            // absorbing the failure prevents the fatal assertion crash ID: b815
            if (key.startsWith('firestore_clients_') || key.includes('firestore')) {
              console.warn('[StorageSafety] Suppressed quota failure on Firestore tab coordinator heartbeat.');
              return;
            }
            throw retryErr;
          }
        }
        throw err;
      }
    };
  } catch (hookErr) {
    console.warn('[StorageSafety] Could not install localStorage hook:', hookErr);
  }
}

/**
 * Ensures quota is available before initiating login or database requests.
 */
export function ensureLocalStorageQuota(): void {
  installLocalStorageSafetyGuard();
  pruneBloatedLocalStorageKeys(false);
}
