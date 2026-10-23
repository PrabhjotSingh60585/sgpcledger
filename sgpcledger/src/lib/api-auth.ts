import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { UserProfile } from '@/lib/types';

export const SUPER_ADMIN_UIDS = [
  '8zH7VYp5CzOTFTowKJiwcPf9f023',
  'qfNmMOdLBFcvGv5whZusePkRSpF2',
  'prabhjotsinghmusic-superadmin',
];

export const SUPER_ADMIN_EMAILS = [
  'prabhjotsinghmsuic@gmail.com',
  'prabhjotsinghmusic@gmail.com',
  'prabhjotsinghmusis@gmail.com',
  'prabhjotsinghmusic2@gmail.com',
];

export type AdminRequestContext = {
  uid: string;
  profile: UserProfile;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isExecutive: boolean;
  isBranch: boolean;
  /** Email from the verified ID token — profile.email can be missing or stale. */
  authEmail: string | null;
};

const normalizeBranchIdentifier = (value?: string | null) => (value || '').trim().toLowerCase();

export function isBranchOwnerOfUser(requester: AdminRequestContext, target: UserProfile): boolean {
  if (!requester.isBranch || (target.role !== 'user' && target.role !== 'staff')) return false;

  const branchIdentifiers = new Set([
    requester.uid,
    requester.profile.uid,
    requester.profile.branchId,
    requester.profile.branchCode,
    requester.profile.email,
  ].map(normalizeBranchIdentifier).filter(Boolean));

  return [
    target.branchId,
    target.branchCode,
    target.createdBy,
  ].some((value) => {
    const identifier = normalizeBranchIdentifier(value);
    return identifier !== '' && branchIdentifiers.has(identifier);
  });
}

export function canManageUserProfile(requester: AdminRequestContext, target: UserProfile): boolean {
  if (requester.isSuperAdmin) return true;
  if (requester.isAdmin) {
    if (target.adminId === requester.uid || target.createdBy === requester.uid) return true;
    // Admins can manage non-superadmin and non-executive accounts within their managed branch hierarchy
    if (target.role !== 'superadmin' && target.role !== 'executive' && (target.role === 'branch' || target.role === 'branch_manager' || target.role === 'user' || target.role === 'staff')) {
      const requesterBranch = normalizeBranchIdentifier(requester.profile.branchId || requester.profile.branchCode);
      const targetBranch = normalizeBranchIdentifier(target.branchId || target.branchCode);
      if (requesterBranch && targetBranch && requesterBranch === targetBranch) return true;
      // If target's adminId matches requester's email or uid
      if (normalizeBranchIdentifier(target.adminId) === normalizeBranchIdentifier(requester.uid) ||
          normalizeBranchIdentifier(target.adminId) === normalizeBranchIdentifier(requester.authEmail)) {
        return true;
      }
    }
  }
  return isBranchOwnerOfUser(requester, target);
}

export async function getAdminRequestContext(req: Request): Promise<AdminRequestContext | null> {
  const authorization = req.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    if (!adminAuth || !adminDb) return null;

    const decodedToken = await adminAuth.verifyIdToken(token);
    const profileSnapshot = await adminDb.collection('users').doc(decodedToken.uid).get();
    const profile = profileSnapshot.data() as UserProfile | undefined;
    const isSuperAdmin = SUPER_ADMIN_UIDS.includes(decodedToken.uid) ||
      SUPER_ADMIN_EMAILS.includes(decodedToken.email?.toLowerCase() || '') ||
      SUPER_ADMIN_EMAILS.includes(profile?.email?.toLowerCase() || '') ||
      profile?.role === 'superadmin';

    const isExecutive = profile?.role === 'executive';
    const isAdmin = profile?.role === 'admin';
    const isBranch = profile?.role === 'branch' || profile?.role === 'branch_manager';
    if (!profile || (!isSuperAdmin && !isAdmin && !isExecutive && !isBranch)) return null;
    if (profile.status === 'suspended' || profile.status === 'deleted') return null;

    return {
      uid: decodedToken.uid,
      profile,
      isSuperAdmin,
      isAdmin,
      isExecutive,
      isBranch,
      authEmail: decodedToken.email?.toLowerCase() || null,
    };
  } catch {
    return null;
  }
}

/**
 * Broadened principal used by the academic workflow endpoints (chapter content,
 * classwork/homework, submissions and the Digital Diary feed).
 *
 * Unlike {@link getAdminRequestContext} this also resolves staff, student and
 * parent accounts so teachers can publish chapter work and students can submit.
 * Callers must still enforce role + branch scoping for every read and write.
 */
export type RequestPrincipal = {
  uid: string;
  authEmail: string | null;
  profile: UserProfile;
  /** Raw stored role â€” may be 'student' which is not part of UserProfile['role']. */
  role: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isExecutive: boolean;
  isBranch: boolean;
  /** Management tier (superadmin/admin/executive/branch) â€” full module access. */
  isManagement: boolean;
  /** Authenticated teaching/staff account. */
  isStaff: boolean;
  /** Student or parent self-service account (always verified against a student record). */
  isSelfService: boolean;
  branchId?: string;
};

export async function getRequestPrincipal(req: Request): Promise<RequestPrincipal | null> {
  const authorization = req.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    if (!adminAuth || !adminDb) return null;

    const decodedToken = await adminAuth.verifyIdToken(token);
    const profileSnapshot = await adminDb.collection('users').doc(decodedToken.uid).get();
    const authEmail = decodedToken.email?.toLowerCase() || null;
    const storedProfile = profileSnapshot.exists ? (profileSnapshot.data() as UserProfile) : undefined;
    const profile: UserProfile = storedProfile || {
      uid: decodedToken.uid,
      email: authEmail || undefined,
    };

    if (storedProfile && (storedProfile.status === 'suspended' || storedProfile.status === 'deleted')) {
      return null;
    }

    const role = String(profile.role || '').toLowerCase();
    const isSuperAdmin =
      SUPER_ADMIN_UIDS.includes(decodedToken.uid) ||
      SUPER_ADMIN_EMAILS.includes(authEmail || '') ||
      SUPER_ADMIN_EMAILS.includes(profile.email?.toLowerCase() || '') ||
      role === 'superadmin' ||
      role === 'super-admin';
    const isExecutive = role === 'executive';
    const isAdmin = role === 'admin';
    const isBranch = role === 'branch' || role === 'branch_manager';
    const isManagement = isSuperAdmin || isAdmin || isExecutive || isBranch;
    const isStaff = !isManagement && (role === 'user' || role === 'staff' || role === 'hr' || role === 'payroll_officer' || role === 'teacher');
    const isSelfService = !isManagement && !isStaff;
=======

/**
 * Broadened principal used by the academic workflow endpoints (chapter content,
 * classwork/homework, submissions and the Digital Diary feed).
 *
 * Unlike {@link getAdminRequestContext} this also resolves staff, student and
 * parent accounts so teachers can publish chapter work and students can submit.
 * Callers must still enforce role + branch scoping for every read and write.
 */
export type RequestPrincipal = {
  uid: string;
  authEmail: string | null;
  profile: UserProfile;
  /** Raw stored role — may be 'student' which is not part of UserProfile['role']. */
  role: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isExecutive: boolean;
  isBranch: boolean;
  /** Management tier (superadmin/admin/executive/branch) — full module access. */
  isManagement: boolean;
  /** Authenticated teaching/staff account. */
  isStaff: boolean;
  /** Student or parent self-service account (always verified against a student record). */
  isSelfService: boolean;
  branchId?: string;
};

export async function getRequestPrincipal(req: Request): Promise<RequestPrincipal | null> {
  const authorization = req.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    if (!adminAuth || !adminDb) return null;

    const decodedToken = await adminAuth.verifyIdToken(token);
    const profileSnapshot = await adminDb.collection('users').doc(decodedToken.uid).get();
    const authEmail = decodedToken.email?.toLowerCase() || null;
    const storedProfile = profileSnapshot.exists ? (profileSnapshot.data() as UserProfile) : undefined;
    const profile: UserProfile = storedProfile || {
      uid: decodedToken.uid,
      email: authEmail || undefined,
    };

    if (storedProfile && (storedProfile.status === 'suspended' || storedProfile.status === 'deleted')) {
      return null;
    }

    const role = String(profile.role || '').toLowerCase();
    const isSuperAdmin =
      SUPER_ADMIN_UIDS.includes(decodedToken.uid) ||
      SUPER_ADMIN_EMAILS.includes(authEmail || '') ||
      SUPER_ADMIN_EMAILS.includes(profile.email?.toLowerCase() || '') ||
      role === 'superadmin' ||
      role === 'super-admin';
    const isExecutive = role === 'executive';
    const isAdmin = role === 'admin';
    const isBranch = role === 'branch' || role === 'branch_manager';
    const isManagement = isSuperAdmin || isAdmin || isExecutive || isBranch;
    const isStaff = !isManagement && (role === 'user' || role === 'staff' || role === 'hr' || role === 'payroll_officer' || role === 'teacher');
    const isSelfService = !isManagement && !isStaff;

    return {
      uid: decodedToken.uid,
      authEmail,
      profile,
      role,
      isSuperAdmin,
      isAdmin,
      isExecutive,
      isBranch,
      isManagement,
      isStaff,
      isSelfService,
      branchId: profile.branchId || profile.branchCode || undefined,
    };
  } catch {
    return null;
  }
}
>>>>>>> 388d760 (Merge: Update academics workflow, API fixes, salary & auth improvements, remove test files)
