import { NextResponse } from 'next/server';
import { initFirebaseAdmin } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

function clean(val: any): string {
  return typeof val === 'string' ? val.trim() : '';
}

/**
 * POST /api/auth/staff-repair
 * Auto-detects and repairs staff members whose Firebase Auth account was created
 * but whose branch mapping, user profile, or employee linkage is missing or broken.
 */
export async function POST(req: Request) {
  try {
    const admin = initFirebaseAdmin();
    if (!admin) {
      return NextResponse.json({ success: false, error: 'Firebase Admin unavailable' }, { status: 500 });
    }
    const { db, auth } = admin;

    const body = await req.json().catch(() => ({}));
    const email = clean(body.email).toLowerCase();
    const uidInput = clean(body.uid);
    const signupCode = clean(body.signupCode).toUpperCase();

    if (!email && !uidInput && !signupCode) {
      return NextResponse.json({ success: false, error: 'Email, UID, or signup code is required' }, { status: 400 });
    }

    // 1. Resolve Auth user
    let userRecord: any = null;
    if (uidInput) {
      try {
        userRecord = await auth.getUser(uidInput);
      } catch (_) {}
    }
    if (!userRecord && email) {
      try {
        userRecord = await auth.getUserByEmail(email);
      } catch (_) {}
    }

    const effectiveUid = userRecord?.uid || uidInput;
    const effectiveEmail = userRecord?.email?.toLowerCase() || email;

    if (!effectiveUid && !effectiveEmail) {
      return NextResponse.json({ success: false, error: 'No user account found matching provided credentials' }, { status: 404 });
    }

    // 2. Find matching employee dossier
    let matchedEmpDoc: any = null;

    // By UID
    if (effectiveUid) {
      const snap = await db.collection('employees').where('userId', '==', effectiveUid).limit(1).get();
      if (!snap.empty) matchedEmpDoc = snap.docs[0];
    }

    // By Email (userEmail, email, officialEmail, personalEmail)
    if (!matchedEmpDoc && effectiveEmail) {
      const fields = ['userEmail', 'email', 'officialEmail', 'personalEmail'];
      for (const field of fields) {
        const snap = await db.collection('employees').where(field, '==', effectiveEmail).limit(1).get();
        if (!snap.empty) {
          matchedEmpDoc = snap.docs[0];
          break;
        }
      }
    }

    // By Signup Code if provided
    if (!matchedEmpDoc && signupCode) {
      const snap = await db.collection('employees').where('signupCode', '==', signupCode).limit(1).get();
      if (!snap.empty) matchedEmpDoc = snap.docs[0];
    }

    // Fallback scan if needed
    if (!matchedEmpDoc && (effectiveEmail || signupCode)) {
      const allEmps = await db.collection('employees').limit(1500).get();
      matchedEmpDoc = allEmps.docs.find((d: any) => {
        const data = d.data();
        const dEmail = (data.userEmail || data.email || data.officialEmail || data.personalEmail || '').trim().toLowerCase();
        const dCode = (data.signupCode || data.employeeId || data.staffId || '').trim().toUpperCase();
        if (effectiveEmail && dEmail === effectiveEmail) return true;
        if (signupCode && dCode === signupCode) return true;
        return false;
      }) || null;
    }

    if (!matchedEmpDoc) {
      // Check if user already exists in the User Directory (users or teamMembers collection)
      let existingUserDoc: any = null;
      if (effectiveUid) {
        const uSnap = await db.collection('users').doc(effectiveUid).get();
        if (uSnap.exists) existingUserDoc = uSnap;
      }
      if (!existingUserDoc && effectiveEmail) {
        const uQuery = await db.collection('users').where('email', '==', effectiveEmail).limit(1).get();
        if (!uQuery.empty) existingUserDoc = uQuery.docs[0];
      }
      if (!existingUserDoc && effectiveUid) {
        const tmSnap = await db.collection('teamMembers').doc(effectiveUid).get();
        if (tmSnap.exists) existingUserDoc = tmSnap;
      }

      if (existingUserDoc) {
        const userData = existingUserDoc.data();
        const userStatus = String(userData.status || '').toLowerCase();
        if (userStatus === 'deleted' || userStatus === 'suspended') {
          return NextResponse.json({
            success: false,
            error: 'This staff account has been deactivated or suspended.',
          }, { status: 403 });
        }

        const fallbackStaffId = userData.employeeId || userData.staffId || userData.signupCode || (signupCode || `EMP-${effectiveUid.slice(0, 6).toUpperCase()}`);
        const fallbackBranchId = userData.branchId || 'default-branch';
        const fallbackBranchCode = userData.branchCode || (fallbackStaffId ? fallbackStaffId.replace(/\d+$/, '') : 'SGPC');
        const fallbackName = userData.name || userData.displayName || userRecord?.displayName || effectiveEmail.split('@')[0];
        const fallbackDesignation = userData.designation || userData.role || 'Staff Member';
        const nowIso = new Date().toISOString();

        const newEmpRef = db.collection('employees').doc(effectiveUid);
        const empPayload: any = {
          id: effectiveUid,
          userId: effectiveUid,
          userEmail: effectiveEmail,
          email: effectiveEmail,
          name: fallbackName,
          employeeId: fallbackStaffId,
          staffId: fallbackStaffId,
          signupCode: userData.signupCode || signupCode || fallbackStaffId,
          branchId: fallbackBranchId,
          branchCode: fallbackBranchCode,
          designation: fallbackDesignation,
          status: 'Active',
          hasUserAccount: true,
          signupStatus: 'Registered',
          verificationStatus: 'verified',
          assignedDuties: userData.assignedDuties || {
            canAccessDashboard: true,
            canAccessHelp: true,
            canAccessSettings: true,
            canViewLeaveHistory: true,
            canRequestStaffProfileUpdates: true,
          },
          createdAt: userData.createdAt || nowIso,
          updatedAt: nowIso,
        };

        await newEmpRef.set(empPayload, { merge: true });
        await db.collection('users').doc(effectiveUid).set({
          uid: effectiveUid,
          email: effectiveEmail,
          name: fallbackName,
          displayName: fallbackName,
          role: userData.role || 'user',
          status: 'active',
          branchId: fallbackBranchId,
          branchCode: fallbackBranchCode,
          employeeId: fallbackStaffId,
          linkedEmployeeDocId: effectiveUid,
          designation: fallbackDesignation,
          twoFactorEnabled: userData.twoFactorEnabled ?? true,
          updatedAt: nowIso,
        }, { merge: true });

        return NextResponse.json({
          success: true,
          message: 'Account successfully verified from User Directory and linked to staff dossier.',
          profile: {
            uid: effectiveUid,
            email: effectiveEmail,
            displayName: fallbackName,
            role: userData.role || 'user',
            branchId: fallbackBranchId,
            branchCode: fallbackBranchCode,
            designation: fallbackDesignation,
            twoFactorEnabled: userData.twoFactorEnabled ?? true,
          },
        });
      }

      return NextResponse.json({
        success: false,
        error: 'No SGPC employee record found matching this user. Please provide your authorized Staff Signup Code to complete branch linking.',
        needsSignupCode: true,
      }, { status: 404 });
    }

    const employeeId = matchedEmpDoc.id;
    const employeeData = matchedEmpDoc.data();
    const branchId = employeeData.branchId || '';
    const branchCode = employeeData.branchCode || (signupCode ? signupCode.replace(/\d+$/, '') : 'SGPC');
    const canonicalStaffId = employeeData.employeeId || employeeData.staffId || signupCode || employeeId;
    const cleanName = employeeData.name || userRecord?.displayName || effectiveEmail.split('@')[0];
    const cleanPhone = employeeData.phoneNumber || employeeData.phone || userRecord?.phoneNumber || '';
    const nowIso = new Date().toISOString();

    const isTeachingStaff = (d: string) => /teacher|faculty|lecturer|professor|principal|headmistress|instructor|academic/i.test(d || '');

    const defaultStaffDuties: Record<string, boolean> = {
      canAccessDashboard: true,
      canAccessHelp: true,
      canAccessSettings: true,
      canViewLeaveHistory: true,
      canRequestStaffProfileUpdates: true,
    };
    if (isTeachingStaff(employeeData.designation)) {
      Object.assign(defaultStaffDuties, {
        canManageTimetable: true,
        canManageDigitalDiary: true,
        canManageStudentAttendance: true,
        canManageAcademicPlanner: true,
        canManageELearning: true,
        canCreateBatchModules: true,
        canManageStudentRanking: true,
        canIssueIdCards: true,
        canIssueBusPasses: true,
        canIssueCertificates: true,
      });
    }

    const inheritedAssignedDuties = {
      ...defaultStaffDuties,
      ...(employeeData.assignedDuties || {}),
    };
    const inheritedPresetId = employeeData.assignedPresetId || 'general_staff';
    const inheritedGranular = employeeData.granularPermissions || null;

    // 3. Perform atomic repair
    await db.runTransaction(async (transaction: any) => {
      const empRef = db.collection('employees').doc(employeeId);
      const userRef = db.collection('users').doc(effectiveUid);
      const teamRef = db.collection('teamMembers').doc(effectiveUid);

      // Create / update users/{effectiveUid}
      const userProfilePayload: any = {
        uid: effectiveUid,
        email: effectiveEmail,
        name: cleanName,
        displayName: cleanName,
        role: 'user',
        status: 'active',
        twoFactorEnabled: true,
        branchId,
        branchCode,
        employeeId: canonicalStaffId,
        linkedEmployeeDocId: employeeId,
        signupCode: employeeData.signupCode || signupCode || '',
        designation: employeeData.designation || 'Staff Member',
        staffCategory: employeeData.staffCategory || employeeData.facultyType || (isTeachingStaff(employeeData.designation) ? 'Academic Faculty' : (employeeData.groupName || 'General Staff')),
        phone: cleanPhone || '',
        phoneNumber: cleanPhone || '',
        verificationStatus: 'verified',
        verificationRemarks: `Repaired and linked to official Dossier (${employeeData.name || employeeId})`,
        assignedDuties: inheritedAssignedDuties,
        assignedPresetId: inheritedPresetId,
        ...(inheritedGranular ? { granularPermissions: inheritedGranular } : {}),
        ...(employeeData.biometricId ? { biometricId: employeeData.biometricId } : {}),
        ...(employeeData.groupId ? { groupId: employeeData.groupId } : {}),
        ...(employeeData.groupName ? { groupName: employeeData.groupName } : {}),
        ...(employeeData.contractType ? { contractType: employeeData.contractType } : {}),
        updatedAt: nowIso,
      };

      transaction.set(userRef, userProfilePayload, { merge: true });

      // Create / update teamMembers/{effectiveUid}
      const teamPayload: any = {
        id: effectiveUid,
        name: cleanName,
        email: effectiveEmail,
        role: employeeData.designation || 'Staff',
        staffCategory: userProfilePayload.staffCategory,
        branchId,
        branchCode,
        employeeId: canonicalStaffId,
        linkedEmployeeDocId: employeeId,
        signupCode: userProfilePayload.signupCode,
        status: 'active',
        assignedDuties: inheritedAssignedDuties,
        assignedPresetId: inheritedPresetId,
        ...(inheritedGranular ? { granularPermissions: inheritedGranular } : {}),
        createdAt: nowIso,
      };

      transaction.set(teamRef, teamPayload, { merge: true });

      // Link to branch's team_members subcollection
      if (branchId) {
        const branchSubMemberRef = db.collection('users').doc(branchId).collection('team_members').doc(effectiveUid);
        transaction.set(branchSubMemberRef, teamPayload, { merge: true });
      }

      // Update employee dossier
      transaction.update(empRef, {
        userId: effectiveUid,
        userEmail: effectiveEmail,
        hasUserAccount: true,
        signupStatus: 'Registered',
        signupCodeConsumed: true,
        signupRedeemedAt: employeeData.signupRedeemedAt || nowIso,
        signupRedeemedBy: effectiveUid,
        verificationStatus: 'verified',
      });
    });

    return NextResponse.json({
      success: true,
      message: 'Account successfully linked to branch and staff dossier.',
      profile: {
        uid: effectiveUid,
        email: effectiveEmail,
        displayName: cleanName,
        role: 'user',
        branchId,
        branchCode,
        designation: employeeData.designation || 'Staff Member',
        twoFactorEnabled: true,
      },
    });
  } catch (error: unknown) {
    console.error('[Staff Repair API Error]:', error);
    return NextResponse.json({
      success: false,
      error: (error instanceof Error ? error.message : String(error)) || 'Failed to link account to branch.',
    }, { status: 500 });
  }
}
