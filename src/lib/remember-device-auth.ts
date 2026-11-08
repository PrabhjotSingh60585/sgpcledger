'use client';

export interface DeviceAuthOptions {
  portalKey: string;
  email: string;
  password?: string;
  rememberMe?: boolean;
  trustDevice?: boolean;
}

export function getPortalRememberedEmailKey(portalKey?: string): string {
  const cleanKey = (portalKey || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return `rememberedEmail_${cleanKey}`;
}

/**
 * Remember only the username/email per portal. Passwords belong in the browser's
 * password manager, not application-managed localStorage.
 *
 * Device trust is deliberately not granted here: a trusted device must never
 * suppress a configured or policy-required second factor.
 */
export function loadRememberedCredentials(portalKey: string = 'default'): {
  email: string;
  password?: string;
  rememberMe: boolean;
  trustDevice: boolean;
} {
  if (typeof window === 'undefined') {
    return { email: '', rememberMe: false, trustDevice: false };
  }

  try {
    // Remove legacy app-managed password/device-trust records from every portal.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith('sgpc_remembered_')) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || '{}');
          if (parsed && typeof parsed === 'object' && 'password' in parsed) {
            delete parsed.password;
            localStorage.setItem(key, JSON.stringify(parsed));
          }
          if (parsed && typeof parsed === 'object' && 'trustDevice' in parsed) {
            delete parsed.trustDevice;
            localStorage.setItem(key, JSON.stringify(parsed));
          }
        } catch {
          localStorage.removeItem(key);
        }
      }
    }

    const portalEmailKey = getPortalRememberedEmailKey(portalKey);
    const portalSaved = localStorage.getItem(portalEmailKey);
    const legacySaved = localStorage.getItem('rememberedEmail');
    const effectiveEmail = portalSaved || legacySaved || '';

    return {
      email: effectiveEmail,
      password: '',
      rememberMe: Boolean(effectiveEmail),
      trustDevice: false,
    };
  } catch {
    return { email: '', rememberMe: false, trustDevice: false };
  }
}

/**
 * Store only the email for convenience, segregated by portal key. Never persist a password
 * or grant device trust from a login-form checkbox.
 */
export function handleRememberMeAndDeviceTrust({
  portalKey = 'default',
  email,
  rememberMe = true,
}: DeviceAuthOptions): void {
  if (typeof window === 'undefined') return;

  try {
    const portalEmailKey = getPortalRememberedEmailKey(portalKey);
    if (rememberMe && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      localStorage.setItem(portalEmailKey, cleanEmail);
      // Keep global fallback as well
      localStorage.setItem('rememberedEmail', cleanEmail);
    } else {
      localStorage.removeItem(portalEmailKey);
    }

    // Remove legacy portal-specific password and trusted-device records.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith('sgpc_remembered_')) localStorage.removeItem(key);
    }
  } catch {
    // Password-manager support remains browser-native; local storage is optional.
  }
}
