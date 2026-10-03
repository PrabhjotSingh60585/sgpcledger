'use client';

import { Firestore, doc, getDoc, getDocs, query, collection, where, setDoc, deleteDoc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';

/**
 * Validates that an ID is a genuine Firebase Auth or Firestore document UID,
 * and NOT an email address used as a fallback placeholder.
 */
export function isGenuineUid(id?: string | null): boolean {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (trimmed.length < 5) return false;
  // A genuine UID NEVER contains an '@' symbol or whitespace
  if (trimmed.includes('@') || trimmed.includes(' ')) return false;
  // Exclude mock offline prefixes
  if (trimmed.startsWith('offline-') || trimmed.startsWith('anon-')) return false;
  return true;
}

/**
 * Comprehensive multi-tier identity resolver to locate the real, original branch user document
 * rather than creating or defaulting to a new empty user.
 */
export async function resolveRealUserProfile(
  db: Firestore | null,
  email: string
): Promise<UserProfile | null> {
  if (!email) return null;
  const cleanEmail = email.trim().toLowerCase();

  // Strategy 1: Check localStorage offline credentials for a genuine cached UID
  if (typeof window !== 'undefined') {
    try {
      const credsStr = localStorage.getItem('sgpc_offline_credentials');
      if (credsStr) {
        const usersMap = JSON.parse(credsStr);
        const record = usersMap[cleanEmail];
        if (record?.profile && isGenuineUid(record.profile.uid)) {
          console.log('[Identity Resolver] Found genuine UID in local cache:', record.profile.uid);
          return {
            ...record.profile,
            email: cleanEmail,
            branchId: isGenuineUid(record.profile.branchId) ? record.profile.branchId : record.profile.uid,
          };
        }
      }
    } catch (_) {}

    try {
      const sessionStr = localStorage.getItem('sgpc_active_offline_session');
      if (sessionStr) {
        const parsed = JSON.parse(sessionStr);
        if (
          parsed?.profile?.email?.toLowerCase() === cleanEmail &&
          isGenuineUid(parsed.profile.uid)
        ) {
          console.log('[Identity Resolver] Found genuine UID in active offline session:', parsed.profile.uid);
          return {
            ...parsed.profile,
            email: cleanEmail,
            branchId: isGenuineUid(parsed.profile.branchId) ? parsed.profile.branchId : parsed.profile.uid,
          };
        }
      }
    } catch (_) {}
  }

  // Strategy 2: Check Firestore otps/reg_${cleanEmail} (rules allow open read/write)
  if (db) {
    try {
      const regSnap = await getDoc(doc(db, 'otps', `reg_${cleanEmail}`));
      if (regSnap.exists()) {
        const data = regSnap.data();
        if (isGenuineUid(data?.uid)) {
          console.log('[Identity Resolver] Found genuine UID in otps/reg registry:', data.uid);
          return {
            uid: data.uid,
            email: cleanEmail,
            displayName: data.displayName || cleanEmail.split('@')[0],
            role: data.role || 'user',
            branchId: isGenuineUid(data.branchId) ? data.branchId : (data.role === 'branch' ? data.uid : undefined),
            adminId: data.adminId || undefined,
            governedBranchIds: data.governedBranchIds || undefined,
            branchName: data.branchName || undefined,
            twoFactorEnabled: Boolean(data.twoFactorEnabled),
            twoFactorSecret: data.twoFactorSecret || '',
            designation: data.designation,
          };
        }
      }
    } catch (_) {}
  }

  // Strategy 3: Query Firestore users collection for documents matching this email
  if (db) {
    try {
      const usersQuery = query(collection(db, 'users'), where('email', '==', cleanEmail));
      const usersSnap = await getDocs(usersQuery);
      
      // Look for a document whose ID is a real UID (not an email address)
      for (const uDoc of usersSnap.docs) {
        if (isGenuineUid(uDoc.id)) {
          const data = uDoc.data();
          console.log('[Identity Resolver] Found genuine original user document:', uDoc.id);
          return {
            uid: uDoc.id,
            email: cleanEmail,
            displayName: data.displayName || data.name || cleanEmail.split('@')[0],
            role: data.role || 'user',
            branchId: isGenuineUid(data.branchId) ? data.branchId : (data.role === 'branch' ? uDoc.id : undefined),
            adminId: data.adminId || undefined,
            governedBranchIds: data.governedBranchIds || undefined,
            branchName: data.branchName || undefined,
            twoFactorEnabled: Boolean(data.twoFactorEnabled),
            twoFactorSecret: data.twoFactorSecret || '',
            designation: data.designation,
          };
        }
      }
    } catch (err) {
      console.warn('[Identity Resolver] users collection query notice:', err);
    }
  }

  // Strategy 4: Check otps/pwd_${cleanEmail}
  if (db) {
    try {
      const pwdSnap = await getDoc(doc(db, 'otps', `pwd_${cleanEmail}`));
      if (pwdSnap.exists()) {
        const data = pwdSnap.data();
        if (isGenuineUid(data?.profile?.uid)) {
          console.log('[Identity Resolver] Found genuine UID in otps/pwd document:', data.profile.uid);
          return {
            ...data.profile,
            email: cleanEmail,
            branchId: isGenuineUid(data.profile.branchId) ? data.profile.branchId : data.profile.uid,
          };
        }
      }
    } catch (_) {}
  }

  // Strategy 5: Query employees collection where email matches
  if (db) {
    try {
      const empQuery = query(collection(db, 'employees'), where('email', '==', cleanEmail));
      const empSnap = await getDocs(empQuery);
      if (!empSnap.empty) {
        const emp = empSnap.docs[0].data();
        const branchId = isGenuineUid(emp?.branchId) ? emp.branchId : undefined;
        console.log('[Identity Resolver] Found employee reference for user:', empSnap.docs[0].id);
        return {
          uid: empSnap.docs[0].id,
          email: cleanEmail,
          displayName: emp.name || cleanEmail.split('@')[0],
          role: emp.role || 'user',
          branchId,
          adminId: emp.adminId || undefined,
          twoFactorEnabled: false,
          designation: emp.designation || 'Staff Member',
        };
      }
    } catch (_) {}
  }

  return null;
}

/**
 * Permanently registers a user profile in Firestore otps/reg_${cleanEmail}
 * so unauthenticated password resets and multi-PC logins can always locate the genuine account.
 */
export async function syncUserIdentityToCloud(
  db: Firestore | null,
  profile: UserProfile
): Promise<void> {
  if (!db || !profile?.email || !isGenuineUid(profile.uid)) return;
  try {
    const cleanEmail = profile.email.trim().toLowerCase();
    const branchId = isGenuineUid(profile.branchId) ? profile.branchId : profile.uid;
    
    await setDoc(
      doc(db, 'otps', `reg_${cleanEmail}`),
      {
        uid: profile.uid,
        email: cleanEmail,
        displayName: profile.displayName || profile.name || cleanEmail.split('@')[0],
        role: profile.role || 'branch',
        branchId,
        designation: profile.designation || '',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('[Identity Resolver] Cloud sync warning:', err);
  }
}

/**
 * Deletes any accidental duplicate document named users/{cleanEmail} that may have been created
 * when an email string was erroneously used as a document ID.
 */
export async function cleanupAccidentalEmailUserDoc(
  db: Firestore | null,
  email: string,
  genuineUid: string
): Promise<void> {
  if (!db || !email || !isGenuineUid(genuineUid)) return;
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail !== genuineUid) {
      await deleteDoc(doc(db, 'users', cleanEmail));
      console.log(`[Identity Resolver] Cleaned up accidental duplicate user document: users/${cleanEmail}`);
    }
  } catch (_) {}
}

/**
 * Canonical 4-Role Architecture Mapping:
 * 1. Super Admin: Creates/manages Admin (prabhjotsinghmusic@gmail.com, prabhjotsinghmusis@gmail.com)
 * 2. Admin: Creates/manages Branch (iadesgpc@gmail.com)
 * 3. Branch: Creates/manages Staff users under that branch (babaajapalsingh@gmail.com)
 * 4. Staff: Works under the assigned Branch (users created by Branch)
 */
export const CANONICAL_ROLES = {
  SUPER_ADMIN: {
    role: 'superadmin' as const,
    emails: ['prabhjotsinghmsuic@gmail.com', 'prabhjotsinghmusic@gmail.com', 'prabhjotsinghmusis@gmail.com', 'prabhjotsinghmusic2@gmail.com'],
    title: 'Super Administrator (Root Authority)',
    responsibility: 'Creates and manages Institutional Admin accounts',
  },
  ADMIN: {
    role: 'admin' as const,
    emails: ['iadesgpc@gmail.com'],
    title: 'Institutional Admin / Internal Auditor',
    responsibility: 'Creates and manages Branch desk accounts',
  },
  BRANCH: {
    role: 'branch' as const,
    emails: ['babaajapalsingh@gmail.com', 'babaajapalsingh@gamil.com'],
    title: 'Branch Desk Manager',
    responsibility: 'Creates and manages Staff users under that branch',
  },
  STAFF: {
    role: 'user' as const,
    title: 'Staff Member',
    responsibility: 'Works under assigned Branch desk',
  },
};

export function resolveCanonicalRole(
  email?: string | null,
  existingRole?: string | null,
  branchId?: string | null
): 'superadmin' | 'admin' | 'branch' | 'user' {
  const cleanEmail = (email || '').trim().toLowerCase();

  // iadesgpc@gmail.com is strictly Central Admin / Internal Auditor
  if (cleanEmail === 'iadesgpc@gmail.com') {
    return 'admin';
  }

  // 1. Super Admin mapping
  if (
    CANONICAL_ROLES.SUPER_ADMIN.emails.includes(cleanEmail) ||
    existingRole === 'superadmin' ||
    existingRole === 'super-admin'
  ) {
    return 'superadmin';
  }

  // 2. Admin mapping
  if (CANONICAL_ROLES.ADMIN.emails.includes(cleanEmail) || existingRole === 'admin') {
    return 'admin';
  }

  // 3. Branch mapping
  if (CANONICAL_ROLES.BRANCH.emails.includes(cleanEmail) || existingRole === 'branch') {
    return 'branch';
  }

  // 4. Staff (users created by branch / under branch)
  return 'user';
}
