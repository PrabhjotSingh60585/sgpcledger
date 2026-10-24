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
      requester.profile.uid,
      requester.profile.branchId,
      requester.profile.branchCode,
      requester.profile.email,
      requester.authEmail,
    ].map((value) => String(value || '').trim()).filter(Boolean)));
    const normalizedRoots = new Set(branchRoots.map((value) => value.toLowerCase()));
    const snapshots = await Promise.all(
      branchRoots.map((branchRoot) =>
        db.collection('users').doc(branchRoot).collection('team_members').get()
      )
    );
    const members = new Map<string, TeamMember>();

    const addMember = (id: string, raw: Record<string, any>, sourceRole?: string) => {
      // Signup/onboarding has used several equivalent attribution fields over time.
      // Treat the branch's inviter/creator and assigned branch identifiers as valid
      // membership links, but never include records with no matching branch link.
      const memberBranchValues = [
        raw.branchId,
        raw.branchCode,
        raw.createdBy,
        raw.invitedBy,
        raw.inviterId,
        raw.branchSignupCode,
        raw.signupBranchCode,
      ]
        .map((value) => String(value || '').trim().toLowerCase())
        .filter(Boolean);
      const createdByThisBranch = [
        raw.createdBy,
        raw.invitedBy,
        raw.inviterId,
      ].some((value) => Boolean(value && normalizedRoots.has(String(value).trim().toLowerCase())));
      const belongsToBranch = memberBranchValues.some((value) => normalizedRoots.has(value));
      const explicitSystemRole = String(sourceRole || raw.systemRole || raw.accountRole || '').trim().toLowerCase();
      const role = explicitSystemRole || 'user';
      if (!belongsToBranch && !createdByThisBranch) return;
      // Top-level teamMembers records historically store the staff designation in
      // `role` (for example "Teacher"), not the account's system role. Only enforce
      // the system-role filter when an actual account role is available.
      if (explicitSystemRole && role !== 'user' && role !== 'staff') return;
      if (raw.status === 'deleted' || raw.status === 'suspended' || raw.status === 'inactive' ||
          raw.inviteStatus === 'revoked') return;
      members.set(id, {
        ...raw,
        id,
        systemRole: role,
        branchId: raw.branchId || requester.profile.branchId || requester.uid,
      } as TeamMember);
    };

    // Legacy nested branch records.
    for (const snapshot of snapshots) {
      for (const document of snapshot.docs) {
        addMember(document.id, document.data() as Record<string, any>);
      }
    }

    // Current onboarding writes a top-level teamMembers/{uid} record. Read it too,
    // but include only records explicitly scoped to this branch.
    const legacyQueries = await Promise.all([
      ...branchRoots.map((root) => db.collection('teamMembers').where('branchId', '==', root).limit(500).get()),
      ...branchRoots.map((root) => db.collection('teamMembers').where('branchCode', '==', root).limit(500).get()),
      ...branchRoots.map((root) => db.collection('teamMembers').where('createdBy', '==', root).limit(1000).get()),
      ...branchRoots.map((root) => db.collection('teamMembers').where('invitedBy', '==', root).limit(1000).get()),
    ]);
    for (const snapshot of legacyQueries) {
      for (const document of snapshot.docs) {
        addMember(document.id, document.data() as Record<string, any>);
      }
    }

    // Also include account profiles created/invited by this branch, or explicitly
    // assigned to one of its identifiers. This covers signup-code accounts and
    // accounts that predate team-member syncing.
    const profileQueries = await Promise.all([
      ...branchRoots.map((root) => db.collection('users').where('branchId', '==', root).limit(500).get()),
      ...branchRoots.map((root) => db.collection('users').where('branchCode', '==', root).limit(500).get()),
      ...branchRoots.map((root) => db.collection('users').where('createdBy', '==', root).limit(1000).get()),
      ...branchRoots.map((root) => db.collection('users').where('invitedBy', '==', root).limit(1000).get()),
      ...branchRoots.map((root) => db.collection('users').where('inviterId', '==', root).limit(1000).get()),
    ]);
    for (const snapshot of profileQueries) {
      for (const document of snapshot.docs) {
        addMember(document.id, document.data() as Record<string, any>, document.data().role);
      }
    }

    return NextResponse.json({ success: true, members: Array.from(members.values()) });
  } catch (error) {
    console.error('[branch-team-members] Could not load branch team members:', error);
    return NextResponse.json({ success: false, error: 'Could not load branch staff records.' }, { status: 500 });
  }
}
