import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

const editableFields = [
  'title',
  'name',
  'fatherOrHusbandName',
  'motherName',
  'spouseName',
  'gender',
  'dateOfBirth',
  'maritalStatus',
  'nationality',
  'socialCategory',
  'differentlyAbled',
  'bloodGroup',
  'amritdhariStatus',
  'phoneNumber',
  'phone',
  'mobileNumber',
  'alternateMobile',
  'personalEmail',
  'currentAddress',
  'permanentAddress',
  'emergencyContact',
  'emergencyPhone',
  'aadhaarNumber',
  'panNumber',
  'highestQualification',
  'qualificationDetails',
  'bankName',
  'bankBranch',
  'accountNumber',
  'ifscCode',
] as const;

type EditableField = (typeof editableFields)[number];

async function getLinkedStaffContext(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return { response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }) };

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return { response: NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 }) };
  }

  let decodedToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(token);
  } catch {
    return { response: NextResponse.json({ error: 'Your session is invalid or expired.' }, { status: 401 }) };
  }

  const db = getAdminDb();
  if (!db) {
    return { response: NextResponse.json({ error: 'Database service unavailable.' }, { status: 503 }) };
  }
  const profileSnapshot = await db.collection('users').doc(decodedToken.uid).get();
  let profile = profileSnapshot.data();
  if (!profileSnapshot.exists) {
    const legacyStaffMatches = await db
      .collectionGroup('team_members')
      .where('id', '==', decodedToken.uid)
      .limit(2)
      .get();

    if (legacyStaffMatches.size > 1) {
      return { response: NextResponse.json({ error: 'Multiple staff records are linked to this account.' }, { status: 409 }) };
    }

    const legacyStaffProfile = legacyStaffMatches.docs[0]?.data();
    if (legacyStaffProfile) {
      profile = {
        ...legacyStaffProfile,
        role: 'user',
        displayName: legacyStaffProfile.displayName || legacyStaffProfile.name,
      };
    }
  }
  if (
    !profile ||
    !['user', 'staff'].includes(profile.role || '') ||
    profile.status === 'suspended' ||
    profile.status === 'deleted'
  ) {
    return { response: NextResponse.json({ error: 'Active staff access is required.' }, { status: 403 }) };
  }
  if (profile.assignedDuties?.canRequestStaffProfileUpdates !== true) {
    return { response: NextResponse.json({ error: 'Your branch manager has not enabled staff dossier self-service.' }, { status: 403 }) };
  }

  const employeeId = profile.linkedEmployeeDocId || profile.employeeId;
  if (typeof employeeId !== 'string' || !employeeId) {
    return { response: NextResponse.json({ error: 'No staff dossier is linked to this account. Contact your branch manager.' }, { status: 404 }) };
  }

  const employeeSnapshot = await db.collection('employees').doc(employeeId).get();
  const employee = employeeSnapshot.data();
  if (
    !employeeSnapshot.exists ||
    !employee ||
    (employee.userId !== decodedToken.uid &&
      profile.linkedEmployeeDocId !== employeeId &&
      profile.employeeId !== employeeId)
  ) {
    return { response: NextResponse.json({ error: 'The linked staff dossier could not be verified.' }, { status: 403 }) };
  }

  return { db, uid: decodedToken.uid, profile, employeeId, employee };
}

export async function GET(req: Request) {
  try {
    const context = await getLinkedStaffContext(req);
    if ('response' in context) return context.response;

    const safeProfile: Record<string, unknown> = {
      id: context.employeeId,
      srNo: context.employee.srNo,
      name: context.employee.name,
      designation: context.employee.designation,
    };
    for (const field of editableFields) {
      if (context.employee[field] !== undefined) safeProfile[field] = context.employee[field];
    }

    return NextResponse.json({ profile: safeProfile });
  } catch (error) {
    console.error('Could not load salary-free staff profile:', error);
    return NextResponse.json({ error: 'Could not load the linked staff dossier.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const context = await getLinkedStaffContext(req);
    if ('response' in context) return context.response;

    const body = await req.json();
    if (body.employeeId !== context.employeeId) {
      return NextResponse.json({ error: 'The requested dossier is not linked to this account.' }, { status: 403 });
    }
    if (!body.proposedChanges || typeof body.proposedChanges !== 'object' || Array.isArray(body.proposedChanges)) {
      return NextResponse.json({ error: 'Profile changes are required.' }, { status: 400 });
    }

    const proposedChanges: Partial<Record<EditableField, string>> = {};
    const previousValues: Partial<Record<EditableField, string>> = {};
    for (const [key, value] of Object.entries(body.proposedChanges)) {
      if (!editableFields.includes(key as EditableField)) {
        return NextResponse.json({ error: `The field "${key}" cannot be changed through staff self-service.` }, { status: 400 });
      }
      if (typeof value !== 'string' || value.length > 5000) {
        return NextResponse.json({ error: `The value for "${key}" is invalid.` }, { status: 400 });
      }
      const field = key as EditableField;
      proposedChanges[field] = value.trim();
      const previousValue = context.employee[field];
      previousValues[field] = previousValue == null || previousValue === '' ? 'N/A' : String(previousValue);
    }

    if (!Object.keys(proposedChanges).length) {
      return NextResponse.json({ error: 'At least one permitted profile change is required.' }, { status: 400 });
    }
    if (typeof body.reason !== 'string' || !body.reason.trim() || body.reason.length > 2000) {
      return NextResponse.json({ error: 'A reason for the requested changes is required.' }, { status: 400 });
    }

    const existingRequests = await context.db
      .collection('staff_profile_update_requests')
      .where('requestedBy', '==', context.uid)
      .get();
    const hasPendingRequest = existingRequests.docs.some((request) => {
      const data = request.data();
      return data.employeeId === context.employeeId &&
        (data.status === 'Pending' || data.status === 'HR_Verified');
    });
    if (hasPendingRequest) {
      return NextResponse.json({ error: 'A profile update is already waiting for HR and branch approval.' }, { status: 409 });
    }

    const now = new Date().toISOString();
    const requestId = randomUUID();
    await context.db.collection('staff_profile_update_requests').doc(requestId).set({
      id: requestId,
      employeeId: context.employeeId,
      employeeName: context.employee.name || 'Staff Member',
      requesterEmail: context.profile.email || '',
      proposedChanges,
      previousValues,
      reason: body.reason.trim(),
      branchId: context.employee.branchId,
      requestedBy: context.uid,
      status: 'Pending',
      stage: 'HR_Review',
      createdAt: now,
    });

    return NextResponse.json({ requestId });
  } catch (error) {
    console.error('Could not submit staff profile update request:', error);
    return NextResponse.json({ error: 'Could not submit the profile update request.' }, { status: 500 });
  }
}
