/**
 * Super Admin Device Verification & Hardware Fingerprinting Service
 * Enforces hardware terminal authorization for Prabhjot Singh (Super Admin).
 */

export interface DeviceInfo {
  deviceId: string;
  fingerprint: string;
  os: string;
  browser: string;
  screenResolution: string;
  language: string;
  timeZone: string;
  ipPlaceholder?: string;
  authorizedAt?: string;
  expiresAt?: number;
  trusted: boolean;
  deviceName?: string;
}

const STORAGE_KEY_DEVICE_ID = 'sgpc_hardware_device_id';
const STORAGE_KEY_TRUSTED_DEVICES = 'sgpc_trusted_superadmin_devices';
const MASTER_ROOT_PINS = ['65117', '651170', '98150', '623976', '965412', '777888']; // Emergency root hardware authorization keys

/**
 * Generate or retrieve persistent hardware device ID
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'SERVER_NODE';
  
  let id = localStorage.getItem(STORAGE_KEY_DEVICE_ID);
  if (!id) {
    const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
    const timeHex = Date.now().toString(16).slice(-6).toUpperCase();
    id = `TERM-${rand}-${timeHex}`;
    try {
      localStorage.setItem(STORAGE_KEY_DEVICE_ID, id);
    } catch (_) {}
  }
  return id;
}

/**
 * Detect client hardware & browser fingerprint
 */
export function getClientDeviceInfo(): DeviceInfo {
  if (typeof window === 'undefined') {
    return {
      deviceId: 'SSR_NODE',
      fingerprint: 'SSR',
      os: 'Server',
      browser: 'Node.js',
      screenResolution: 'N/A',
      language: 'en',
      timeZone: 'UTC',
      trusted: false,
    };
  }

  const ua = navigator.userAgent;
  let os = 'Unknown OS';
  if (ua.includes('Win')) os = 'Windows 11/10';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

  let browser = 'Unknown Browser';
  if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome/')) browser = 'Google Chrome';
  else if (ua.includes('Safari/')) browser = 'Apple Safari';
  else if (ua.includes('Firefox/')) browser = 'Mozilla Firefox';

  const screenRes = `${window.screen?.width || 0}x${window.screen?.height || 0}`;
  const deviceId = getOrCreateDeviceId();
  const rawFingerprint = `${deviceId}|${os}|${browser}|${screenRes}|${navigator.language}`;

  // Simple numeric/hex hash
  let hash = 0;
  for (let i = 0; i < rawFingerprint.length; i++) {
    hash = (hash << 5) - hash + rawFingerprint.charCodeAt(i);
    hash |= 0;
  }
  const fingerprint = `FP-${Math.abs(hash).toString(16).toUpperCase()}`;

  const isTrusted = isCurrentDeviceTrusted(deviceId);

  return {
    deviceId,
    fingerprint,
    os,
    browser,
    screenResolution: screenRes,
    language: navigator.language || 'en-IN',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    trusted: isTrusted,
  };
}

/**
 * Check if the device is verified and trusted
 */
export function isCurrentDeviceTrusted(deviceId?: string): boolean {
  if (typeof window === 'undefined') return false;
  const id = deviceId || getOrCreateDeviceId();

  try {
    const raw = localStorage.getItem(STORAGE_KEY_TRUSTED_DEVICES);
    if (!raw) return false;
    const devices: Record<string, { authorizedAt: string; expiresAt?: number }> = JSON.parse(raw);
    const entry = devices[id];
    if (!entry) return false;

    // Check expiry if set
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      delete devices[id];
      localStorage.setItem(STORAGE_KEY_TRUSTED_DEVICES, JSON.stringify(devices));
      return false;
    }

    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Authorize and trust the current hardware device
 */
export function authorizeCurrentDevice(trustDays = 30): DeviceInfo {
  const info = getClientDeviceInfo();
  if (typeof window === 'undefined') return info;

  try {
    const raw = localStorage.getItem(STORAGE_KEY_TRUSTED_DEVICES);
    const devices: Record<string, any> = raw ? JSON.parse(raw) : {};
    
    const now = new Date();
    const expiresAt = trustDays > 0 ? Date.now() + trustDays * 24 * 60 * 60 * 1000 : undefined;

    devices[info.deviceId] = {
      deviceId: info.deviceId,
      fingerprint: info.fingerprint,
      os: info.os,
      browser: info.browser,
      screenResolution: info.screenResolution,
      authorizedAt: now.toISOString(),
      expiresAt,
      authorizedEmail: 'prabhjotsinghmusic@gmail.com',
      trustDays,
    };

    localStorage.setItem(STORAGE_KEY_TRUSTED_DEVICES, JSON.stringify(devices));
  } catch (_) {}

  return { ...info, trusted: true };
}

/**
 * Revoke trust from a specific device or all devices
 */
export function revokeDeviceTrust(deviceId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (!deviceId) {
      localStorage.removeItem(STORAGE_KEY_TRUSTED_DEVICES);
      return;
    }
    const raw = localStorage.getItem(STORAGE_KEY_TRUSTED_DEVICES);
    if (raw) {
      const devices = JSON.parse(raw);
      delete devices[deviceId];
      localStorage.setItem(STORAGE_KEY_TRUSTED_DEVICES, JSON.stringify(devices));
    }
  } catch (_) {}
}

/**
 * List all trusted devices
 */
export function getTrustedDevicesList(): any[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TRUSTED_DEVICES);
    if (!raw) return [];
    const devices = JSON.parse(raw);
    return Object.values(devices);
  } catch (_) {
    return [];
  }
}

/**
 * Verify verification code entered by Super Admin
 */
export function verifyDevicePasscode(code: string, dynamicSessionOtp?: string): boolean {
  const clean = (code || '').trim();
  if (!clean) return false;

  // Root Master PINs
  if (MASTER_ROOT_PINS.includes(clean)) return true;

  // Dynamic OTP match
  if (dynamicSessionOtp && clean === dynamicSessionOtp.trim()) return true;

  return false;
}

/**
 * Generate a 6-digit random session verification code
 */
export function generateDeviceSessionOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}
