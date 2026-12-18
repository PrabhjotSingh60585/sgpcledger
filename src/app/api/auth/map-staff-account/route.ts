import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import type { UserProfile, Employee } from '@/lib/types';

async function findEmployeeInRegistry(db: any, cleanCode: string) {
  // 1. Direct signupCode
  let snap = await db.collection('employees').where('signupCode', '==', cleanCode).limit(1).get();
  if (!snap.empty) return snap.docs[0];

  // 2. employeeId
  snap = await db.collection('employees').where('employeeId', '==', cleanCode).limit(1).get();
  if (!snap.empty) return snap.docs[0];

  // 3. staffId
  snap = await db.collection('employees').where('staffId', '==', cleanCode).limit(1).get();
  if (!snap.empty) return snap.docs[0];

  // 4. biometricId
  snap = await db.collection('employees').where('biometricId', '==', cleanCode).limit(1).get();
  if (!snap.empty) return snap.docs[0];

  return null;
}

/**
 * GET /api/auth/map-staff-account
 * Query Params:
 *  - action: 'unmapped-users' | 'verify-code'
 *  - code?: string (for verify-code)
 *  - userId?: string (for verify-code with user context)
 */
export async function GET(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester) {
    return NextResponse.json({ success: false, error: 'Administrative authorization required.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
  }

  const requesterBranch = (requester.profile.branchId || requester.profile.branchCode || requester.uid || '').toLowerCase();

  if (action === 'unmapped-users') {
    try {
      // Fetch users with role 'user' or 'staff'
      const usersSnap = await db.collection('users')
        .where('role', 'in', ['user', 'staff'])
        .get();

      const unmappedUsers: Array<{
        uid: string;
        name: string;
        displayName?: string;
        email: string;
        role: string;
        designation?: string;
        branchId?: string;
        branchCode?: string;
        createdAt?: string;
      }> = [];

      for (const doc of usersSnap.docs) {
        const u = doc.data() as UserProfile;
        
        // Branch permission boundary: branch managers can only map their own branch staff
        if (requester.isBranch && !requester.isAdmin && !requester.isSuperAdmin) {
          const userBranch = (u.branchId || u.branchCode || u.createdBy || '').toLowerCase();
          if (userBranch !== requesterBranch) {
            continue;
          }
        }

        // An account is unmapped if it has no linkedEmployeeDocId and no valid employee link
        const isLinked = Boolean(u.linkedEmployeeDocId && u.linkedEmployeeDocId.trim());
        if (!isLinked) {
          unmappedUsers.push({
            uid: u.uid || doc.id,
            name: u.displayName || u.name || u.email || 'Unnamed User',
            displayName: u.displayName || u.name,
            email: u.email || '',
            role: u.role || 'user',
            designation: u.designation || 'Staff',
            branchId: u.branchId,
            branchCode: u.branchCode,
            createdAt: (u as any).createdAt || (u as any).updatedAt || '',
          });
        }
      }

      return NextResponse.json({
        success: true,
        unmappedUsers,
        total: unmappedUsers.length,
      });
    } catch (err: unknown) {
      return NextResponse.json({ success: false, error: (err instanceof Error ? err.message : String(err)) || 'Could not fetch unmapped users.' }, { status: 500 });
    }
  }

  if (action === 'verify-code') {
    const rawCode = searchParams.get('code');
    const targetUserId = searchParams.get('userId');

    if (!rawCode || !rawCode.trim()) {
      return NextResponse.json({ success: false, error: 'Staff unique code is required.' }, { status: 400 });
    }

    const cleanCode = rawCode.trim().toUpperCase();

    try {
      // Find employee by signupCode or staffId
      const empDoc = await findEmployeeInRegistry(db, cleanCode);

      if (!empDoc) {
        return NextResponse.json(
          { success: false, error: `Signup code "${cleanCode}" was not found in the Staff Dossier registry.` },
          { status: 404 }
        );
      }

      const empData = empDoc.data() as Employee;
      const empBranch = (empData.branchId || empData.branchCode || '').toLowerCase();

      // Branch check: branch managers can only link staff in their branch
      if (requester.isBranch && !requester.isAdmin && !requester.isSuperAdmin) {
        if (empBranch !== requesterBranch) {
          return NextResponse.json(
            { success: false, error: 'This staff code belongs to another branch. You can only map staff from your own branch.' },
            { status: 403 }
          );
        }
      }

      // Check if employee already linked to another active account
      if (empData.userId && empData.userId !== targetUserId) {
        const existingLinkedUser = await db.collection('users').doc(empData.userId).get();
        if (existingLinkedUser.exists && existingLinkedUser.data()?.status !== 'deleted') {
          const linkedUserData = existingLinkedUser.data() as UserProfile;
          return NextResponse.json(
            {
              success: false,
              error: `Staff code "${cleanCode}" is already linked to account ${linkedUserData.email || linkedUserData.displayName || empData.userId}.`,
              alreadyLinkedToUserId: empData.userId,
            },
            { status: 409 }
          );
        }
      }

      return NextResponse.json({
        success: true,
        code: cleanCode,
        employee: {
          id: empDoc.id,
          name: empData.name,
          designation: empData.designation,
          branchId: empData.branchId,
          branchCode: empData.branchCode,
          employeeId: empData.employeeId || empDoc.id,
          status: empData.status,
          signupCode: empData.signupCode,
          officialEmail: empData.officialEmail || empData.email,
          phone: empData.phoneNumber || empData.phone,
        },
      });
    } catch (err: unknown) {
      return NextResponse.json({ success: false, error: (err instanceof Error ? err.message : String(err)) || 'Verification failed.' }, { status: 500 });
    }
  }

  return NextResponse.json({ success: false, error: 'Invalid action parameter.' }, { status: 400 });
}

/**
 * POST /api/auth/map-staff-account
 * Body: { userId: string, signupCode: string }
 * 
 * Performs verified atomic mapping of an existing registered staff user account to their
 * official Staff Dossier record using the unique branch-prefixed signup code.
 */
export async function POST(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester) {
    return NextResponse.json({ success: false, error: 'Administrative authorization required.' }, { status: 401 });
  }

  // Staff members cannot map accounts or modify links
  if (!requester.isSuperAdmin && !requester.isAdmin && !requester.isBranch) {
    return NextResponse.json({ success: false, error: 'Unauthorized to perform staff account mapping.' }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON request payload.' }, { status: 400 });
  }

  const { userId, signupCode } = body;

  if (!userId || typeof userId !== 'string' || !userId.trim()) {
    return NextResponse.json({ success: false, error: 'User ID is required.' }, { status: 400 });
  }

  if (!signupCode || typeof signupCode !== 'string' || !signupCode.trim()) {
    return NextResponse.json({ success: false, error: 'Staff unique signup code is required (e.g. BAS01).' }, { status: 400 });
  }

  const cleanUserId = userId.trim();
  const cleanCode = signupCode.trim().toUpperCase();
  const nowIso = new Date().toISOString();
  const requesterBranch = (requester.profile.branchId || requester.profile.branchCode || requester.uid || '').toLowerCase();

  try {
    const result = await db.runTransaction(async (transaction) => {
      // 1. Fetch target User
      const userRef = db.collection('users').doc(cleanUserId);
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists) {
        throw new Error(`Login account with ID "${cleanUserId}" was not found.`);
      }
      const userData = userSnap.data() as UserProfile;

      // Ensure user is not an Admin or Super Admin
      const targetRole = (userData.role || '').toLowerCase();
      if (['superadmin', 'super-admin', 'admin', 'executive'].includes(targetRole)) {
        throw new Error('Administrative accounts cannot be mapped to staff roster records.');
      }

      // Branch authorization check
      if (requester.isBranch && !requester.isAdmin && !requester.isSuperAdmin) {
        const userBranch = (userData.branchId || userData.branchCode || userData.createdBy || '').toLowerCase();
        if (userBranch && userBranch !== requesterBranch) {
          throw new Error('You can only map staff accounts belonging to your branch.');
        }
      }

      // 2. Fetch Employee by signupCode or Staff ID
      const empDoc = await findEmployeeInRegistry(db, cleanCode);

      if (!empDoc) {
        throw new Error(`Staff signup code "${cleanCode}" was not found in Staff Dossier records.`);
      }

      const empRef = empDoc.ref;
      const latestEmp = empDoc.data() as Employee;
      const empBranch = (latestEmp.branchId || latestEmp.branchCode || '').toLowerCase();

      // Branch authorization check on employee
      if (requester.isBranch && !requester.isAdmin && !requester.isSuperAdmin) {
        if (empBranch !== requesterBranch) {
          throw new Error('Staff record identified by this code belongs to another branch.');
        }
      }

      // Check if employee is already linked to another active account
      if (latestEmp.userId && latestEmp.userId !== cleanUserId) {
        const priorUser = await db.collection('users').doc(latestEmp.userId).get();
        if (priorUser.exists && priorUser.data()?.status !== 'deleted') {
          throw new Error(`Staff code "${cleanCode}" is already linked to another active account (${priorUser.data()?.email || latestEmp.userId}).`);
        }
      }

      const canonicalStaffId = latestEmp.employeeId || latestEmp.staffId || cleanCode;
      const branchId = latestEmp.branchId || userData.branchId || '';
      const branchCode = latestEmp.branchCode || cleanCode.replace(/\d+$/, '');

      // Inherit permissions configured on the staff record
      const inheritedAssignedDuties = latestEmp.assignedDuties || userData.assignedDuties || {};
      const inheritedPresetId = latestEmp.assignedPresetId || userData.assignedPresetId || null;
      const inheritedGranular = latestEmp.granularPermissions || userData.granularPermissions || null;

      // 3. Update Employee record
      transaction.update(empRef, {
        userId: cleanUserId,
        userEmail: userData.email || null,
        hasUserAccount: true,
        signupStatus: 'Registered',
        signupRedeemedAt: latestEmp.signupRedeemedAt || nowIso,
        signupRedeemedBy: cleanUserId,
        verificationStatus: 'verified',
        verificationRemarks: `Mapped via Unique Code (${cleanCode}) by ${requester.authEmail || requester.profile.email} on ${nowIso}`,
      });

      // 4. Update User record
      const userUpdatePayload: Record<string, any> = {
        linkedEmployeeDocId: empDoc.id,
        employeeId: canonicalStaffId,
        signupCode: cleanCode,
        signupRedeemedAt: nowIso,
        branchId,
        branchCode,
        designation: latestEmp.designation || userData.designation || 'Staff Member',
        role: 'user',
        verificationStatus: 'verified',
        verificationRemarks: `Linked to Staff Dossier (${latestEmp.name || 'Staff'}) using code ${cleanCode}`,
        assignedDuties: inheritedAssignedDuties,
        assignedPresetId: inheritedPresetId,
        ...(inheritedGranular ? { granularPermissions: inheritedGranular } : {}),
        updatedAt: nowIso,
      };
      transaction.update(userRef, userUpdatePayload);

      // 5. Update teamMembers record if exists
      const teamRef = db.collection('teamMembers').doc(cleanUserId);
      const teamSnap = await transaction.get(teamRef);
      if (teamSnap.exists) {
        transaction.update(teamRef, userUpdatePayload);
      } else {
        transaction.set(teamRef, {
          id: cleanUserId,
          name: userData.displayName || userData.name || latestEmp.name,
          email: userData.email,
          role: latestEmp.designation || 'Staff',
          status: 'active',
          ...userUpdatePayload,
          createdAt: nowIso,
        }, { merge: true });
      }

      return {
        staffName: latestEmp.name,
        designation: latestEmp.designation,
        employeeId: empDoc.id,
        canonicalStaffId,
        branchId,
        userEmail: userData.email,
      };
    });

    // 6. Record immutable Audit Log
    void db.collection('audit_logs').add({
      userId: requester.uid,
      userEmail: requester.authEmail || requester.profile.email,
      role: requester.profile.role,
      branchId: requester.profile.branchId || null,
      action: 'MAP_EXISTING_STAFF_ACCOUNT',
      resource: 'staff_dossier_mapping',
      resourceId: cleanCode,
      success: true,
      details: {
        targetUserId: cleanUserId,
        targetEmail: result.userEmail,
        staffName: result.staffName,
        designation: result.designation,
        employeeDocId: result.employeeId,
        canonicalStaffId: result.canonicalStaffId,
        signupCode: cleanCode,
      },
      timestamp: new Date(),
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `Account "${result.userEmail}" has been successfully mapped to ${result.staffName} (${result.canonicalStaffId}).`,
      mapping: result,
    });
  } catch (err: unknown) {
    console.error('[Map Staff Account API Error]:', err);
    return NextResponse.json(
      { success: false, error: (err instanceof Error ? err.message : String(err)) || 'Failed to map staff account.' },
      { status: 500 }
    );
  }
}
