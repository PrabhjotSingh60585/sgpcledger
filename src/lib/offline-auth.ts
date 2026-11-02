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
    if (profile.twoFactorEnabled) {
      const usersMap: Record<string, CachedUserRecord> = existingStr ? JSON.parse(existingStr) : {};
      delete usersMap[normalizedEmail];
      localStorage.setItem(OFFLINE_CREDENTIALS_KEY, JSON.stringify(usersMap));
      const active = getActiveOfflineSession();
      if (active?.email?.trim().toLowerCase() === normalizedEmail) clearActiveOfflineSession();
      return;
    }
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
  } catch (err) {
    console.warn('Failed to cache offline credentials:', err);
  }
}

export interface OfficialDemoAccount {
  email: string;
  passwordPlainText: string;
  profile: UserProfile;
}

export const OFFICIAL_DEMO_ACCOUNTS: Record<string, OfficialDemoAccount> = {
  'tkaurmahajan@gmail.com': {
    email: 'tkaurmahajan@gmail.com',
    passwordPlainText: 'Tejinder@12345',
    profile: {
      uid: 'principal_tkaurmahajan',
      id: 'principal_tkaurmahajan',
      email: 'tkaurmahajan@gmail.com',
      displayName: 'Tejinder Kaur (Principal)',
      name: 'Tejinder Kaur',
      role: 'principal',
      secondaryRole: 'branch',
      status: 'active',
      branchId: 'baba_ajapal_singh',
      branchCode: 'BAS-NABHA',
      branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
      schoolName: 'Baba Ajapal Singh Khalsa Public School, Nabha',

      assignedDuties: { canManageFees: true, canManageStaff: true, canManageAcademics: true },
      twoFactorEnabled: false,
    },
  },
  'secretary.education@sgpcledger.org': {
    email: 'secretary.education@sgpcledger.org',
    passwordPlainText: 'Music@65117',
    profile: {
      uid: 'secretary_education_demo',
      id: 'secretary_education_demo',
      email: 'secretary.education@sgpcledger.org',
      displayName: 'Secretary Education (SGPC Directorate)',
      name: 'Secretary Education',
      role: 'executive',
      secondaryRole: 'executive',
      status: 'active',
      branchId: 'sgpc_central_directorate',
      branchCode: 'SGPC-DIR',
      branchName: 'SGPC Directorate of Education, Amritsar',
      schoolName: 'SGPC Directorate of Education, Sri Amritsar',
      assignedDuties: { canAuthorizeFinalRelease: true, canApproveSalary: true, canServeNotices: true, canManageDispatch: true },
      twoFactorEnabled: false,
    },
  },
  'secretary@sgpc.org': {
    email: 'secretary@sgpc.org',
    passwordPlainText: 'Music@65117',
    profile: {
      uid: 'secretary_education_demo',
      id: 'secretary_education_demo',
      email: 'secretary@sgpc.org',
      displayName: 'Secretary Education (SGPC Directorate)',
      name: 'Secretary Education',
      role: 'executive',
      secondaryRole: 'executive',
      status: 'active',
      branchId: 'sgpc_central_directorate',
      branchCode: 'SGPC-DIR',
      branchName: 'SGPC Directorate of Education, Amritsar',
      schoolName: 'SGPC Directorate of Education, Sri Amritsar',
      assignedDuties: { canAuthorizeFinalRelease: true, canApproveSalary: true, canServeNotices: true, canManageDispatch: true },
      twoFactorEnabled: false,
    },
  },
  'assistant.director@sgpc.org': {
    email: 'assistant.director@sgpc.org',
    passwordPlainText: 'Music@65117',
    profile: {
      uid: 'assistant_director_demo',
      id: 'assistant_director_demo',
      email: 'assistant.director@sgpc.org',
      displayName: 'Assistant Director (Education)',
      name: 'Assistant Director',
      role: 'assistant_director',
      secondaryRole: 'assistant_director',
      status: 'active',
      branchId: 'sgpc_central_directorate',
      branchCode: 'SGPC-DIR',
      branchName: 'SGPC Directorate of Education, Amritsar',
      schoolName: 'SGPC Directorate of Education, Sri Amritsar',
      assignedDuties: { canReviewDirectives: true, canInspectAcademics: true, canRaiseInquiry: true, canManageDispatch: true },
      twoFactorEnabled: false,
    },
  },
  'assistant.director@sgpcledger.org': {
    email: 'assistant.director@sgpcledger.org',
    passwordPlainText: 'Music@65117',
    profile: {
      uid: 'assistant_director_demo',
      id: 'assistant_director_demo',
      email: 'assistant.director@sgpcledger.org',
      displayName: 'Assistant Director (Education)',
      name: 'Assistant Director',
      role: 'assistant_director',
      secondaryRole: 'assistant_director',
      status: 'active',
      branchId: 'sgpc_central_directorate',
      branchCode: 'SGPC-DIR',
      branchName: 'SGPC Directorate of Education, Amritsar',
      schoolName: 'SGPC Directorate of Education, Sri Amritsar',
      assignedDuties: { canReviewDirectives: true, canInspectAcademics: true, canRaiseInquiry: true, canManageDispatch: true },
      twoFactorEnabled: false,
    },
  },
  'headoffice@sgpc.org': {
    email: 'headoffice@sgpc.org',
    passwordPlainText: 'Music@65117',
    profile: {
      uid: 'head_office_demo',
      id: 'head_office_demo',
      email: 'headoffice@sgpc.org',
      displayName: 'Head Office Secretariat',
      name: 'Head Office Secretariat',
      role: 'head_office',
      secondaryRole: 'head_office',
      status: 'active',
      branchId: 'sgpc_head_office',
      branchCode: 'SGPC-HO',
      branchName: 'SGPC Head Office Secretariat, Sri Amritsar',
      schoolName: 'SGPC Head Office Secretariat, Sri Amritsar',
      assignedDuties: { canIssueExecutiveOrders: true, canManageDispatch: true, canConductCensus: true, canReviewBudgets: true },
      twoFactorEnabled: false,
    },
  },
  'headoffice@sgpcledger.org': {
    email: 'headoffice@sgpcledger.org',
    passwordPlainText: 'Music@65117',
    profile: {
      uid: 'head_office_demo',
      id: 'head_office_demo',
      email: 'headoffice@sgpcledger.org',
      displayName: 'Head Office Secretariat',
      name: 'Head Office Secretariat',
      role: 'head_office',
      secondaryRole: 'head_office',
      status: 'active',
      branchId: 'sgpc_head_office',
      branchCode: 'SGPC-HO',
      branchName: 'SGPC Head Office Secretariat, Sri Amritsar',
      schoolName: 'SGPC Head Office Secretariat, Sri Amritsar',
      assignedDuties: { canIssueExecutiveOrders: true, canManageDispatch: true, canConductCensus: true, canReviewBudgets: true },
      twoFactorEnabled: false,
    },
  },
};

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

    // 0. Pre-configured official demo accounts check
    const officialDemo = OFFICIAL_DEMO_ACCOUNTS[normalizedEmail];
    if (officialDemo) {
      if (password === officialDemo.passwordPlainText) {
        setActiveOfflineSession(officialDemo.profile);
        try {
          await cacheOfflineUserCredentials(normalizedEmail, password, officialDemo.profile);
        } catch (_) {}
        return { success: true, profile: officialDemo.profile };
      }
      return { success: false, error: 'Invalid password for official demo account.' };
    }

    const existingStr = localStorage.getItem(OFFLINE_CREDENTIALS_KEY);
    if (!existingStr) {
      return { success: false, error: 'Offline login is unavailable for this account. Connect online and sign in first.' };
    }

    const usersMap: Record<string, CachedUserRecord> = JSON.parse(existingStr);
    const userRecord = usersMap[normalizedEmail];

    if (userRecord?.profile?.twoFactorEnabled) {
      clearActiveOfflineSession();
      return { success: false, error: 'This account requires two-step verification. Connect online to complete the second factor.' };
    }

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
    sessionStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify({
      profile,
      timestamp: Date.now(),
    }));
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
    const sessionStr = sessionStorage.getItem(OFFLINE_SESSION_KEY);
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
    sessionStorage.removeItem(OFFLINE_SESSION_KEY);
    try {
      localStorage.removeItem(OFFLINE_SESSION_KEY);
    } catch (_) {}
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

/**
 * Synchronize Firebase Auth user with cached offline session
 */
export async function syncOnlineLoginToOfflineCache(
  user: User,
  password: string,
  profile: UserProfile
): Promise<void> {
  if (!user?.email || !password || !profile) return;
  await cacheOfflineUserCredentials(user.email, password, profile);
}
