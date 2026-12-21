import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isTwoFactorExempt } from '@/lib/two-factor-exempt';
import type { UserProfile } from '@/lib/types';
import { resolvePortalId, type PortalId } from '@/lib/portal-registry';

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
  canonicalRole?: PortalId;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isExecutive: boolean;
  isBranch: boolean;
  isPrincipal?: boolean;
  isAuditor?: boolean;
  isSecretaryEducation?: boolean;
  isAssistantDirector?: boolean;
  isHeadOffice?: boolean;
  isDeveloper?: boolean;
  /** Email from the verified ID token — profile.email can be missing or stale. */
  authEmail: string | null;
};

const normalizeBranchIdentifier = (value?: string | null) => (value || '').trim().toLowerCase();

export function isBranchOwnerOfUser(requester: AdminRequestContext, target: UserProfile): boolean {
  if (!requester.isBranch) return false;

  const targetRole = String(target.role || (target as any).systemRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const privilegedRoles = new Set([
    'superadmin', 'super_admin', 'admin', 'executive', 'secretary_education',
    'assistant_director', 'head_office', 'principal', 'branch', 'branch_manager'
  ]);
  if (privilegedRoles.has(targetRole)) return false;

  const branchIdentifiers = new Set([
    requester.uid,
    requester.profile.uid,
    requester.profile.branchId,
    requester.profile.branchCode,
    requester.profile.email,
    requester.authEmail,
  ].map(normalizeBranchIdentifier).filter(Boolean));

  return [
    target.branchId,
    target.branchCode,
    (target as any).branchUid,
    target.createdBy,
    (target as any).adminId,
    (target as any).branch,
  ].some((value) => {
    const identifier = normalizeBranchIdentifier(value);
    return identifier !== '' && branchIdentifiers.has(identifier);
  });
}

export function canManageUserProfile(requester: AdminRequestContext, target: UserProfile): boolean {
  if (requester.isSuperAdmin) return true;
  if (requester.isAdmin) {
    // Admins can manage all institutional non-superadmin accounts
    const targetRole = String(target.role || '').toLowerCase();
    if (['superadmin', 'super-admin'].includes(targetRole)) {
      return false;
    }
    if (target.adminId === requester.uid || target.createdBy === requester.uid) return true;
    if (['branch', 'branch_manager', 'principal', 'head_office', 'user', 'staff', 'teacher', 'accountant', 'clerk'].includes(targetRole)) {
      return true;
    }
    const requesterBranch = normalizeBranchIdentifier(requester.profile.branchId || requester.profile.branchCode);
    const targetBranch = normalizeBranchIdentifier(target.branchId || target.branchCode);
    if (requesterBranch && targetBranch && requesterBranch === targetBranch) return true;
    if (normalizeBranchIdentifier(target.adminId) === normalizeBranchIdentifier(requester.uid) ||
        normalizeBranchIdentifier(target.adminId) === normalizeBranchIdentifier(requester.authEmail)) {
      return true;
    }
  }
  return isBranchOwnerOfUser(requester, target);
}

function extractBearerToken(authorization: string | null): string {
  const match = String(authorization || '').trim().match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : '';
}

export async function getAdminRequestContext(req: Request): Promise<AdminRequestContext | null> {
  const token = extractBearerToken(req.headers.get('authorization'));
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    if (!adminAuth || !adminDb) return null;

    const decodedToken = await adminAuth.verifyIdToken(token);
    const profileSnapshot = await adminDb.collection('users').doc(decodedToken.uid).get();
    let profile = profileSnapshot.data() as UserProfile | undefined;
    const normalizedAuthEmail = (decodedToken.email || profile?.email || '').toLowerCase().trim();
    const isDesignatedBranch = normalizedAuthEmail === 'babaajapalsingh@gmail.com';
    // The designated branch account is whitelisted from 2FA in the sign-in flow
    // and session checks, so its API requests must not require a 2FA claim.
    const twoFactorExempt = isTwoFactorExempt({
      uid: decodedToken.uid,
      email: normalizedAuthEmail,
    });
    const isSuperAdmin = !isDesignatedBranch && (
      SUPER_ADMIN_UIDS.includes(decodedToken.uid) ||
      SUPER_ADMIN_EMAILS.includes(decodedToken.email?.toLowerCase() || '') ||
      SUPER_ADMIN_EMAILS.includes(profile?.email?.toLowerCase() || '') ||
      profile?.role === 'superadmin' ||
      profile?.role === 'super-admin'
    );

    // Auto-provision or restore root profile if missing in Firestore
    if (!profile && isSuperAdmin) {
      profile = {
        uid: decodedToken.uid,
        email: normalizedAuthEmail || 'prabhjotsinghmusic@gmail.com',
        displayName: decodedToken.name || 'Root Administrator',
        role: 'superadmin',
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      try {
        await adminDb.collection('users').doc(decodedToken.uid).set(profile as Record<string, unknown>, { merge: true });
      } catch (_) {}
    }

    const rawRole = String(profile?.role || decodedToken.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const resolvedPortal = resolvePortalId(rawRole);
    const canonicalRole: PortalId = resolvedPortal || (
      isSuperAdmin ? 'developer' :
      (profile?.role === 'admin' || decodedToken.email?.toLowerCase() === 'iadesgpc@gmail.com') ? 'auditor' :
      isDesignatedBranch ? 'branch' : 'staff'
    );

    const isDeveloper = canonicalRole === 'developer';
    const isSecretaryEducation = canonicalRole === 'secretary_education';
    const isAssistantDirector = canonicalRole === 'assistant_director';
    const isAuditor = canonicalRole === 'auditor';
    const isHeadOffice = canonicalRole === 'head_office';
    const isPrincipal = canonicalRole === 'principal';
    const isExecutive = isSecretaryEducation || isAssistantDirector || profile?.role === 'executive';
    const isAdmin = isAuditor || profile?.role === 'admin';
    const isBranch = canonicalRole === 'branch' || isDesignatedBranch || (
      !isAdmin && !isExecutive && !isSuperAdmin && !isPrincipal && !isHeadOffice &&
      ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(rawRole)
    );

    if (!profile) return null;
    if (profile.status === 'suspended' || profile.status === 'deleted') return null;

    // Sensitive APIs using this shared authorization helper require proof of
    // second-factor verification for the current Firebase sign-in, not a
    // client-controlled localStorage/sessionStorage flag.
    if (profile.twoFactorEnabled && !twoFactorExempt) {
      const verifiedAt = Number((decodedToken as any).twoFactorVerifiedAt || 0);
      const authTime = Number((decodedToken as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) return null;
    }

    return {
      uid: decodedToken.uid,
      profile,
      canonicalRole,
      isSuperAdmin,
      isAdmin,
      isExecutive,
      isBranch,
      isPrincipal,
      isAuditor,
      isSecretaryEducation,
      isAssistantDirector,
      isHeadOffice,
      isDeveloper,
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
  const token = extractBearerToken(req.headers.get('authorization'));
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    // A JWT payload is never an authenticated principal until Firebase verifies its signature.
    // Fail closed if Firebase Admin is unavailable or the token is invalid/revoked.
    if (!adminAuth || !adminDb) return null;
    let decodedToken: { uid: string; email?: string | null; name?: string; role?: string; [key: string]: any } | null = null;
    try {
      decodedToken = (await adminAuth.verifyIdToken(token, true)) as any;
    } catch (verifyErr: any) {
      const code = String(verifyErr?.code || '');
      if (
        code === 'auth/id-token-revoked' ||
        code === 'auth/id-token-expired' ||
        code === 'auth/user-disabled' ||
        code === 'auth/user-not-found' ||
        code === 'auth/argument-error'
      ) {
        return null;
      }
      // Transient revocation-check failure (e.g. Identity Toolkit timeout/network):
      // still verify the JWT signature and expiry strictly without bypassing auth.
      console.warn('[getRequestPrincipal] Revocation check fallback:', code || verifyErr?.message);
      try {
        decodedToken = (await adminAuth.verifyIdToken(token, false)) as any;
      } catch {
        return null;
      }
    }

    if (!decodedToken || !decodedToken.uid) return null;

    let storedProfile: UserProfile | undefined = undefined;
    if (adminDb) {
      try {
        const profileSnapshot = await adminDb.collection('users').doc(decodedToken.uid).get();
        if (profileSnapshot.exists) {
          storedProfile = profileSnapshot.data() as UserProfile;
        }
      } catch (_) {}
    }

    const authEmail = (decodedToken.email || storedProfile?.email || '').toLowerCase().trim() || null;
    const isDesignatedBranch = authEmail === 'babaajapalsingh@gmail.com';
    const isSuperAdminEmail =
      SUPER_ADMIN_UIDS.includes(decodedToken.uid) ||
      SUPER_ADMIN_EMAILS.includes(authEmail || '') ||
      SUPER_ADMIN_EMAILS.includes((storedProfile?.email || '').toLowerCase().trim());
    const isAdminEmail = authEmail === 'iadesgpc@gmail.com';

    const rawRole = String(
      storedProfile?.role ||
      decodedToken.role ||
      (isSuperAdminEmail ? 'superadmin' : isAdminEmail ? 'admin' : isDesignatedBranch ? 'branch' : 'unknown')
    ).toLowerCase().trim();

    const profile: UserProfile = storedProfile || {
      uid: decodedToken.uid,
      email: authEmail || undefined,
      role: rawRole as any,
    };

    if (storedProfile && (storedProfile.status === 'suspended' || storedProfile.status === 'deleted')) {
      return null;
    }

    const role = rawRole;
    const isSuperAdmin = !isDesignatedBranch && (isSuperAdminEmail || role === 'superadmin' || role === 'super-admin');
    const isExecutive = !isDesignatedBranch && (role === 'executive' || role === 'secretary_education' || role === 'assistant_director');
    const isAdmin = !isDesignatedBranch && (role === 'admin' || isAdminEmail);
    const isBranch = isDesignatedBranch || (!isAdmin && !isExecutive && !isSuperAdmin && (
      ['branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal', 'cashier', 'accounts_officer'].includes(role.replace(/[\s-]+/g, '_'))
    ));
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
  } catch (err: unknown) {
    console.error('[getRequestPrincipal] Fatal error:', (err instanceof Error ? err.message : String(err)) || err);
    return null;
  }
}
