'use client';

const MAX_FAILED_ATTEMPTS = 10;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes in milliseconds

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
 * Get current security lockout status for a specific email
 */
export function getLoginLockoutStatus(email: string): LockoutStatus {
  if (typeof window === 'undefined' || !email) {
    return {
      isLocked: false,
      attempts: 0,
      remainingAttempts: MAX_FAILED_ATTEMPTS,
      remainingSeconds: 0,
      lockedUntil: null,
    };
  }

  try {
    const raw = localStorage.getItem(getStorageKey(email));
    if (!raw) {
      return {
        isLocked: false,
        attempts: 0,
        remainingAttempts: MAX_FAILED_ATTEMPTS,
        remainingSeconds: 0,
        lockedUntil: null,
      };
    }

    const data = JSON.parse(raw);
    const now = Date.now();

    // Check if currently locked
    if (data.lockedUntil && data.lockedUntil > now) {
      const remainingSeconds = Math.ceil((data.lockedUntil - now) / 1000);
      return {
        isLocked: true,
        attempts: data.attempts || MAX_FAILED_ATTEMPTS,
        remainingAttempts: 0,
        remainingSeconds,
        lockedUntil: data.lockedUntil,
      };
    }

    // If lockout duration has elapsed, auto-reset
    if (data.lockedUntil && data.lockedUntil <= now) {
      localStorage.removeItem(getStorageKey(email));
      return {
        isLocked: false,
        attempts: 0,
        remainingAttempts: MAX_FAILED_ATTEMPTS,
        remainingSeconds: 0,
        lockedUntil: null,
      };
    }

    const attempts = data.attempts || 0;
    return {
      isLocked: false,
      attempts,
      remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - attempts),
      remainingSeconds: 0,
      lockedUntil: null,
    };
  } catch {
    return {
      isLocked: false,
      attempts: 0,
      remainingAttempts: MAX_FAILED_ATTEMPTS,
      remainingSeconds: 0,
      lockedUntil: null,
    };
  }
}

/**
 * Record a failed password attempt.
 * If attempts reach 10, activates a 15-minute lockout.
 */
export function recordFailedLoginAttempt(email: string): LockoutStatus {
  if (typeof window === 'undefined' || !email) {
    return getLoginLockoutStatus(email);
  }

  try {
    const status = getLoginLockoutStatus(email);
    const now = Date.now();

    if (status.isLocked) {
      return status;
    }

    const nextAttempts = status.attempts + 1;
    let lockedUntil: number | null = null;
    let isLocked = false;
    let remainingSeconds = 0;

    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      isLocked = true;
      lockedUntil = now + LOCKOUT_DURATION_MS;
      remainingSeconds = Math.ceil(LOCKOUT_DURATION_MS / 1000);
    }

    const payload = {
      attempts: nextAttempts,
      lockedUntil,
      lastAttemptAt: now,
    };

    localStorage.setItem(getStorageKey(email), JSON.stringify(payload));

    return {
      isLocked,
      attempts: nextAttempts,
      remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - nextAttempts),
      remainingSeconds,
      lockedUntil,
    };
  } catch {
    return getLoginLockoutStatus(email);
  }
}

/**
 * Clear the lockout and reset attempt counters upon successful login or OTP reset
 */
export function clearLoginLockout(email: string): void {
  if (typeof window === 'undefined' || !email) return;
  try {
    localStorage.removeItem(getStorageKey(email));
  } catch {}
}
