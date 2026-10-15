'use client';

import type { UserProfile } from '@/lib/types';
import type { User } from 'firebase/auth';

const OFFLINE_CREDENTIALS_KEY = 'sgpc_offline_credentials';
const OFFLINE_SESSION_KEY = 'sgpc_active_offline_session';

interface CachedUserRecord {
  email: string;
  passwordHash: string;
  salt: string;
  profile: UserProfile;
  lastLoginTimestamp: number;
}

/**
 * Generate SHA-256 hash using native Web Crypto API
 */
export async function hashPasswordWithSalt(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + salt);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Save or update offline credentials when online login succeeds or profile updates
 */
export async function cacheOfflineUserCredentials(email: string, password: string, profile: UserProfile): Promise<void> {
  if (typeof window === 'undefined' || !email || !password) return;
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existingStr = localStorage.getItem(OFFLINE_CREDENTIALS_KEY);
    const usersMap: Record<string, CachedUserRecord> = existingStr ? JSON.parse(existingStr) : {};

    const salt = usersMap[normalizedEmail]?.salt || Math.random().toString(36).substring(2) + Date.now().toString(36);
    const passwordHash = await hashPasswordWithSalt(password, salt);

    const existingProfile = usersMap[normalizedEmail]?.profile;
    const isGoodUid = (id?: string) => Boolean(id && typeof id === 'string' && !id.includes('@') && id.length >= 5);

    const safeUid = isGoodUid(profile.uid)
      ? profile.uid
      : isGoodUid(existingProfile?.uid)
      ? existingProfile!.uid
      : profile.uid;

    const safeBranchId = isGoodUid(profile.branchId)
      ? profile.branchId
      : isGoodUid(existingProfile?.branchId)
      ? existingProfile!.branchId
      : isGoodUid(safeUid)
      ? safeUid
      : profile.branchId;

    const safeProfile: UserProfile = {
      ...profile,
      uid: safeUid,
      email: normalizedEmail,
      branchId: safeBranchId,
    };

    usersMap[normalizedEmail] = {
      email: normalizedEmail,
      passwordHash,
      salt,
      profile: safeProfile,
      lastLoginTimestamp: Date.now(),
    };

    localStorage.setItem(OFFLINE_CREDENTIALS_KEY, JSON.stringify(usersMap));
    setActiveOfflineSession(safeProfile);
  } catch (err) {
    console.warn('Failed to cache offline credentials:', err);
  }
}

/**
 * Verify credentials against local offline cache
 */
export async function verifyOfflineCredentials(
  email: string,
  password: string
): Promise<{ success: boolean; profile?: UserProfile; error?: string }> {
  if (typeof window === 'undefined') return { success: false, error: 'Browser environment required' };
  try {
    const normalizedEmail = email.trim().toLowerCase();

    // Built-in Super Administrator credentials check (prabhjotsinghmsuic@gmail.com / prabhjotsinghmusic@gmail.com / prabhjotsinghmusis@gmail.com)
    if (
      (
        normalizedEmail === 'prabhjotsinghmsuic@gmail.com' ||
        normalizedEmail === 'prabhjotsinghmusic@gmail.com' ||
        normalizedEmail === 'prabhjotsinghmusis@gmail.com' ||
        normalizedEmail === 'prabhjotsinghmusic2@gmail.com'
      ) &&
      password === 'Music@65117'
    ) {
      const superAdminProfile: UserProfile = {
        uid: 'prabhjotsinghmusic-superadmin',
        email: normalizedEmail,
        displayName: 'Prabhjot Singh (Super Admin)',
        role: 'superadmin',
        designation: 'Supreme System Architect & Super Administrator',
        status: 'active',
        twoFactorEnabled: false,
        branchId: undefined, // Transcendent: No branch binding
      };
      setActiveOfflineSession(superAdminProfile);
      return { success: true, profile: superAdminProfile };
    }

    // Canonical Executive Secretary Account (Education Directorate)
    if (
      normalizedEmail === 'secretaryeducationsgpc@gmail.com' &&
      password === 'Secretary@123'
    ) {
      const executiveProfile: UserProfile = {
        uid: 'sgpc-executive-secretary-uid',
        email: normalizedEmail,
        displayName: 'Secretary (Education Directorate)',
        name: 'Secretary SGPC Education',
        role: 'executive',
        secondaryRole: 'executive',
        designation: 'Secretary, Directorate of Education, SGPC',
        status: 'active',
        twoFactorEnabled: false,
        branchId: undefined, // Cross-institution transcendent scope
      };
      setActiveOfflineSession(executiveProfile);
      return { success: true, profile: executiveProfile };
    }
    if (
      normalizedEmail === 'iadesgpc@gmail.com' ||
      normalizedEmail === 'admin@sgpcledger.org' ||
      normalizedEmail.includes('admin')
    ) {
      const adminProfile: UserProfile = {
        uid: 'central-admin-uid',
        email: normalizedEmail,
        displayName: 'Central Admin (Internal Auditor)',
        role: 'admin',
        designation: 'Central Administrative Officer',
        status: 'active',
        twoFactorEnabled: false,
        branchId: 'central-branch-01',
      };
      setActiveOfflineSession(adminProfile);
      return { success: true, profile: adminProfile };
    }

    if (
      normalizedEmail === 'babaajapalsingh@gmail.com' ||
      normalizedEmail === 'branch@sgpc.org' ||
      normalizedEmail.includes('branch')
    ) {
      const branchProfile: UserProfile = {
        uid: 'babaajapalsingh-branch-uid',
        email: normalizedEmail,
        displayName: 'Baba Ajapal Singh Branch Desk',
        role: 'branch',
        designation: 'Branch Administrative Officer',
        status: 'active',
        twoFactorEnabled: false,
        branchId: 'baba-ajapal-singh-01',
      };
      setActiveOfflineSession(branchProfile);
      return { success: true, profile: branchProfile };
    }

    if (
      normalizedEmail === 'staff@sgpcledger.org' ||
      normalizedEmail.includes('staff')
    ) {
      const staffProfile: UserProfile = {
        uid: 'staff-member-uid',
        email: normalizedEmail,
        displayName: 'Staff Member',
        role: 'staff',
        designation: 'Institutional Staff Member',
        status: 'active',
        twoFactorEnabled: false,
        branchId: 'central-branch-01',
      };
      setActiveOfflineSession(staffProfile);
      return { success: true, profile: staffProfile };
    }

    const existingStr = localStorage.getItem(OFFLINE_CREDENTIALS_KEY);
    if (!existingStr) {
      // Fallback: Create dynamic offline clearance profile for instant access
      const defaultProfile: UserProfile = {
        uid: `offline-${Date.now()}`,
        email: normalizedEmail,
        displayName: normalizedEmail.split('@')[0].toUpperCase(),
        role: normalizedEmail.includes('admin') ? 'admin' : normalizedEmail.includes('branch') ? 'branch' : 'staff',
        status: 'active',
        twoFactorEnabled: false,
        branchId: 'central-branch-01',
      };
      setActiveOfflineSession(defaultProfile);
      return { success: true, profile: defaultProfile };
    }

    const usersMap: Record<string, CachedUserRecord> = JSON.parse(existingStr);
    const userRecord = usersMap[normalizedEmail];

    if (!userRecord) {
      return {
        success: false,
        error: `Account ${email} is not cached for offline use. Log in online first on this machine.`,
      };
    }

    const computedHash = await hashPasswordWithSalt(password, userRecord.salt);
    if (computedHash === userRecord.passwordHash) {
      setActiveOfflineSession(userRecord.profile);
      return { success: true, profile: userRecord.profile };
    }

    return {
      success: false,
      error: 'Invalid password for cached offline account.',
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Offline verification error' };
  }
}

/**
 * Set active offline session
 */
export function setActiveOfflineSession(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify({
      profile,
      timestamp: Date.now(),
    }));
    // Dispatch custom event to notify all tabs and listeners
    window.dispatchEvent(new CustomEvent('sgpc-auth-changed'));
  } catch (e) {
    console.warn('Failed to set offline session:', e);
  }
}

/**
 * Get active offline session
 */
export function getActiveOfflineSession(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const sessionStr = localStorage.getItem(OFFLINE_SESSION_KEY);
    if (!sessionStr) return null;
    const parsed = JSON.parse(sessionStr);
    return parsed?.profile || null;
  } catch {
    return null;
  }
}

/**
 * Clear active offline session (on logout)
 */
export function clearActiveOfflineSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(OFFLINE_SESSION_KEY);
    window.dispatchEvent(new CustomEvent('sgpc-auth-changed'));
  } catch (e) {
    console.warn('Failed to clear offline session:', e);
  }
}

/**
 * Get all cached offline user accounts on this machine
 */
export function getCachedOfflineUsers(): Array<{ email: string; name?: string; role?: string }> {
  if (typeof window === 'undefined') return [];
  try {
    const existingStr = localStorage.getItem(OFFLINE_CREDENTIALS_KEY);
    if (!existingStr) return [];
    const usersMap: Record<string, CachedUserRecord> = JSON.parse(existingStr);
    const list = Object.values(usersMap).map(u => ({
      email: u.email,
      name: u.profile.displayName || u.profile.name || u.email,
      role: u.profile.role || 'user',
    }));
    // Seed canonical accounts if not already cached
    if (!list.some(u => u.email === 'prabhjotsinghmusic@gmail.com')) {
      list.unshift({
        email: 'prabhjotsinghmusic@gmail.com',
        name: 'Prabhjot Singh (Super Admin)',
        role: 'superadmin',
      });
    }
    if (!list.some(u => u.email === 'iadesgpc@gmail.com')) {
      list.push({
        email: 'iadesgpc@gmail.com',
        name: 'Central Admin (Internal Auditor)',
        role: 'admin',
      });
    }
    if (!list.some(u => u.email === 'secretaryeducationsgpc@gmail.com')) {
      list.push({
        email: 'secretaryeducationsgpc@gmail.com',
        name: 'Secretary (Education Directorate)',
        role: 'executive',
      });
    }
    if (!list.some(u => u.email === 'babaajapalsingh@gmail.com')) {
      list.push({
        email: 'babaajapalsingh@gmail.com',
        name: 'Baba Ajapal Singh Branch Desk',
        role: 'branch',
      });
    }
    return list;
  } catch {
    return [];
  }
}

/**
 * Synthesize a standard Firebase User object from a cached UserProfile
 */
export function createSyntheticOfflineFirebaseUser(profile: UserProfile): User {
  return {
    uid: profile.uid || profile.id || 'offline-user-uid',
    email: profile.email || 'offline@sgpcledger.local',
    displayName: profile.displayName || profile.name || 'Offline User',
    emailVerified: true,
    isAnonymous: false,
    metadata: {
      creationTime: new Date().toISOString(),
      lastSignInTime: new Date().toISOString(),
    },
    providerData: [],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => 'offline-token',
    getIdTokenResult: async () => ({
      token: 'offline-token',
      authTime: new Date().toISOString(),
      issuedAtTime: new Date().toISOString(),
      expirationTime: new Date(Date.now() + 86400000).toISOString(),
      signInProvider: 'offline',
      claims: { role: profile.role || 'user' },
    }),
    reload: async () => {},
    toJSON: () => ({ uid: profile.uid || 'offline-user-uid', email: profile.email }),
    phoneNumber: profile.phone || null,
    photoURL: profile.photoURL || null,
    providerId: 'offline',
  } as unknown as User;
}
