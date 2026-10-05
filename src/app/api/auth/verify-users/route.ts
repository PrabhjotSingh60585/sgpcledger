import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import type { UserProfile } from '@/lib/types';

const normalize = (value?: string) => (value || '').trim().toLowerCase();

function branchMatches(requester: UserProfile, target: UserProfile) {
  const branchValues = new Set([
    normalize(requester.uid),
    normalize(requester.branchId),
    normalize(requester.branchCode),
    normalize(requester.email),
  ].filter(Boolean));
  return [normalize(target.branchId), normalize(target.branchCode)]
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

    const verifyUser = async (userId: string): Promise<string | null> => {
      const profileSnapshot = await db.collection('users').doc(userId).get();
      const profile = profileSnapshot.exists ? profileSnapshot.data() as UserProfile : null;
      let isVisibleToRequester = false;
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
          isVisibleToRequester = true;
        } else if (requester.isAdmin) {
          isVisibleToRequester = profile.adminId === requester.uid;
        } else if (requester.isBranch) {
          isVisibleToRequester =
            ((profile.role === 'user' || profile.role === 'staff') &&
              (branchMatches(requester.profile, profile) ||
                profile.createdBy === requester.uid ||
                isBranchTeamMember));
        }
      } else if (!profile && requester.isBranch && isBranchTeamMember) {
        // Legacy team_members entries may outlive their top-level Firestore profile.
        isVisibleToRequester = true;
      }

      if (!isVisibleToRequester) return null;
      try {
        await auth.getUser(userId);
        return userId;
      } catch (error: any) {
        if (error?.code !== 'auth/user-not-found') throw error;
        return null;
      }
    };

    const candidateUserIds = Array.from(new Set(userIds as string[]));
    for (let index = 0; index < candidateUserIds.length; index += 50) {
      const verifiedBatch = await Promise.all(candidateUserIds.slice(index, index + 50).map(verifyUser));
      existingUserIds.push(...verifiedBatch.filter((id): id is string => Boolean(id)));
    }

    return NextResponse.json({ success: true, userIds: existingUserIds });
  } catch (error) {
    console.error('[verify-users] Account verification failed:', error);
    return NextResponse.json({ success: false, error: 'Could not verify directory accounts.' }, { status: 500 });
  }
}
