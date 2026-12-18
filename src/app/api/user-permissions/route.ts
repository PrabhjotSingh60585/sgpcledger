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
  // Portal permission governance is scoped by controller:
  // Developer -> Secretary Education / Assistant Director;
  // Admin -> Head Office / Branch / Principal;
  // Branch -> Staff / Students. No controller may edit outside its tier.

  try {
    const body = await req.json();
    const { userId, featureId, visible, updates: batchUpdates, assignedDuties, assignedPresetId, granularPermissions, branchBoundaryUpdates, targetBranchId } = body;

    // Handle Admin or Super Admin updating Branch Boundaries
    if (branchBoundaryUpdates && typeof branchBoundaryUpdates === 'object' && targetBranchId) {
      if (!requester.isAdmin && !requester.isSuperAdmin) {
        return NextResponse.json({ success: false, error: 'Administrator clearance required to configure Branch Permission Boundaries.' }, { status: 403 });
      }

      const db = getAdminDb();
      if (!db) {
        return NextResponse.json({ success: false, error: 'Database connection unavailable.' }, { status: 500 });
      }
      const directBranch = await db.collection('users').doc(targetBranchId).get();
      let branchProfile: any = directBranch.exists ? directBranch.data() : null;
      if (!branchProfile) {
        const branchQueries = await Promise.all([
          db.collection('users').where('branchId', '==', targetBranchId).limit(1).get(),
          db.collection('users').where('branchCode', '==', targetBranchId).limit(1).get(),
          db.collection('users').where('email', '==', targetBranchId).limit(1).get(),
        ]);
        const matchingBranch = branchQueries.find((query) => !query.empty)?.docs[0];
        branchProfile = matchingBranch?.data() || null;
      }
      const branchRole = String(branchProfile?.role || '').toLowerCase();
      if (!branchProfile || (branchRole !== 'branch' && branchRole !== 'branch_manager')) {
        return NextResponse.json({ success: false, error: 'The selected account is not a registered Branch account.' }, { status: 404 });
      }
      const boundariesDocRef = db.collection('system_settings').doc('branch_permission_boundaries');
      const snap = await boundariesDocRef.get();
      const current = snap.exists ? (snap.data() as Record<string, unknown>) : {};

      // Store the ceiling under every identifier used by branch profiles. Older
      // records may carry only branchUid/branchCode while newer records use uid.
      const boundaryKeys = new Set([
        targetBranchId,
        branchProfile.id,
        branchProfile.uid,
        branchProfile.branchId,
        branchProfile.branchUid,
        branchProfile.branchCode,
        branchProfile.email,
      ].filter((key): key is string => typeof key === 'string' && Boolean(key.trim())));
      boundaryKeys.forEach((key) => {
        current[key.trim()] = branchBoundaryUpdates;
        current[key.trim().toLowerCase()] = branchBoundaryUpdates;
      });
      await boundariesDocRef.set(current, { merge: true });

      // Audit Log for Admin -> Branch boundary update
      const auditLogRef = db.collection('audit_logs').doc();
      await auditLogRef.set({
        id: auditLogRef.id,
        timestamp: new Date().toISOString(),
        action: 'BRANCH_PERMISSION_CHANGED',
        performedBy: requester.uid,
        performerEmail: requester.authEmail || requester.profile.email,
        performerRole: requester.profile.role,
        targetBranchId,
        details: {
          boundaryCount: Object.keys(branchBoundaryUpdates).length,
        },
      });

      return NextResponse.json({ success: true, message: 'Branch permission boundaries saved successfully.' });
    }

    if (typeof userId !== 'string' || !userId) {
      return NextResponse.json({ success: false, error: 'Invalid user ID.' }, { status: 400 });
    }

    // Determine normalized map of updates: Record<featureId, boolean>
    const normalizedUpdates: Record<string, boolean> = {};
    if (batchUpdates && typeof batchUpdates === 'object') {
      for (const [fId, vis] of Object.entries(batchUpdates)) {
        const [slideId, actionId, ...extraParts] = fId.split('__');
        const isSlideAction = extraParts.length === 0 && SLIDE_IDS.has(slideId) && ['print', 'submit'].includes(actionId);
        if ((SLIDE_IDS.has(fId) || isSlideAction) && typeof vis === 'boolean') {
          normalizedUpdates[fId] = vis;
        }
      }
    } else if (typeof featureId === 'string' && typeof visible === 'boolean') {
      if (SLIDE_IDS.has(featureId)) {
        normalizedUpdates[featureId] = visible;
      }
    }

    const hasDutyUpdates = assignedDuties && typeof assignedDuties === 'object';
    const hasPresetUpdate = typeof assignedPresetId === 'string' || assignedPresetId === null;
    const hasGranularUpdates = granularPermissions && typeof granularPermissions === 'object';
    const hasSlideUpdates = Object.keys(normalizedUpdates).length > 0;

    if (!hasSlideUpdates && !hasDutyUpdates && !hasPresetUpdate && !hasGranularUpdates) {
      return NextResponse.json({ success: false, error: 'No valid permission, duty, or granular updates provided.' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database connection unavailable.' }, { status: 500 });
    }
    const targetSnapshot = await db.collection('users').doc(userId).get();
    let target = targetSnapshot.exists ? targetSnapshot.data() as UserProfile : null;
    let matchingEmpDoc: FirebaseFirestore.DocumentSnapshot | null = null;

    // If target user profile wasn't found directly by userId, check employees collection
    // (e.g. if Branch is configuring permissions for a Staff Dossier record before or by employeeId)
    if (!target) {
      const empDirectDoc = await db.collection('employees').doc(userId).get();
      if (empDirectDoc.exists) {
        matchingEmpDoc = empDirectDoc;
      } else {
        const empQuery = await db.collection('employees').where('employeeId', '==', userId).limit(1).get();
        if (!empQuery.empty) {
          matchingEmpDoc = empQuery.docs[0];
        } else {
          const empUserIdQuery = await db.collection('employees').where('userId', '==', userId).limit(1).get();
          if (!empUserIdQuery.empty) {
            matchingEmpDoc = empUserIdQuery.docs[0];
          }
        }
      }

      if (matchingEmpDoc && matchingEmpDoc.exists) {
        const empData = matchingEmpDoc.data()!;
        if (empData.userId) {
          const linkedUserDoc = await db.collection('users').doc(empData.userId).get();
          if (linkedUserDoc.exists) {
            target = linkedUserDoc.data() as UserProfile;
          }
        }
        if (!target) {
          // Construct synthetic target from employee record
          target = {
            uid: empData.userId || matchingEmpDoc.id,
            id: matchingEmpDoc.id,
            displayName: empData.name,
            name: empData.name,
            email: empData.email || empData.officialEmail,
            role: 'user',
            designation: empData.designation,
            branchId: empData.branchId,
            branchCode: empData.branchCode,
            employeeId: empData.employeeId,
            status: empData.status === 'Inactive' ? 'suspended' : 'active',
          } as UserProfile;
        }
      }
    } else {
      // Find linked employee document if any
      const empDocId = (target as any).linkedEmployeeDocId || target.employeeId;
      if (empDocId) {
        const directEmp = await db.collection('employees').doc(empDocId).get();
        if (directEmp.exists) {
          matchingEmpDoc = directEmp;
        }
      }
      if (!matchingEmpDoc) {
        const byUid = await db.collection('employees').where('userId', '==', userId).limit(1).get();
        if (!byUid.empty) {
          matchingEmpDoc = byUid.docs[0];
        } else if (target.employeeId) {
          const byEmpId = await db.collection('employees').where('employeeId', '==', target.employeeId).limit(1).get();
          if (!byEmpId.empty) {
            matchingEmpDoc = byEmpId.docs[0];
          }
        }
      }
    }

    let allowed = false;

    const requestedTargetRole = String(target?.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const requesterRole = String(requester.profile.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const isBranchController = requester.isBranch || requesterRole === 'principal';

    if (['superadmin', 'super-admin'].includes(requestedTargetRole)) {
      return NextResponse.json({ success: false, error: 'Super Admin accounts cannot be modified through portal permissions.' }, { status: 403 });
    }
    if (['executive', 'secretary_education', 'assistant_director'].includes(requestedTargetRole) && !requester.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only Developer / Super Admin can control Secretary Education and Assistant Director portal permissions.' }, { status: 403 });
    }
    if (requestedTargetRole === 'head_office' && !requester.isAdmin && !requester.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only Admin / Super Admin can control Head Office portal permissions.' }, { status: 403 });
    }
    if (['branch', 'branch_manager', 'principal'].includes(requestedTargetRole) && !requester.isAdmin && !requester.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only Admin / Super Admin can control Branch and Principal portal permissions.' }, { status: 403 });
    }
    if (['user', 'staff', 'student'].includes(requestedTargetRole) && !isBranchController && !requester.isAdmin && !requester.isSuperAdmin) {
      return NextResponse.json({ success: false, error: 'Only the assigned Branch, Admin, or Super Admin can control Staff and Student portal permissions.' }, { status: 403 });
    }

    // Staff cannot modify their own permissions or duties
    if (requester.uid === userId) {
      return NextResponse.json({ success: false, error: 'Staff members cannot grant or modify their own permissions.' }, { status: 403 });
    }

    const branchRoots = Array.from(new Set([
      requester.uid,
      requester.profile.uid,
      requester.profile.branchId,
      requester.profile.branchCode,
      requester.profile.email,
      requester.authEmail,
    ].filter((value): value is string => Boolean(value))));

    if (requester.isSuperAdmin) {
      allowed = true; // Super Admin has supreme root authority across all portals and roles
    } else if (requester.isAdmin) {
      allowed = ['head_office', 'branch', 'branch_manager', 'principal', 'user', 'staff'].includes(requestedTargetRole);
    } else if (isBranchController) {
      // Branch team records live in two places: the per-branch subcollection and
      // the legacy top-level teamMembers collection (written by create-user and
      // the provisioning fallback). Both must be checked for branch scope.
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
      const isPrivilegedTarget = ['admin', 'branch', 'branch_manager', 'principal', 'head_office', 'executive', 'secretary_education', 'assistant_director', 'superadmin', 'super-admin']
        .includes(requestedTargetRole);

      if (!isPrivilegedTarget) {
        if (!target) {
          // Legacy branch team records can exist without a top-level user profile.
          allowed = isTeamMember;
        } else if (target.role === 'student') {
          // Student portal accounts are linked to the student record at first successful login.
          // Match the persisted branch identifiers before allowing a Branch to change access.
          const linkedStudentId = String((target as any).studentId || '');
          const linkedStudentSnap = linkedStudentId
            ? await db.collection('students').doc(linkedStudentId).get()
            : null;
          const linkedStudent = linkedStudentSnap?.exists ? linkedStudentSnap.data() || {} : {};
          const studentBranchValues = [
            target.branchId, target.branchCode,
            linkedStudent.branchId, linkedStudent.branchCode, linkedStudent.branchUid,
          ].filter(Boolean).map((value: unknown) => String(value).toLowerCase());
          allowed = studentBranchValues.some((value: string) => normalizedRoots.has(value));
        } else {
          // Employee dossier check: does employee document belong to this branch?
          const empData = matchingEmpDoc?.exists ? matchingEmpDoc.data() : null;
          const empBelongsToBranch = Boolean(empData) &&
            [empData?.branchId, empData?.branchCode, empData?.branchUid, empData?.createdBy]
              .filter(Boolean)
              .some((b) => normalizedRoots.has(String(b).toLowerCase()));

          // Direct target profile check: does target user profile belong to this branch?
          const targetBranchValues = target ? [
            target.branchId,
            target.branchCode,
            (target as any).branchUid,
            target.createdBy,
            (target as any).adminId,
            (target as any).branch,
          ].filter(Boolean).map((v) => String(v).toLowerCase()) : [];
          const targetDirectlyBelongs = targetBranchValues.some((v) => normalizedRoots.has(v));

          // Body branch attribution check: does caller provide branchId belonging to this branch?
          const reqBranchId = String(body.branchId || body.targetBranchId || '').trim().toLowerCase();
          const bodyBelongsToBranch = reqBranchId ? normalizedRoots.has(reqBranchId) : false;

          allowed = isTeamMember ||
            targetDirectlyBelongs ||
            (target ? isBranchOwnerOfUser(requester, target) : false) ||
            Boolean(empBelongsToBranch) ||
            (bodyBelongsToBranch && isTeamMember);
        }
      }
    }

    if (!allowed) {
      if (!target && !matchingEmpDoc) {
        return NextResponse.json({ success: false, error: 'Staff account was not found in your branch.' }, { status: 404 });
      }
      return NextResponse.json({ success: false, error: 'You are not authorized to configure permissions for this account.' }, { status: 403 });
    }

    // Prepare profile & team member updates with guaranteed branch attribution
    const recordUpdates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    // Stamping branch attribution for own staff
    if (isBranchController) {
      const empData = matchingEmpDoc?.exists ? matchingEmpDoc.data() : null;
      const branchIdToAttribute = target?.branchId ||
        empData?.branchId ||
        body.branchId ||
        body.targetBranchId ||
        requester.profile.branchId ||
        requester.profile.branchCode ||
        requester.uid;

      const branchCodeToAttribute = target?.branchCode ||
        empData?.branchCode ||
        requester.profile.branchCode;

      if (branchIdToAttribute) {
        recordUpdates.branchId = branchIdToAttribute;
      }
      if (branchCodeToAttribute) {
        recordUpdates.branchCode = branchCodeToAttribute;
      }
    }
    if (hasDutyUpdates) {
      recordUpdates.assignedDuties = assignedDuties;
    }
    if (hasPresetUpdate) {
      recordUpdates.assignedPresetId = assignedPresetId || null;
    }
    if (hasGranularUpdates) {
      // 1. Fetch the Admin ceiling for branch-scoped controllers.
      const { getDefaultBranchBoundary } = await import('@/lib/granular-permissions');
      let effectiveBoundary: any = getDefaultBranchBoundary();
      if (isBranchController) {
        const candidateBranchRoots = Array.from(new Set([
          requester.uid,
          requester.profile.uid,
          requester.profile.branchId,
          requester.profile.branchCode,
          requester.profile.email,
          requester.authEmail,
          target?.branchId,
          target?.branchCode,
        ].filter(Boolean) as string[]));

        const boundariesDoc = await db.collection('system_settings').doc('branch_permission_boundaries').get();
        if (boundariesDoc.exists) {
          const boundariesData = (boundariesDoc.data() as Record<string, unknown>) || {};
          for (const bRoot of candidateBranchRoots) {
            if (boundariesData[bRoot]) {
              effectiveBoundary = boundariesData[bRoot];
              break;
            }
          }
        }
      }

      // 2. Import enforcement helpers
      const { enforceBoundaryConstraints, checkGranularPermission } = await import('@/lib/granular-permissions');
      const sanitizedGranular = enforceBoundaryConstraints(granularPermissions, effectiveBoundary);

      // Student accounts are limited server-side to Academic Criteria and Fees Hub.
      // Keep the existing granular submodule keys so dashboard checks remain compatible.
      if (requestedTargetRole === 'student') {
        Object.keys(sanitizedGranular).forEach((moduleId) => {
          if (moduleId !== 'academics' && moduleId !== 'fees') {
            Object.keys(sanitizedGranular[moduleId] || {}).forEach((subKey) => {
              sanitizedGranular[moduleId][subKey] = { read: false, write: false, edit: false, submit: false, approve: false, print: false };
            });
          }
        });
        ['academics', 'fees'].forEach((moduleId) => {
          Object.keys(sanitizedGranular[moduleId] || {}).forEach((subKey) => {
            const permission = sanitizedGranular[moduleId][subKey];
            permission.approve = false;
            if (!permission.read) {
              permission.write = false;
              permission.edit = false;
              permission.submit = false;
              permission.print = false;
            }
            if (!permission.write) permission.submit = false;
          });
        });
      }

      // 3. Remove Academic permissions if target user is non-teaching staff
      const targetDesig = target?.designation || (target as any)?.role || '';
      const { isTeachingStaff } = await import('@/lib/permission-presets');
      if (requestedTargetRole !== 'student' && !isTeachingStaff(targetDesig)) {
        if (sanitizedGranular.academics) {
          Object.keys(sanitizedGranular.academics).forEach((subKey) => {
            sanitizedGranular.academics[subKey] = { read: false, write: false, edit: false, submit: false, approve: false, print: false };
          });
        }
      }

      recordUpdates.granularPermissions = sanitizedGranular;
    }

    // Perform updates in Firestore batch
    const batch = db.batch();

    // 1. Update users/{userId} doc
    const effectiveUserUid = target?.uid || userId;
    const userDocRef = db.collection('users').doc(effectiveUserUid);
    batch.set(userDocRef, recordUpdates, { merge: true });

    // 2. Update legacy teamMembers doc
    const teamMemberDocRef = db.collection('teamMembers').doc(effectiveUserUid);
    batch.set(teamMemberDocRef, recordUpdates, { merge: true });

    // 3. Update linked employee doc (Staff Dossier / Roster authoritative record)
    if (matchingEmpDoc && matchingEmpDoc.exists) {
      batch.set(matchingEmpDoc.ref, recordUpdates, { merge: true });
    }

    // 4. Update branch subcollections if applicable
    const allBranchSubRoots = Array.from(new Set([
      ...branchRoots,
      recordUpdates.branchId,
      target?.branchId,
    ].filter(Boolean) as string[]));

    for (const bRoot of allBranchSubRoots) {
      const subMemberRef = db.collection('users').doc(bRoot).collection('team_members').doc(effectiveUserUid);
      batch.set(subMemberRef, recordUpdates, { merge: true });
    }

    // 4. Update system_settings/user_permission_overrides if slide updates are provided
    if (hasSlideUpdates) {
      const overridesRef = db.collection('system_settings').doc('user_permission_overrides');
      const overridesSnapshot = await overridesRef.get();
      const current = (overridesSnapshot.exists ? overridesSnapshot.data() : {}) as UserPermissionOverrides;
      const targetOverrides = { ...(current[userId] || {}) };
      
      for (const [fId, vis] of Object.entries(normalizedUpdates)) {
        targetOverrides[fId] = vis;
      }

      const next = { ...current };
      next[userId] = targetOverrides;
      if (effectiveUserUid && effectiveUserUid !== userId) {
        next[effectiveUserUid] = { ...(next[effectiveUserUid] || {}), ...targetOverrides };
      }
      if (matchingEmpDoc && matchingEmpDoc.exists && matchingEmpDoc.id !== userId && matchingEmpDoc.id !== effectiveUserUid) {
        next[matchingEmpDoc.id] = { ...(next[matchingEmpDoc.id] || {}), ...targetOverrides };
      }
      batch.set(overridesRef, next);
    }

    // 5. Append immutable audit log entry
    const auditLogRef = db.collection('audit_logs').doc();
    batch.set(auditLogRef, {
      id: auditLogRef.id,
      timestamp: new Date().toISOString(),
      action: 'UPDATE_USER_PERMISSIONS',
      performedBy: requester.uid,
      performerEmail: requester.authEmail || requester.profile.email,
      performerRole: requester.profile.role,
      targetUserId: userId,
      targetUserEmail: target?.email || null,
      targetUserName: target?.displayName || target?.name || null,
      branchId: requester.profile.branchId || requester.uid,
      details: {
        updatedSlideOverrides: normalizedUpdates,
        assignedPresetId: assignedPresetId || null,
        dutiesCount: hasDutyUpdates ? Object.keys(assignedDuties).filter(k => assignedDuties[k] === true).length : undefined,
        hasGranularUpdates: Boolean(hasGranularUpdates),
        granularModulesUpdated: hasGranularUpdates ? Object.keys(granularPermissions) : undefined,
      },
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      assignedDuties: hasDutyUpdates ? assignedDuties : target?.assignedDuties,
      assignedPresetId: hasPresetUpdate ? (assignedPresetId || undefined) : target?.assignedPresetId,
      slideOverrides: normalizedUpdates,
      granularPermissions: hasGranularUpdates ? recordUpdates.granularPermissions : target?.granularPermissions,
    });
  } catch (error) {
    console.error('[user-permissions] Permission update failed:', error);
    return NextResponse.json({ success: false, error: 'Could not update user permissions and duties.' }, { status: 500 });
  }
}
