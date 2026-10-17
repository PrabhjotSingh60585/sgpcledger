'use client';

import {
  getOrCreateDeviceId,
  getClientDeviceInfo,
  isCurrentDeviceTrusted,
  authorizeCurrentDevice,
  revokeDeviceTrust,
  createTrustedDeviceSession,
} from '@/lib/device-verification';

export interface DeviceAuthOptions {
  portalKey: string;
  email: string;
  password?: string;
  rememberMe?: boolean;
  trustDevice?: boolean;
}

/**
 * Loads remembered credentials for a specific portal
 */
export function loadRememberedCredentials(portalKey: string): {
  email: string;
  password?: string;
  rememberMe: boolean;
  trustDevice: boolean;
} {
  if (typeof window === 'undefined') {
    return { email: '', rememberMe: false, trustDevice: false };
  }

  try {
    const raw = localStorage.getItem(`sgpc_remembered_${portalKey}`);
    const globalEmail = localStorage.getItem('rememberedEmail') || '';
    const deviceTrusted = isCurrentDeviceTrusted();

    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        email: parsed.email || globalEmail,
        password: parsed.password || '',
        rememberMe: true,
        trustDevice: parsed.trustDevice !== undefined ? parsed.trustDevice : deviceTrusted,
      };
    }

    if (globalEmail) {
      return {
        email: globalEmail,
        password: '',
        rememberMe: true,
        trustDevice: deviceTrusted,
      };
    }
  } catch (_) {}

  return { email: '', rememberMe: false, trustDevice: false };
}

/**
 * Persists or clears remembered credentials and device trust
 */
export function handleRememberMeAndDeviceTrust({
  portalKey,
  email,
  password,
  rememberMe = true,
  trustDevice = true,
}: DeviceAuthOptions): void {
  if (typeof window === 'undefined') return;

  const cleanEmail = email.trim().toLowerCase();

  try {
    if (rememberMe) {
      // Save for this specific portal
      const payload: Record<string, any> = {
        email: cleanEmail,
        trustDevice: Boolean(trustDevice),
        timestamp: Date.now(),
      };
      if (password && trustDevice) {
        payload.password = password;
      }
      localStorage.setItem(`sgpc_remembered_${portalKey}`, JSON.stringify(payload));
      localStorage.setItem('rememberedEmail', cleanEmail);
    } else {
      localStorage.removeItem(`sgpc_remembered_${portalKey}`);
    }

    // Handle Trusted Device Flag
    if (trustDevice) {
      authorizeCurrentDevice(90, cleanEmail);
      createTrustedDeviceSession(cleanEmail, 90);
    }
  } catch (_) {}
}
