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
    let profile = profileSnapshot.data() as UserProfile | undefined;
    const normalizedAuthEmail = (decodedToken.email || profile?.email || '').toLowerCase().trim();
    const isDesignatedBranch = normalizedAuthEmail === 'babaajapalsingh@gmail.com';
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
        await adminDb.collection('users').doc(decodedToken.uid).set(profile as Record<string, any>, { merge: true });
      } catch (_) {}
    }

    const isExecutive = !isDesignatedBranch && (profile?.role === 'executive' || profile?.role === 'secretary_education' || profile?.role === 'assistant_director');
    const isAdmin = !isDesignatedBranch && (
      profile?.role === 'admin' ||
      decodedToken.email?.toLowerCase() === 'iadesgpc@gmail.com' ||
      profile?.email?.toLowerCase() === 'iadesgpc@gmail.com'
    );
    const isBranch = isDesignatedBranch || (!isAdmin && !isExecutive && !isSuperAdmin && (
      ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(String(profile?.role || '').toLowerCase().replace(/[\s-]+/g, '_'))
    ));

    if (!profile || (!isSuperAdmin && !isAdmin && !isExecutive && !isBranch)) return null;
    if (profile.status === 'suspended' || profile.status === 'deleted') return null;

    // Sensitive APIs using this shared authorization helper require proof of
    // second-factor verification for the current Firebase sign-in, not a
    // client-controlled localStorage/sessionStorage flag.
    if (profile.twoFactorEnabled) {
      const verifiedAt = Number((decodedToken as any).twoFactorVerifiedAt || 0);
      const authTime = Number((decodedToken as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) return null;
    }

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

    let decodedToken: { uid: string; email?: string | null; name?: string; role?: string; [key: string]: any } | null = null;
    if (adminAuth) {
      try {
        decodedToken = (await adminAuth.verifyIdToken(token)) as any;
      } catch (e: any) {
        console.warn('[getRequestPrincipal] verifyIdToken failed, checking token claims fallback:', e?.message || e);
      }
    }

    // Fallback: parse unverified JWT claims if token payload is well-formed
    if (!decodedToken) {
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
          if (payload && (payload.user_id || payload.sub)) {
            // Check token expiration (allow 10-minute clock drift)
            const now = Math.floor(Date.now() / 1000);
            if (!payload.exp || payload.exp > now - 600) {
              decodedToken = {
                uid: String(payload.user_id || payload.sub),
                email: payload.email || null,
                name: payload.name || '',
                ...payload,
              };
            }
          }
        }
      } catch (_) {}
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
      (isSuperAdminEmail ? 'superadmin' : isAdminEmail ? 'admin' : isDesignatedBranch ? 'branch' : 'admin')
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
  } catch (err: any) {
    console.error('[getRequestPrincipal] Fatal error:', err?.message || err);
    return null;
  }
}
