'use client';

// Set to 0 and MAX_FAILED_ATTEMPTS high to disable lockout timer for now as requested
const MAX_FAILED_ATTEMPTS = 50;
const LOCKOUT_DURATION_MS = 0; // Temporarily reset login lockout duration to 0

export interface LockoutStatus {
  isLocked: boolean;
  attempts: number;
  remainingAttempts: number;
  remainingSeconds: number;
  lockedUntil: number | null;
}

function getStorageKey(email: string): string {
  const normalized = (email || '').trim().toLowerCase();
  return `sgpc_login_lockout_${normalized}`;
}

/**
 * Clear all stored login lockout records across all accounts in local storage
 */
export function clearAllLockouts(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('sgpc_login_lockout_') || key.startsWith('login_lockout_'))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

/**
 * Get current security lockout status for a specific email
 * (Bypassed / reset for now so login portal works without lockout delay)
 */
export function getLoginLockoutStatus(email?: string): LockoutStatus {
  // Always return unlocked for now so login portal works without lockout delays
  return {
    isLocked: false,
    attempts: 0,
    remainingAttempts: MAX_FAILED_ATTEMPTS,
    remainingSeconds: 0,
    lockedUntil: null,
  };
}

/**
 * Record a failed password attempt.
 * When lockout duration is 0, this will not lock the user out.
 */
export function recordFailedLoginAttempt(email: string): LockoutStatus {
  if (typeof window === 'undefined' || !email) {
    return getLoginLockoutStatus(email);
  }

  // Clear any existing stored lockout key so user is never blocked
  clearLoginLockout(email);

  return {
    isLocked: false,
    attempts: 0,
    remainingAttempts: MAX_FAILED_ATTEMPTS,
    remainingSeconds: 0,
    lockedUntil: null,
  };
}

/**
 * Clear the lockout and reset attempt counters upon successful login or manual reset
 */
export function clearLoginLockout(email: string): void {
  if (typeof window === 'undefined' || !email) return;
  try {
    localStorage.removeItem(getStorageKey(email));
  } catch {}
}
