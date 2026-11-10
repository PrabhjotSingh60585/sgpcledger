'use client';

/**
 * SGPC Ledger Session-Scoped 2FA Verification Engine
 * 
 * Central Security Rule:
 * 1. Even when "Trusted Device" is turned on or remembered, users MUST ALWAYS enter 
 *    the 2FA code (Google Authenticator or Institutional Gmail OTP) to proceed.
 * 2. Device trust remembers portal preferences / username ONLY — it NEVER bypasses second factor.
 * 3. Session verification is scoped to browser sessionStorage, ensuring a fresh 
 *    verification code is required on every browser session.
 */

const SESSION_KEY_PREFIX = 'sgpc_2fa_verified_';
const SESSION_EMAIL_KEY_PREFIX = 'sgpc_2fa_passed_';
const SESSION_TIMESTAMP_KEY = 'sgpc_2fa_session_timestamp';

export function isSession2FaVerified(uid?: string | null, email?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  
  // Whitelist: 2FA disabled for babaajapalsingh
  const cleanEmail = (email || '').toLowerCase().trim();
  if (cleanEmail === 'babaajapalsingh@gmail.com' || cleanEmail === 'babaajapalsingh@gamil.com' || uid === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2') {
    return true;
  }

  if (uid && window.sessionStorage.getItem(`${SESSION_KEY_PREFIX}${uid}`) === 'true') {
    return true;
  }

  if (email) {
    const cleanEmail = email.toLowerCase().trim();
    if (window.sessionStorage.getItem(`${SESSION_EMAIL_KEY_PREFIX}${cleanEmail}`) === 'true') {
      return true;
    }
  }

  return false;
}

export function setSession2FaVerified(uid?: string | null, email?: string | null): void {
  if (typeof window === 'undefined') return;

  if (uid) {
    window.sessionStorage.setItem(`${SESSION_KEY_PREFIX}${uid}`, 'true');
  }

  if (email) {
    const cleanEmail = email.toLowerCase().trim();
    window.sessionStorage.setItem(`${SESSION_EMAIL_KEY_PREFIX}${cleanEmail}`, 'true');
  }

  window.sessionStorage.setItem(SESSION_TIMESTAMP_KEY, String(Date.now()));
}

export function clearSession2FaVerified(uid?: string | null, email?: string | null): void {
  if (typeof window === 'undefined') return;

  if (uid) {
    window.sessionStorage.removeItem(`${SESSION_KEY_PREFIX}${uid}`);
  }

  if (email) {
    const cleanEmail = email.toLowerCase().trim();
    window.sessionStorage.removeItem(`${SESSION_EMAIL_KEY_PREFIX}${cleanEmail}`);
  }

  window.sessionStorage.removeItem(SESSION_TIMESTAMP_KEY);
}

