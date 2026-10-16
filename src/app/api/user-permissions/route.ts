import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext, isBranchOwnerOfUser } from '@/lib/api-auth';
import type { UserPermissionOverrides, UserProfile } from '@/lib/types';
import { STAFF_SLIDE_FEATURES } from '@/lib/permission-presets';

const SLIDE_IDS = new Set<string>(STAFF_SLIDE_FEATURES.map(({ id }) => id));

export async function POST(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester) {
    return NextResponse.json({ success: false, error: 'Administrator authentication required.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { userId, featureId, visible, updates: batchUpdates } = body;

    if (typeof userId !== 'string' || !userId) {
      return NextResponse.json({ success: false, error: 'Invalid user ID.' }, { status: 400 });
    }

    // Determine normalized map of updates: Record<featureId, boolean>
    const normalizedUpdates: Record<string, boolean> = {};
    if (batchUpdates && typeof batchUpdates === 'object') {
      for (const [fId, vis] of Object.entries(batchUpdates)) {
        if (SLIDE_IDS.has(fId) && typeof vis === 'boolean') {
          normalizedUpdates[fId] = vis;
        }
      }
    } else if (typeof featureId === 'string' && typeof visible === 'boolean') {
      if (SLIDE_IDS.has(featureId)) {
        normalizedUpdates[featureId] = visible;
      }
    }

    if (Object.keys(normalizedUpdates).length === 0) {
      return NextResponse.json({ success: false, error: 'Invalid staff visibility update.' }, { status: 400 });
    }

    const db = getAdminDb();
    const targetSnapshot = await db.collection('users').doc(userId).get();
    const target = targetSnapshot.exists ? targetSnapshot.data() as UserProfile : null;
    let allowed = false;

    const requestedTargetRole = String(target?.role || '').toLowerCase();

    if (requester.isSuperAdmin) {
      // Super Admin retains higher-level authority over Branch Manager accounts and may
      // also configure visibility for branch staff. Only fellow superadmins are off limits.
      allowed = Boolean(target) && !['superadmin', 'super-admin'].includes(requestedTargetRole);
    } else if (requester.isAdmin) {
      // Central admins administer branch staff and branch managers, but never peer admins.
      allowed = Boolean(target) && !['admin', 'superadmin', 'super-admin'].includes(requestedTargetRole);
    } else if (requester.isBranch) {
      const branchRoots = Array.from(new Set([
        requester.uid,
        requester.profile.uid,
        requester.profile.branchId,
        requester.profile.branchCode,
        requester.profile.email,
        requester.authEmail,
      ].filter((value): value is string => Boolean(value))));

      // Branch team records live in two places: the per-branch subcollection and
      // the legacy top-level teamMembers collection (written by create-user and
      // the provisioning fallback). Both must be checked or toggles403 for staff
      // registered through either path.
      const normalizedRoots = new Set(branchRoots.map((value) => value.toLowerCase()));
      const legacyMemberSnapshot = await db.collection('teamMembers').doc(userId).get();
      const legacyMember = legacyMemberSnapshot.exists
        ? legacyMemberSnapshot.data()
        : null;
      // A legacy record only counts if it actually belongs to this branch.
      const isLegacyBranchMember = Boolean(legacyMember) &&
        legacyMember?.status !== 'deleted' &&
        legacyMember?.inviteStatus !== 'revoked' &&
        [legacyMember?.branchId, legacyMember?.branchCode, legacyMember?.createdBy]
          .filter((value): value is string => Boolean(value))
          .some((value) => normalizedRoots.has(value.toLowerCase()));

      const memberships = await Promise.all(
        branchRoots.map((branchRoot) =>
          db.collection('users').doc(branchRoot).collection('team_members').doc(userId).get()
        )
      );
      const memberSnapshot = memberships.find((membership) =>
        membership.exists &&
        membership.data()?.status !== 'deleted' &&
        membership.data()?.inviteStatus !== 'revoked'
      );

      const isTeamMember = Boolean(memberSnapshot) || isLegacyBranchMember;
      const isPrivilegedTarget = ['admin', 'branch', 'superadmin', 'super-admin']
        .includes(String(target?.role || '').toLowerCase());

      if (!isPrivilegedTarget) {
        if (!target) {
          // Legacy branch team records can exist without a top-level user profile.
          allowed = isTeamMember;
        } else if (
          target.role === 'user' ||
          target.role === 'staff' ||
          // Legacy profiles may carry a designation string in `role`; membership
          // in the branch's team records is the source of truth for staff.
          isTeamMember
        ) {
          allowed = isBranchOwnerOfUser(requester, target) || isTeamMember;
        }
      }
    }

    if (!allowed) {
      if (!target) {
        return NextResponse.json({ success: false, error: 'Staff account was not found in your branch.' }, { status: 404 });
      }
      return NextResponse.json({ success: false, error: 'You cannot configure visibility for this account.' }, { status: 403 });
    }

    const overridesRef = db.collection('system_settings').doc('user_permission_overrides');
    await db.runTransaction(async (transaction) => {
      const overridesSnapshot = await transaction.get(overridesRef);
      const current = (overridesSnapshot.exists ? overridesSnapshot.data() : {}) as UserPermissionOverrides;
      const targetOverrides = { ...(current[userId] || {}) };
      
      for (const [fId, vis] of Object.entries(normalizedUpdates)) {
        if (vis) delete targetOverrides[fId];
        else targetOverrides[fId] = false;
      }

      const next = { ...current };
      if (Object.keys(targetOverrides).length > 0) next[userId] = targetOverrides;
      else delete next[userId];
      transaction.set(overridesRef, next);
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[user-permissions] Visibility update failed:', error);
    return NextResponse.json({ success: false, error: 'Could not update staff slide visibility.' }, { status: 500 });
  }
}
