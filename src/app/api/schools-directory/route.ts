import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { SGPC_SCHOOLS_DIRECTORY, SgpcSchoolDirectoryItem } from '@/lib/sgpc-schools-directory';

const SETTINGS_DOC_ID = 'schools_directory';
const SETTINGS_COLLECTION = 'system_settings';

const DEVELOPER_AND_SUPER_EMAILS = [
  'prabhjotsinghmusic@gmail.com',
  'prabhjotsingh60585@gmail.com',
  'iadesgpc@gmail.com',
];

const clean = (val: unknown, max = 250) => String(val || '').trim().slice(0, max);

/**
 * GET /api/schools-directory
 * Returns the authoritative master directory of SGPC schools.
 * Reads from Firestore system_settings/schools_directory with fallback to static registry.
 */
export async function GET() {
  try {
    const db = getAdminDb();
    if (!db) {
      // Fallback to static directory if db is unavailable
      return NextResponse.json({
        success: true,
        source: 'static',
        schools: SGPC_SCHOOLS_DIRECTORY,
      });
    }

    const docRef = db.collection(SETTINGS_COLLECTION).doc(SETTINGS_DOC_ID);
    const snap = await docRef.get();

    if (snap.exists && Array.isArray(snap.data()?.schools) && snap.data()?.schools.length > 0) {
      return NextResponse.json({
        success: true,
        source: 'firestore',
        schools: snap.data()?.schools,
        lastUpdated: snap.data()?.lastUpdated || null,
        updatedBy: snap.data()?.updatedBy || null,
      });
    }

    // Seed Firestore with default 53 schools if not yet created
    try {
      await docRef.set({
        schools: SGPC_SCHOOLS_DIRECTORY,
        totalCount: SGPC_SCHOOLS_DIRECTORY.length,
        lastUpdated: new Date().toISOString(),
        updatedBy: 'system_init',
      });
    } catch (seedErr) {
      console.warn('[schools-directory] Initial seeding notice:', seedErr);
    }

    return NextResponse.json({
      success: true,
      source: 'initial_seeded',
      schools: SGPC_SCHOOLS_DIRECTORY,
    });
  } catch (error: any) {
    console.error('[schools-directory] GET error:', error);
    return NextResponse.json({
      success: true,
      source: 'static_fallback',
      schools: SGPC_SCHOOLS_DIRECTORY,
    });
  }
}

/**
 * POST /api/schools-directory
 * Allows Administrators, Developers, and Branches to modify the school directory.
 * - Admin/Developer: Full rights to edit any school, assign/unlink branchId, toggle portal, add or delete schools.
 * - Branch: Can update details of their own branch's school entry when branchId matches.
 */
export async function POST(req: Request) {
  try {
    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) {
      return NextResponse.json(
        { success: false, error: 'Database service is currently unavailable.' },
        { status: 503 }
      );
    }

    // Authenticate caller
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Authentication token required.' },
        { status: 401 }
      );
    }

    const decoded = await auth.verifyIdToken(token);
    const callerEmail = (decoded.email || '').toLowerCase().trim();
    const callerUid = decoded.uid;

    // Fetch user profile for role verification
    const userDoc = await db.collection('users').doc(callerUid).get();
    const profile = userDoc.exists ? userDoc.data() || {} : {};
    const role = String(profile.role || profile.systemRole || '').toLowerCase().replace(/[\s-]+/g, '_');

    const isDeveloper =
      DEVELOPER_AND_SUPER_EMAILS.includes(callerEmail) ||
      role === 'superadmin' ||
      role === 'super_admin' ||
      role === 'developer';

    const isAdmin =
      callerEmail === 'iadesgpc@gmail.com' ||
      role === 'admin' ||
      role === 'executive' ||
      role === 'secretary_education' ||
      role === 'assistant_director' ||
      role === 'auditor';

    const callerBranchId = clean(profile.branchId || profile.branchCode || '');
    const isBranch =
      role === 'branch' ||
      role === 'branch_manager' ||
      role === 'branch_admin' ||
      role === 'principal' ||
      callerEmail === 'babaajapalsingh@gmail.com' ||
      Boolean(callerBranchId);

    if (!isDeveloper && !isAdmin && !isBranch) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized. Only Administrators, Developers, and authorized Branches can modify the directory.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = clean(body.action || 'update_school', 50);

    const docRef = db.collection(SETTINGS_COLLECTION).doc(SETTINGS_DOC_ID);
    const snap = await docRef.get();
    let currentSchools: SgpcSchoolDirectoryItem[] = [];

    if (snap.exists && Array.isArray(snap.data()?.schools) && snap.data()?.schools.length > 0) {
      currentSchools = snap.data()?.schools;
    } else {
      currentSchools = [...SGPC_SCHOOLS_DIRECTORY];
    }

    // 1. Reset directory to initial 53 defaults (Admin/Developer only)
    if (action === 'reset_defaults') {
      if (!isDeveloper && !isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Administrators and Developers can reset directory defaults.' }, { status: 403 });
      }

      await docRef.set({
        schools: SGPC_SCHOOLS_DIRECTORY,
        totalCount: SGPC_SCHOOLS_DIRECTORY.length,
        lastUpdated: new Date().toISOString(),
        updatedBy: callerEmail || callerUid,
        resetBy: callerEmail || callerUid,
      });

      return NextResponse.json({
        success: true,
        message: 'Schools directory successfully reset to SGPC master 53 institutions baseline.',
        schools: SGPC_SCHOOLS_DIRECTORY,
      });
    }

    // 2. Bulk overwrite (Admin/Developer only)
    if (action === 'bulk_update') {
      if (!isDeveloper && !isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Administrators and Developers can perform bulk updates.' }, { status: 403 });
      }

      const newSchoolsList: SgpcSchoolDirectoryItem[] = Array.isArray(body.schools) ? body.schools : [];
      if (newSchoolsList.length === 0) {
        return NextResponse.json({ success: false, error: 'Schools list cannot be empty.' }, { status: 400 });
      }

      await docRef.set({
        schools: newSchoolsList,
        totalCount: newSchoolsList.length,
        lastUpdated: new Date().toISOString(),
        updatedBy: callerEmail || callerUid,
      });

      return NextResponse.json({
        success: true,
        message: `Successfully updated ${newSchoolsList.length} institutions in the directory.`,
        schools: newSchoolsList,
      });
    }

    // 3. Add new institution (Admin/Developer only)
    if (action === 'add_school') {
      if (!isDeveloper && !isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Administrators and Developers can add new schools.' }, { status: 403 });
      }

      const schoolData = body.school || {};
      const name = clean(schoolData.name, 180);
      if (!name || name.length < 3) {
        return NextResponse.json({ success: false, error: 'Valid school name is required.' }, { status: 400 });
      }

      const newId = clean(schoolData.id) || `sgpc-sch-${Date.now().toString(36)}`;
      const branchId = clean(schoolData.branchId, 100);

      const newSchool: SgpcSchoolDirectoryItem = {
        id: newId,
        name,
        branchId: branchId || undefined,
        address: clean(schoolData.address, 250),
        district: clean(schoolData.district, 80) || 'Punjab',
        state: clean(schoolData.state, 80) || 'Punjab',
        principal: clean(schoolData.principal, 120),
        email: clean(schoolData.email, 120),
        mobile: clean(schoolData.mobile, 50),
        badge: clean(schoolData.badge, 60) || 'Senior Secondary',
        affiliation: clean(schoolData.affiliation, 60) || undefined,
        hasActiveFeePortal: Boolean(branchId && schoolData.hasActiveFeePortal),
        portalUrl: clean(schoolData.portalUrl, 250) || undefined,
      };

      currentSchools.push(newSchool);

      await docRef.set({
        schools: currentSchools,
        totalCount: currentSchools.length,
        lastUpdated: new Date().toISOString(),
        updatedBy: callerEmail || callerUid,
      });

      return NextResponse.json({
        success: true,
        message: `School "${newSchool.name}" successfully added to the directory.`,
        school: newSchool,
        schools: currentSchools,
      });
    }

    // 4. Delete institution (Admin/Developer only)
    if (action === 'delete_school') {
      if (!isDeveloper && !isAdmin) {
        return NextResponse.json({ success: false, error: 'Only Administrators and Developers can delete schools.' }, { status: 403 });
      }

      const targetId = clean(body.id || body.schoolId, 100);
      if (!targetId) {
        return NextResponse.json({ success: false, error: 'Target school ID is required.' }, { status: 400 });
      }

      const updated = currentSchools.filter((s) => s.id !== targetId);
      await docRef.set({
        schools: updated,
        totalCount: updated.length,
        lastUpdated: new Date().toISOString(),
        updatedBy: callerEmail || callerUid,
      });

      return NextResponse.json({
        success: true,
        message: 'Institution removed from directory.',
        schools: updated,
      });
    }

    // 5. Update single institution (Admin, Developer, or matching Branch)
    const schoolUpdate = body.school || body;
    const targetId = clean(schoolUpdate.id, 100);
    const targetBranchId = clean(schoolUpdate.branchId, 100);

    let schoolIndex = -1;
    if (targetId) {
      schoolIndex = currentSchools.findIndex((s) => s.id === targetId);
    }
    if (schoolIndex === -1 && targetBranchId) {
      schoolIndex = currentSchools.findIndex((s) => s.branchId === targetBranchId);
    }

    // If caller is a branch (not admin/dev), verify they only edit their own school
    if (!isDeveloper && !isAdmin) {
      const allowedBranchMatches = [
        callerBranchId,
        callerEmail,
        profile.branchName,
      ].filter(Boolean);

      const targetSchool = schoolIndex >= 0 ? currentSchools[schoolIndex] : null;
      const schoolBelongsToBranch = targetSchool && (
        allowedBranchMatches.includes(targetSchool.branchId || '') ||
        allowedBranchMatches.some(m => targetSchool.name.toLowerCase().includes(String(m).toLowerCase()))
      );

      if (!schoolBelongsToBranch && targetBranchId !== callerBranchId) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: A branch can only update its own institutional directory record.' },
          { status: 403 }
        );
      }
    }

    if (schoolIndex === -1) {
      return NextResponse.json(
        { success: false, error: `Institution not found in directory for id "${targetId}" or branchId "${targetBranchId}".` },
        { status: 404 }
      );
    }

    const existing = currentSchools[schoolIndex];

    // Prepare updated record
    const updatedBranchId = isDeveloper || isAdmin
      ? (schoolUpdate.branchId !== undefined ? clean(schoolUpdate.branchId, 100) : existing.branchId)
      : (existing.branchId || callerBranchId);

    // If branchId is present, fee portal can be active
    const hasBranchId = Boolean(updatedBranchId && updatedBranchId.trim().length > 0);
    const hasActiveFeePortal = hasBranchId
      ? (schoolUpdate.hasActiveFeePortal !== undefined ? Boolean(schoolUpdate.hasActiveFeePortal) : true)
      : false;

    const updatedSchool: SgpcSchoolDirectoryItem = {
      ...existing,
      name: clean(schoolUpdate.name, 180) || existing.name,
      branchId: updatedBranchId || undefined,
      principal: schoolUpdate.principal !== undefined ? clean(schoolUpdate.principal, 120) : existing.principal,
      email: schoolUpdate.email !== undefined ? clean(schoolUpdate.email, 120) : existing.email,
      mobile: schoolUpdate.mobile !== undefined ? clean(schoolUpdate.mobile, 50) : existing.mobile,
      address: schoolUpdate.address !== undefined ? clean(schoolUpdate.address, 250) : existing.address,
      district: schoolUpdate.district !== undefined ? clean(schoolUpdate.district, 80) : existing.district,
      state: schoolUpdate.state !== undefined ? clean(schoolUpdate.state, 80) : existing.state,
      badge: schoolUpdate.badge !== undefined ? clean(schoolUpdate.badge, 60) : existing.badge,
      affiliation: schoolUpdate.affiliation !== undefined ? clean(schoolUpdate.affiliation, 60) : existing.affiliation,
      hasActiveFeePortal,
      portalUrl: schoolUpdate.portalUrl !== undefined ? clean(schoolUpdate.portalUrl, 250) : existing.portalUrl,
    };

    currentSchools[schoolIndex] = updatedSchool;

    await docRef.set({
      schools: currentSchools,
      totalCount: currentSchools.length,
      lastUpdated: new Date().toISOString(),
      updatedBy: callerEmail || callerUid,
    });

    return NextResponse.json({
      success: true,
      message: `School directory record for "${updatedSchool.name}" successfully updated.`,
      school: updatedSchool,
      schools: currentSchools,
    });
  } catch (error: any) {
    console.error('[schools-directory] POST error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update schools directory.' },
      { status: 500 }
    );
  }
}

