import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import type { TeamMember } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester?.isBranch) {
    return NextResponse.json({ success: false, error: 'Branch manager authentication required.' }, { status: 403 });
  }
  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    }
    const branchRoots = Array.from(new Set([
      requester.uid,
      requester.profile.branchId,
      requester.profile.branchCode,
      requester.profile.email,
      '9J5wrijG9iYYXnFaEzzelHvexcU2',
    ].filter((value): value is string => Boolean(value))));
    const snapshots = await Promise.all(
      branchRoots.map((branchRoot) =>
        db.collection('users').doc(branchRoot).collection('team_members').get()
      )
    );
    const members = new Map<string, TeamMember>();

    for (const snapshot of snapshots) {
      for (const document of snapshot.docs) {
        const member = document.data() as TeamMember;
        if (member.status === 'deleted' || member.inviteStatus === 'revoked') continue;
        members.set(document.id, { ...member, id: document.id });
      }
    }

    return NextResponse.json({ success: true, members: Array.from(members.values()) });
  } catch (error) {
    console.error('[branch-team-members] Could not load branch team members:', error);
    return NextResponse.json({ success: false, error: 'Could not load branch staff records.' }, { status: 500 });
  }
}
