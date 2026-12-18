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
const STORAGE_KEY_TRUSTED_DEVICES_RESET = 'sgpc_trusted_devices_reset_v1';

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
    // One-time security reset: revoke every device trusted before this release.
    // Each browser applies the reset on its first post-deployment visit.
    if (localStorage.getItem(STORAGE_KEY_TRUSTED_DEVICES_RESET) !== '1') {
      localStorage.removeItem(STORAGE_KEY_TRUSTED_DEVICES);
      localStorage.setItem(STORAGE_KEY_TRUSTED_DEVICES_RESET, '1');
      return false;
    }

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
export function authorizeCurrentDevice(trustDays = 30, email = 'prabhjotsinghmusic@gmail.com'): DeviceInfo {
  const info = getClientDeviceInfo();
  if (typeof window === 'undefined') return info;

  try {
    const raw = localStorage.getItem(STORAGE_KEY_TRUSTED_DEVICES);
    const devices: Record<string, unknown> = raw ? JSON.parse(raw) : {};
    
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
      authorizedEmail: email,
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
 * Allowed Device Record (Managed by Super Admin)
 */
export interface AllowedDevice {
  id: string;
  deviceId: string;
  macAddress?: string;
  terminalName: string;
  assignedUser?: string;
  branchName?: string;
  addedAt: string;
  status: 'active' | 'blocked';
  notes?: string;
}

export const STORAGE_KEY_ALLOWED_DEVICES = 'sgpc_allowed_hardware_terminals';
export const STORAGE_KEY_DEVICE_POLICY = 'sgpc_device_restriction_policy';

export interface DeviceRestrictionPolicy {
  enforceDeviceRestriction: boolean;
  blockUnauthorizedTerminals: boolean;
  allowSuperAdminBypass: boolean;
}

/**
 * Fetch list of allowed hardware devices / MAC addresses
 */
export function getAllowedDevices(): AllowedDevice[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ALLOWED_DEVICES);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (_) {
    return [];
  }
}

/**
 * Save / Update allowed hardware device / MAC address
 */
export function saveAllowedDevice(device: Omit<AllowedDevice, 'id' | 'addedAt'> & { id?: string }): AllowedDevice[] {
  if (typeof window === 'undefined') return [];
  try {
    const list = getAllowedDevices();
    const existingIndex = list.findIndex(
      (d) => (device.id && d.id === device.id) || d.deviceId.trim().toUpperCase() === device.deviceId.trim().toUpperCase()
    );

    const record: AllowedDevice = {
      id: device.id || `dev_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      deviceId: device.deviceId.trim().toUpperCase(),
      macAddress: device.macAddress ? device.macAddress.trim().toUpperCase() : undefined,
      terminalName: device.terminalName.trim(),
      assignedUser: device.assignedUser?.trim() || undefined,
      branchName: device.branchName?.trim() || undefined,
      addedAt: new Date().toISOString(),
      status: device.status || 'active',
      notes: device.notes?.trim() || undefined,
    };

    if (existingIndex >= 0) {
      list[existingIndex] = { ...list[existingIndex], ...record };
    } else {
      list.push(record);
    }

    localStorage.setItem(STORAGE_KEY_ALLOWED_DEVICES, JSON.stringify(list));
    return list;
  } catch (_) {
    return [];
  }
}

/**
 * Remove allowed device from whitelist
 */
export function removeAllowedDevice(idOrDeviceId: string): AllowedDevice[] {
  if (typeof window === 'undefined') return [];
  try {
    const list = getAllowedDevices().filter(
      (d) => d.id !== idOrDeviceId && d.deviceId.toUpperCase() !== idOrDeviceId.toUpperCase()
    );
    localStorage.setItem(STORAGE_KEY_ALLOWED_DEVICES, JSON.stringify(list));
    return list;
  } catch (_) {
    return [];
  }
}

/**
 * Get device restriction policy
 */
export function getDeviceRestrictionPolicy(): DeviceRestrictionPolicy {
  if (typeof window === 'undefined') {
    return { enforceDeviceRestriction: false, blockUnauthorizedTerminals: false, allowSuperAdminBypass: true };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DEVICE_POLICY);
    if (!raw) {
      return { enforceDeviceRestriction: false, blockUnauthorizedTerminals: false, allowSuperAdminBypass: true };
    }
    return JSON.parse(raw);
  } catch (_) {
    return { enforceDeviceRestriction: false, blockUnauthorizedTerminals: false, allowSuperAdminBypass: true };
  }
}

/**
 * Save device restriction policy
 */
export function saveDeviceRestrictionPolicy(policy: Partial<DeviceRestrictionPolicy>): DeviceRestrictionPolicy {
  if (typeof window === 'undefined') return { enforceDeviceRestriction: false, blockUnauthorizedTerminals: false, allowSuperAdminBypass: true };
  try {
    const current = getDeviceRestrictionPolicy();
    const updated = { ...current, ...policy };
    localStorage.setItem(STORAGE_KEY_DEVICE_POLICY, JSON.stringify(updated));
    return updated;
  } catch (_) {
    return { enforceDeviceRestriction: false, blockUnauthorizedTerminals: false, allowSuperAdminBypass: true };
  }
}

/**
 * Validate whether a device ID / MAC address is allowed to log in
 */
export function isDeviceAllowedToLogin(deviceId?: string, macAddress?: string): { allowed: boolean; reason?: string } {
  const policy = getDeviceRestrictionPolicy();
  if (!policy.enforceDeviceRestriction) {
    return { allowed: true };
  }

  const idToCheck = (deviceId || getOrCreateDeviceId()).trim().toUpperCase();
  const macToCheck = (macAddress || '').trim().toUpperCase();

  const allowedList = getAllowedDevices();
  if (allowedList.length === 0) {
    // If enforcement is on but no devices have been registered yet, permit current device to avoid locking out the system
    return { allowed: true };
  }

  const matched = allowedList.find(
    (d) =>
      d.status === 'active' &&
      (d.deviceId.toUpperCase() === idToCheck || (macToCheck && d.macAddress && d.macAddress.toUpperCase() === macToCheck))
  );

  if (!matched) {
    return {
      allowed: false,
      reason: `Unauthorized Hardware Terminal (${idToCheck}). Only devices pre-approved by the Super Administrator are permitted to access this portal.`,
    };
  }

  return { allowed: true };
}

/**
 * List all trusted devices
 */
export function getTrustedDevicesList(): any[] {
  if (typeof window === 'undefined') return [];
  try {
    // Ensure legacy trusted-device entries are revoked before displaying the list.
    isCurrentDeviceTrusted();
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

/**
 * Device-Specific Revocable Session Interface (Item 2)
 */
export interface DeviceSessionRecord {
  token: string;
  email: string;
  deviceId: string;
  createdAt: number;
  expiresAt: number;
  lastActiveAt: number;
  deviceLabel: string;
  revoked: boolean;
  userAgent?: string;
}

const STORAGE_KEY_DEVICE_SESSIONS = 'sgpc_device_sessions_registry';
const STORAGE_KEY_ACTIVE_DEVICE_TOKEN = 'sgpc_active_device_token';

/**
 * Creates a new cryptographically randomized revocable session token for this device
 */
export function createTrustedDeviceSession(email: string, daysValid: number = 30): DeviceSessionRecord {
  const deviceId = getOrCreateDeviceId();
  const info = getClientDeviceInfo();
  const randPart = Array.from(crypto.getRandomValues(new Uint8Array(24)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const token = `DEV-SES-${Date.now()}-${randPart}`;
  const now = Date.now();
  const expiresAt = now + daysValid * 24 * 60 * 60 * 1000;

  const session: DeviceSessionRecord = {
    token,
    email: email.trim().toLowerCase(),
    deviceId,
    createdAt: now,
    expiresAt,
    lastActiveAt: now,
    deviceLabel: `${info.os} • ${info.browser}`,
    revoked: false,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  };

  if (typeof window !== 'undefined') {
    try {
      const existing = getAllDeviceSessions();
      const updated = [session, ...existing.filter((s) => s.deviceId !== deviceId || s.email !== session.email)];
      localStorage.setItem(STORAGE_KEY_DEVICE_SESSIONS, JSON.stringify(updated));
      localStorage.setItem(STORAGE_KEY_ACTIVE_DEVICE_TOKEN, token);
    } catch (_) {}
  }

  return session;
}

/**
 * Get all device sessions stored locally
 */
export function getAllDeviceSessions(): DeviceSessionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DEVICE_SESSIONS);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (_) {
    return [];
  }
}

/**
 * Validates whether the active device session token is valid and unrevoked
 */
export function validateCurrentDeviceSession(): { valid: boolean; session?: DeviceSessionRecord; reason?: string } {
  if (typeof window === 'undefined') return { valid: false, reason: 'SSR' };
  const token = localStorage.getItem(STORAGE_KEY_ACTIVE_DEVICE_TOKEN);
  if (!token) return { valid: false, reason: 'No active session token' };

  const currentDeviceId = getOrCreateDeviceId();
  const sessions = getAllDeviceSessions();
  const found = sessions.find((s) => s.token === token);

  if (!found) return { valid: false, reason: 'Session token not recognized' };
  if (found.revoked) return { valid: false, reason: 'Session has been revoked' };
  if (found.deviceId !== currentDeviceId) return { valid: false, reason: 'Hardware terminal mismatch' };
  if (Date.now() > found.expiresAt) return { valid: false, reason: 'Session token expired' };

  // Update last active
  found.lastActiveAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY_DEVICE_SESSIONS, JSON.stringify(sessions));
  } catch (_) {}

  return { valid: true, session: found };
}

/**
 * Revokes a device session by token or deviceId
 */
export function revokeDeviceSession(tokenOrDeviceId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const sessions = getAllDeviceSessions();
    let changed = false;
    const updated = sessions.map((s) => {
      if (s.token === tokenOrDeviceId || s.deviceId === tokenOrDeviceId) {
        changed = true;
        return { ...s, revoked: true };
      }
      return s;
    });

    localStorage.setItem(STORAGE_KEY_DEVICE_SESSIONS, JSON.stringify(updated));
    const activeToken = localStorage.getItem(STORAGE_KEY_ACTIVE_DEVICE_TOKEN);
    if (activeToken === tokenOrDeviceId || sessions.find((s) => s.deviceId === tokenOrDeviceId && s.token === activeToken)) {
      localStorage.removeItem(STORAGE_KEY_ACTIVE_DEVICE_TOKEN);
    }
    return changed;
  } catch (_) {
    return false;
  }
}

/**
 * Revoke all trusted sessions for the current device
 */
export function revokeCurrentDevice(): void {
  if (typeof window === 'undefined') return;
  const currentDeviceId = getOrCreateDeviceId();
  revokeDeviceSession(currentDeviceId);
  localStorage.removeItem(STORAGE_KEY_ACTIVE_DEVICE_TOKEN);
  localStorage.removeItem(STORAGE_KEY_DEVICE_ID);
}

