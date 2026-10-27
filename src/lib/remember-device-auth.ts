'use client';

export interface DeviceAuthOptions {
  portalKey: string;
  email: string;
  password?: string;
  rememberMe?: boolean;
  trustDevice?: boolean;
}

/**
 * Remember only the username/email. Passwords belong in the browser's
 * password manager, not application-managed localStorage.
 *
 * Device trust is deliberately not granted here: a trusted device must never
 * suppress a configured or policy-required second factor.
 */
export function loadRememberedCredentials(_portalKey: string): {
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

    return {
      email: localStorage.getItem('rememberedEmail') || '',
      password: '',
      rememberMe: Boolean(localStorage.getItem('rememberedEmail')),
      trustDevice: false,
    };
  } catch {
    return { email: '', rememberMe: false, trustDevice: false };
  }
}

/**
 * Store only the email for convenience. Never persist a password or grant
 * device trust from a login-form checkbox.
 */
export function handleRememberMeAndDeviceTrust({
  email,
  rememberMe = true,
}: DeviceAuthOptions): void {
  if (typeof window === 'undefined') return;

  try {
    if (rememberMe && email.trim()) {
      localStorage.setItem('rememberedEmail', email.trim().toLowerCase());
    } else {
      localStorage.removeItem('rememberedEmail');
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
