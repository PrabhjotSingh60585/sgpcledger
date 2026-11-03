import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const clean = (value: unknown) => String(value || '').trim();
const lower = (value: unknown) => clean(value).toLowerCase();
const hashCode = (value: string) => createHash('sha256').update(value.trim().toUpperCase()).digest('hex');

export async function POST(req: Request) {
  try {
    const requester = await getAdminRequestContext(req);
    if (!requester || !requester.isBranch) {
      return NextResponse.json({ success: false, error: 'Only the authenticated Branch account can issue its Principal registration code.' }, { status: 403 });
    }
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });

    const branchUid = requester.uid;
    const branchUserRef = db.collection('users').doc(branchUid);
    const branchSnap = await branchUserRef.get();
    if (!branchSnap.exists) return NextResponse.json({ success: false, error: 'Branch profile not found.' }, { status: 404 });
    const branch = branchSnap.data() || {};
    const principalEmail = lower(branch.principalEmail);
    const employeeId = clean(branch.principalEmployeeId);
    if (clean(branch.principalUserId)) {
      const existingPrincipal = await db.collection('users').doc(clean(branch.principalUserId)).get();
      if (existingPrincipal.exists && existingPrincipal.data()?.role === 'principal' && existingPrincipal.data()?.status !== 'suspended' && existingPrincipal.data()?.status !== 'deleted') {
        return NextResponse.json({ success: false, error: 'This branch already has an active Principal Portal account. Ask the Auditor to review or revoke the existing Principal identity before re-registration.' }, { status: 409 });
      }
    }
    if (!principalEmail || !employeeId || !clean(branch.principalName) || !clean(branch.principalPhone)) {
      return NextResponse.json({ success: false, error: 'Complete Principal name, official email, phone and Staff/Employee ID in Branch Settings first.' }, { status: 400 });
    }

    const employeeSnap = await db.collection('employees').where('employeeId', '==', employeeId).limit(10).get();
    const branchIdentifiers = new Set([branchUid, branch.branchId, branch.branchCode, branch.email, requester.authEmail]
      .filter(Boolean).map((v: any) => lower(v)));
    const matched = employeeSnap.docs.find((doc: any) => {
      const employee = doc.data() || {};
      const employeeEmails = [employee.email, employee.officialEmail, employee.userEmail, employee.personalEmail]
        .filter(Boolean).map((v: any) => lower(v));
      const employeeBranches = [employee.branchId, employee.branchUid, employee.branchCode, employee.createdBy]
        .filter(Boolean).map((v: any) => lower(v));
      const designation = lower(employee.designation || employee.role);
      return employeeEmails.includes(principalEmail) &&
        employeeBranches.some((v: string) => branchIdentifiers.has(v)) &&
        /principal|headmaster|headmistress|head of school/.test(designation) &&
        lower(employee.status || 'active') !== 'inactive';
    });
    if (!matched) {
      return NextResponse.json({ success: false, error: 'No active Principal staff record matches this email, employee ID, designation and branch. Verify the Staff Master record before issuing an access code.' }, { status: 409 });
    }

    const branchMasterMatches = await Promise.all([
      clean(branch.branchId) ? db.collection('branches').where('branchId', '==', clean(branch.branchId)).limit(1).get() : Promise.resolve(null),
      clean(branch.email) ? db.collection('branches').where('contactEmail', '==', clean(branch.email)).limit(1).get() : Promise.resolve(null),
    ]);
    const branchMasterDocId = branchMasterMatches.find((result: any) => result && !result.empty)?.docs?.[0]?.id || '';

    const code = randomBytes(6).toString('hex').toUpperCase();
    const codeHash = hashCode(code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
    const previousInvites = await db.collection('principalSignupCodes')
      .where('branchUid', '==', branchUid)
      .where('status', '==', 'active')
      .limit(25)
      .get();
    const inviteBatch = db.batch();
    previousInvites.docs.forEach((previous: any) => {
      inviteBatch.set(previous.ref, { status: 'revoked', revokedAt: now.toISOString(), revokedReason: 'Replaced by a new Principal access code.' }, { merge: true });
    });
    inviteBatch.set(db.collection('principalSignupCodes').doc(codeHash), {
      codeHash,
      branchUid,
      branchId: clean(branch.branchId) || branchUid,
      branchCode: clean(branch.branchCode),
      branchName: clean(branch.branchName || branch.schoolName || branch.displayName),
      principalEmail,
      principalName: clean(branch.principalName),
      principalPhone: clean(branch.principalPhone),
      employeeId,
      employeeDocId: matched.id,
      branchMasterDocId,
      status: 'active',
      createdAt: now.toISOString(),
      createdBy: branchUid,
      expiresAt,
    });
    const auditRef = db.collection('audit_logs').doc();
    inviteBatch.set(auditRef, {
      id: auditRef.id,
      timestamp: now.toISOString(),
      action: 'PRINCIPAL_ACCESS_CODE_ISSUED',
      userId: branchUid,
      userEmail: requester.authEmail,
      branchId: clean(branch.branchId) || branchUid,
      resource: 'principalSignupCodes',
      resourceId: codeHash,
      success: true,
      details: { principalEmail, employeeId, expiresAt },
    });
    await inviteBatch.commit();
    await branchUserRef.set({ principalRegistrationStatus: 'pending_verification', principalInviteIssuedAt: now.toISOString() }, { merge: true });
    if (branchMasterDocId) {
      await db.collection('branches').doc(branchMasterDocId).set({
        principalRegistrationStatus: 'pending_verification',
        principalInviteIssuedAt: now.toISOString(),
      }, { merge: true });
    }
    return NextResponse.json({ success: true, accessCode: code, expiresAt, principalEmail, principalName: clean(branch.principalName) });
  } catch (error: any) {
    console.error('[Principal Invite] Error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not issue Principal access code.' }, { status: 500 });
  }
}
