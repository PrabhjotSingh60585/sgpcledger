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
    if (target.role !== 'superadmin' && target.role !== 'super-admin' && target.role !== 'executive' && target.role !== 'assistant_director' && target.role !== 'head_office' && (target.role === 'branch' || target.role === 'branch_manager' || target.role === 'user' || target.role === 'staff')) {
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
    const normalizedAuthEmail = (decodedToken.email || profile?.email || '').toLowerCase().trim();
    const isDesignatedBranch = normalizedAuthEmail === 'babaajapalsingh@gmail.com';
    const isSuperAdmin = !isDesignatedBranch && (
      SUPER_ADMIN_UIDS.includes(decodedToken.uid) ||
      SUPER_ADMIN_EMAILS.includes(decodedToken.email?.toLowerCase() || '') ||
      SUPER_ADMIN_EMAILS.includes(profile?.email?.toLowerCase() || '') ||
      profile?.role === 'superadmin' ||
      profile?.role === 'super-admin'
    );
    const isExecutive = !isDesignatedBranch && (profile?.role === 'executive' || profile?.role === 'secretary_education' || profile?.role === 'assistant_director');
    const isAdmin = !isDesignatedBranch && (
      profile?.role === 'admin' ||
      decodedToken.email?.toLowerCase() === 'iadesgpc@gmail.com' ||
      profile?.email?.toLowerCase() === 'iadesgpc@gmail.com'
    );
    const isBranch = isDesignatedBranch || (!isAdmin && !isExecutive && (
      profile?.role === 'branch' || profile?.role === 'branch_manager'
    ));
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
