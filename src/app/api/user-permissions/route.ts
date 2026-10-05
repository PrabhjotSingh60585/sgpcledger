import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import type { UserPermissionOverrides, UserProfile } from '@/lib/types';
import { STAFF_SLIDE_FEATURES } from '@/lib/permission-presets';

const SLIDE_IDS = new Set<string>(STAFF_SLIDE_FEATURES.map(({ id }) => id));

const normalize = (value?: string) => (value || '').trim().toLowerCase();

export async function POST(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester) {
    return NextResponse.json({ success: false, error: 'Administrator authentication required.' }, { status: 401 });
  }

  try {
    const { userId, featureId, visible } = await req.json();
    if (
      typeof userId !== 'string' ||
      typeof featureId !== 'string' ||
      !SLIDE_IDS.has(featureId) ||
      typeof visible !== 'boolean'
    ) {
      return NextResponse.json({ success: false, error: 'Invalid staff visibility update.' }, { status: 400 });
    }

    const db = getAdminDb();
    const targetSnapshot = await db.collection('users').doc(userId).get();
    if (!targetSnapshot.exists) {
      return NextResponse.json({ success: false, error: 'Staff account was not found.' }, { status: 404 });
    }

    const target = targetSnapshot.data() as UserProfile;
    const targetRole = target.role || '';
    let allowed = false;

    if (requester.isSuperAdmin) {
      // Super Admin retains higher-level authority over Branch Manager accounts.
      allowed = targetRole === 'branch';
    } else if (requester.isBranch && (targetRole === 'user' || targetRole === 'staff')) {
      const branchValues = new Set([
        normalize(requester.profile.uid),
        normalize(requester.profile.branchId),
        normalize(requester.profile.branchCode),
        normalize(requester.profile.email),
      ].filter(Boolean));
      const targetBranchValues = [
        normalize(target.branchId),
        normalize(target.branchCode),
      ].filter(Boolean);

      allowed = targetBranchValues.some((value) => branchValues.has(value));
      if (targetBranchValues.length === 0) {
        allowed = target.createdBy === requester.uid;
      }
      if (!allowed) {
        const branchRoots = Array.from(new Set([
          requester.uid,
          requester.profile.branchId,
          requester.profile.branchCode,
          requester.profile.email,
        ].filter((value): value is string => Boolean(value))));
        const memberships = await Promise.all(
          branchRoots.map((branchRoot) =>
            db.collection('users').doc(branchRoot).collection('team_members').doc(userId).get()
          )
        );
        allowed = memberships.some((membership) => membership.exists);
      }
    }

    if (!allowed) {
      return NextResponse.json({ success: false, error: 'You cannot configure visibility for this account.' }, { status: 403 });
    }

    const overridesRef = db.collection('system_settings').doc('user_permission_overrides');
    const overridesSnapshot = await overridesRef.get();
    const current = (overridesSnapshot.exists ? overridesSnapshot.data() : {}) as UserPermissionOverrides;
    const targetOverrides = { ...(current[userId] || {}) };
    if (visible) {
      delete targetOverrides[featureId];
    } else {
      targetOverrides[featureId] = false;
    }

    await overridesRef.set({ [userId]: targetOverrides }, { merge: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[user-permissions] Visibility update failed:', error);
    return NextResponse.json({ success: false, error: 'Could not update staff slide visibility.' }, { status: 500 });
  }
}
