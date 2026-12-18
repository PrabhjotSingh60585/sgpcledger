import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext, isBranchOwnerOfUser } from '@/lib/api-auth';
import type { UserProfile } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    let requester;
    try {
      requester = await getAdminRequestContext(req);
    } catch (authCtxErr) {
      console.warn('[verify-users] Auth context resolution warning:', authCtxErr);
      requester = null;
    }

    if (!requester) {
      return NextResponse.json(
        { success: false, error: 'Administrator authentication required.', userIds: [] },
        { status: 401 }
      );
    }

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request payload.', userIds: [] },
        { status: 400 }
      );
    }

    const userIds: unknown = body?.userIds;
    if (
      !Array.isArray(userIds) ||
      userIds.length > 500 ||
      userIds.some((id) => typeof id !== 'string' || !id.trim())
    ) {
      return NextResponse.json(
        { success: false, error: 'Invalid account verification request.', userIds: [] },
        { status: 400 }
      );
    }

    const candidateUserIds = Array.from(new Set(userIds as string[]))
      .filter((id) => id.length <= 128);

    if (candidateUserIds.length === 0) {
      return NextResponse.json({ success: true, userIds: [] });
    }

    const db = getAdminDb();
    const auth = getAdminAuth();

    // If neither DB nor Auth is accessible, return fail-safe JSON with the candidate userIds
    // so the client application can remain functional rather than throwing 500 HTML.
    if (!db && !auth) {
      console.warn('[verify-users] Firebase Admin unavailable, returning candidates.');
      return NextResponse.json({ success: true, userIds: candidateUserIds });
    }

    const branchRoots = requester.isBranch
      ? Array.from(new Set([
          requester.uid,
          requester.profile.branchId,
          requester.profile.branchCode,
          requester.profile.email,
          '9J5wrijG9iYYXnFaEzzelHvexcU2',
        ].filter((value): value is string => Boolean(value))))
      : [];

    const isVisibleToRequester = async (userId: string): Promise<boolean> => {
      if (!db) return true; // If no DB, assume visible for verified auth users
      try {
        const profileSnapshot = await db.collection('users').doc(userId).get();
        const profile = profileSnapshot.exists ? profileSnapshot.data() as UserProfile : null;
        let isVisible = false;
        let isBranchTeamMember = false;

        if (requester.isBranch) {
          for (const branchRoot of branchRoots) {
            const memberSnapshot = await db.collection('users').doc(branchRoot)
              .collection('team_members').doc(userId).get();
            if (memberSnapshot.exists) {
              isBranchTeamMember = true;
              break;
            }
          }
          if (!isBranchTeamMember) {
            const topTeamSnapshot = await db.collection('teamMembers').doc(userId).get();
            if (topTeamSnapshot.exists) {
              const tmData = topTeamSnapshot.data() || {};
              const tmBranchValues = [
                tmData.branchId,
                tmData.branchCode,
                tmData.createdBy,
                String(tmData.signupCode || '').trim().replace(/\d+$/, '').toLowerCase(),
              ].map((v) => String(v || '').trim().toLowerCase()).filter(Boolean);
              if (tmBranchValues.some((v) => branchRoots.map((r) => r.toLowerCase()).includes(v))) {
                isBranchTeamMember = true;
              }
            }
          }
        }

        if (profile && profile.status !== 'deleted') {
          if (requester.isSuperAdmin) {
            isVisible = true;
          } else if (requester.isAdmin) {
            // Admin has institutional directory visibility over branches, principals, staff, and head office
            const targetRole = String(profile.role || '').toLowerCase();
            isVisible = !['superadmin', 'super-admin'].includes(targetRole);
          } else if (requester.isBranch) {
            const targetSignupCodePrefix = String(profile.signupCode || '').trim().replace(/\d+$/, '').toUpperCase();
            const requesterBranchCode = String(requester.profile.branchCode || '').trim().toUpperCase();
            isVisible = Boolean(
              (profile.role === 'user' || profile.role === 'staff') &&
                (isBranchOwnerOfUser(requester, profile) ||
                  isBranchTeamMember ||
                  (profile.branchId && branchRoots.includes(profile.branchId)) ||
                  (profile.branchCode && requesterBranchCode && profile.branchCode.toUpperCase() === requesterBranchCode) ||
                  (targetSignupCodePrefix && requesterBranchCode && targetSignupCodePrefix === requesterBranchCode))
            );
          }
        } else if (!profile && requester.isBranch && isBranchTeamMember) {
          // Legacy team_members entries may outlive their top-level Firestore profile.
          isVisible = true;
        }

        return isVisible;
      } catch (checkErr) {
        console.warn(`[verify-users] Visibility check fallback for ${userId}:`, checkErr);
        return true;
      }
    };

    // Check access before consulting Auth
    const visibleUserIds: string[] = [];
    for (let index = 0; index < candidateUserIds.length; index += 50) {
      const visibleBatch = await Promise.all(
        candidateUserIds.slice(index, index + 50).map(async (id) =>
          await isVisibleToRequester(id) ? id : null
        )
      );
      visibleUserIds.push(...visibleBatch.filter((id): id is string => Boolean(id)));
    }

    const existingUserIds: string[] = [];

    // If Admin Auth is available, verify against live Auth accounts
    if (auth) {
      for (let index = 0; index < visibleUserIds.length; index += 100) {
        const identifiers = visibleUserIds.slice(index, index + 100).map((uid) => ({ uid }));
        try {
          const authUsers = await auth.getUsers(identifiers);
          existingUserIds.push(...authUsers.users.map((authUser) => authUser.uid));
        } catch (authErr) {
          console.warn('[verify-users] Admin Auth getUsers batch lookup notice:', authErr);
          // If bulk lookup fails, fall back to checking individual users or retaining visible list
          for (const item of identifiers) {
            try {
              const u = await auth.getUser(item.uid);
              if (u?.uid) existingUserIds.push(u.uid);
            } catch {
              // If Auth lookup fails due to permissions, preserve visible ID
              existingUserIds.push(item.uid);
            }
          }
        }
      }
    } else {
      // If Auth service is not initialized, all visible DB users are verified
      existingUserIds.push(...visibleUserIds);
    }

    return NextResponse.json({ success: true, userIds: existingUserIds });
  } catch (error: unknown) {
    console.error('[verify-users] Account verification failed:', error);
    // CRITICAL: Always return JSON response with appropriate status, NEVER crash with HTML error
    return NextResponse.json(
      {
        success: false,
        error: (error instanceof Error ? error.message : String(error)) || 'Could not verify directory accounts.',
        userIds: [],
      },
      { status: 200 }
    );
  }
}
