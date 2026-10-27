import { NextResponse } from 'next/server';
import { getAdminDb, getAdminAuth } from '@/lib/firebase-admin';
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

    const addMember = (id: string, raw: Record<string, any>, sourceRole?: string, trustedNestedMembership = false) => {
      // Signup/onboarding has used several equivalent attribution fields over time.
      // Treat the branch's inviter/creator and assigned branch identifiers as valid
      // membership links, but never include records with no matching branch link.
      const signupCodePrefix = String(raw.signupCode || '').trim().replace(/\d+$/, '').toLowerCase();
      const memberBranchValues = [
        raw.branchId,
        raw.branchCode,
        raw.createdBy,
        raw.invitedBy,
        raw.inviterId,
        raw.branchSignupCode,
        raw.signupBranchCode,
        signupCodePrefix,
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
      // A document inside users/{branchRoot}/team_members is already branch-scoped by
      // its Firestore path. Legacy signup-code records often omit branchId/createdBy,
      // so requiring duplicate attribution fields incorrectly hides valid accounts.
      if (!trustedNestedMembership && !belongsToBranch && !createdByThisBranch) return;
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
        addMember(document.id, document.data() as Record<string, any>, undefined, true);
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

    // Final recovery source: the Staff Dossier is the canonical record for signup-code
    // registration. If a previous deployment wrote the employee link but the user/team
    // directory sync was missed, discover linked employees scoped to this branch and
    // hydrate their current user profiles into the directory response.
    const employeeQueries = await Promise.all([
      ...branchRoots.map((root) => db.collection('employees').where('branchId', '==', root).limit(1000).get()),
      ...branchRoots.map((root) => db.collection('employees').where('branchCode', '==', root).limit(1000).get()),
    ]);
    const linkedEmployees = new Map<string, Record<string, any>>();
    for (const snapshot of employeeQueries) {
      for (const document of snapshot.docs) {
        const employee: Record<string, any> = { ...(document.data() as Record<string, any>), id: document.id };
        if (
          String(employee.signupStatus || '').toLowerCase() === 'inactive' ||
          String(employee.status || '').toLowerCase() === 'inactive' ||
          String(employee.status || '').toLowerCase() === 'deleted'
        ) continue;
        const employeeEmail = String(
          employee.userEmail || employee.officialEmail || employee.personalEmail || employee.email || employee.emailAddress || ''
        ).trim().toLowerCase();
        const linkedUid = String(employee.userId || employee.uid || '').trim();
        const key = linkedUid || employeeEmail;
        if (key) linkedEmployees.set(key, employee);
      }
    }

    // Some historical signup-code registrations exist in Firebase Authentication
    // but their Firestore users/teamMembers sync was missed. Resolve the Auth UID
    // from the employee dossier email, then synthesize a directory row from that
    // branch-scoped dossier rather than silently omitting the staff member.
    for (const employee of linkedEmployees.values()) {
      let uid = String(employee.userId || '').trim();
      const employeeEmail = String(
        employee.userEmail || employee.officialEmail || employee.personalEmail || employee.email || employee.emailAddress || ''
      ).trim().toLowerCase();
      if (!uid && employeeEmail) {
        try {
          const adminAuth = getAdminAuth();
          if (!adminAuth) continue;
          const authRecord = await adminAuth.getUserByEmail(employeeEmail);
          uid = authRecord.uid;
        } catch {
          // No Auth identity exists for this dossier yet; don't create a fake account.
          continue;
        }
      }
      if (!uid) continue;

      const userDoc = await db.collection('users').doc(uid).get();
      const profile = userDoc.exists ? (userDoc.data() as Record<string, any>) : {};
      const name = String(profile.name || profile.displayName || employee.name || employee.fullName || employee.staffName || employeeEmail || uid);
      addMember(uid, {
        ...employee,
        ...profile,
        id: uid,
        uid,
        name,
        displayName: profile.displayName || name,
        email: profile.email || employeeEmail || undefined,
        role: profile.role || 'user',
        systemRole: profile.role || 'user',
        designation: profile.designation || employee.designation || employee.role || 'Staff',
        employeeId: profile.employeeId || employee.staffId || employee.employeeId || employee.id,
        linkedEmployeeDocId: profile.linkedEmployeeDocId || employee.id,
        signupCode: profile.signupCode || employee.signupCode || employee.staffSignupCode || '',
        branchId: profile.branchId || employee.branchId || requester.profile.branchId || requester.uid,
        branchCode: profile.branchCode || employee.branchCode || requester.profile.branchCode,
        status: profile.status || employee.status || 'active',
      }, profile.role || 'user', true);
    }

    return NextResponse.json({ success: true, members: Array.from(members.values()) });
  } catch (error) {
    console.error('[branch-team-members] Could not load branch team members:', error);
    return NextResponse.json({ success: false, error: 'Could not load branch staff records.' }, { status: 500 });
  }
}
