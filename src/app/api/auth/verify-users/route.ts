import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import type { UserProfile } from '@/lib/types';

const normalize = (value?: string) => (value || '').trim().toLowerCase();

function branchMatches(requester: UserProfile, target: UserProfile, requesterUid: string) {
  const branchValues = new Set([
    normalize(requesterUid),
    normalize(requester.uid),
    normalize(requester.branchId),
    normalize(requester.branchCode),
    normalize(requester.email),
  ].filter(Boolean));
  return [
    normalize(target.branchId),
    normalize(target.branchCode),
    normalize(target.createdBy),
  ]
    .some((value) => value && branchValues.has(value));
}

export async function POST(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester) {
    return NextResponse.json({ success: false, error: 'Administrator authentication required.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const userIds: unknown = body?.userIds;
    if (
      !Array.isArray(userIds) ||
      userIds.length > 500 ||
      userIds.some((id) => typeof id !== 'string' || !id.trim())
    ) {
      return NextResponse.json({ success: false, error: 'Invalid account verification request.' }, { status: 400 });
    }

    const db = getAdminDb();
    const auth = getAdminAuth();
    const existingUserIds: string[] = [];
    const branchRoots = requester.isBranch
      ? Array.from(new Set([
          requester.uid,
          requester.profile.branchId,
          requester.profile.branchCode,
          requester.profile.email,
        ].filter((value): value is string => Boolean(value))))
      : [];

    const isVisibleToRequester = async (userId: string): Promise<boolean> => {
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
      }

      if (profile && profile.status !== 'deleted') {
        if (requester.isSuperAdmin) {
          isVisible = true;
        } else if (requester.isAdmin) {
          isVisible = profile.adminId === requester.uid;
        } else if (requester.isBranch) {
          isVisible =
            ((profile.role === 'user' || profile.role === 'staff') &&
              (branchMatches(requester.profile, profile, requester.uid) ||
                isBranchTeamMember));
        }
      } else if (!profile && requester.isBranch && isBranchTeamMember) {
        // Legacy team_members entries may outlive their top-level Firestore profile.
        isVisible = true;
      }

      return isVisible;
    };

    const candidateUserIds = Array.from(new Set(userIds as string[]))
      .filter((id) => id.length <= 128);

    // Check access before consulting Auth; one stale or malformed record must not
    // make verification fail for every otherwise-valid account in the directory.
    const visibleUserIds: string[] = [];
    for (let index = 0; index < candidateUserIds.length; index += 50) {
      const visibleBatch = await Promise.all(
        candidateUserIds.slice(index, index + 50).map(async (id) =>
          await isVisibleToRequester(id) ? id : null
        )
      );
      visibleUserIds.push(...visibleBatch.filter((id): id is string => Boolean(id)));
    }

    // Firebase Admin Auth supports bulk lookup for up to 100 identifiers. Avoid
    // dozens of concurrent getUser() requests, which can trigger Auth throttling.
    for (let index = 0; index < visibleUserIds.length; index += 100) {
      const identifiers = visibleUserIds.slice(index, index + 100).map((uid) => ({ uid }));
      const authUsers = await auth.getUsers(identifiers);
      existingUserIds.push(...authUsers.users.map((authUser) => authUser.uid));
    }

    return NextResponse.json({ success: true, userIds: existingUserIds });
  } catch (error) {
    console.error('[verify-users] Account verification failed:', error);
    return NextResponse.json({ success: false, error: 'Could not verify directory accounts.' }, { status: 500 });
  }
}
