import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { getAdminDb, getAdminAuth } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const clean = (value: unknown) => String(value || '').trim();
const lower = (value: unknown) => clean(value).toLowerCase();
const hashCode = (value: string) => createHash('sha256').update(value.trim().toUpperCase()).digest('hex');

export async function POST(req: Request) {
  let createdUid: string | null = null;
  try {
    const body = await req.json();
    const accessCode = clean(body.accessCode);
    const email = lower(body.email);
    const password = String(body.password || '');
    if (!accessCode || !email || password.length < 10) {
      return NextResponse.json({ success: false, error: 'Enter the access code, registered Principal email and a password of at least 10 characters.' }, { status: 400 });
    }
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!db || !adminAuth) return NextResponse.json({ success: false, error: 'Authentication service unavailable.' }, { status: 503 });

    const inviteRef = db.collection('principalSignupCodes').doc(hashCode(accessCode));
    const inviteSnap = await inviteRef.get();
    if (!inviteSnap.exists) return NextResponse.json({ success: false, error: 'Invalid Principal access code.' }, { status: 404 });
    const invite = inviteSnap.data() || {};
    if (invite.status !== 'active' || invite.usedAt) return NextResponse.json({ success: false, error: 'This Principal access code has already been used or revoked.' }, { status: 409 });
    if (!invite.expiresAt || Date.now() > new Date(invite.expiresAt).getTime()) {
      await inviteRef.set({ status: 'expired' }, { merge: true });
      return NextResponse.json({ success: false, error: 'This Principal access code has expired. Ask the Branch to issue a new code.' }, { status: 410 });
    }
    if (email !== lower(invite.principalEmail)) return NextResponse.json({ success: false, error: 'The email must exactly match the Principal email registered by the Branch.' }, { status: 403 });

    const branchProfileSnap = await db.collection('users').doc(clean(invite.branchUid)).get();
    if (!branchProfileSnap.exists) return NextResponse.json({ success: false, error: 'The issuing Branch account is no longer available.' }, { status: 409 });
    const branchProfile = branchProfileSnap.data() || {};
    if (branchProfile.status === 'suspended' || branchProfile.status === 'deleted' ||
        lower(branchProfile.principalEmail) !== email ||
        clean(branchProfile.principalEmployeeId) !== clean(invite.employeeId)) {
      return NextResponse.json({ success: false, error: 'The Branch Principal assignment has changed or is no longer active. Request a fresh access code.' }, { status: 409 });
    }
    if (clean(branchProfile.principalUserId)) {
      const existingPrincipal = await db.collection('users').doc(clean(branchProfile.principalUserId)).get();
      if (existingPrincipal.exists && existingPrincipal.data()?.role === 'principal' && existingPrincipal.data()?.status !== 'suspended' && existingPrincipal.data()?.status !== 'deleted') {
        return NextResponse.json({ success: false, error: 'An active Principal Portal account is already assigned to this branch.' }, { status: 409 });
      }
    }

    const employeeRef = db.collection('employees').doc(clean(invite.employeeDocId));
    const employeeSnap = await employeeRef.get();
    if (!employeeSnap.exists) return NextResponse.json({ success: false, error: 'The linked Staff Master record no longer exists.' }, { status: 409 });
    const employee = employeeSnap.data() || {};
    if (clean(employee.userId)) {
      const linkedUser = await db.collection('users').doc(clean(employee.userId)).get();
      if (linkedUser.exists && linkedUser.data()?.status !== 'deleted') {
        return NextResponse.json({ success: false, error: 'This Staff Master record is already linked to an active user account.' }, { status: 409 });
      }
    }
    const staffEmails = [employee.email, employee.officialEmail, employee.userEmail, employee.personalEmail].filter(Boolean).map(lower);
    const designation = lower(employee.designation || employee.role);
    if (!staffEmails.includes(email) || clean(employee.employeeId) !== clean(invite.employeeId) ||
        !/principal|headmaster|headmistress|head of school/.test(designation) ||
        lower(employee.status || 'active') === 'inactive') {
      return NextResponse.json({ success: false, error: 'Principal identity could not be verified against the current Staff Master record.' }, { status: 409 });
    }

    const existingAuth = await adminAuth.getUserByEmail(email).catch(() => null);
    if (existingAuth) return NextResponse.json({ success: false, error: 'An account already exists for this email. Please sign in to the Principal Portal.' }, { status: 409 });

    const authUser = await adminAuth.createUser({
      email,
      password,
      displayName: clean(invite.principalName || employee.name),
      emailVerified: false,
      disabled: false,
    });
    createdUid = authUser.uid;
    const now = new Date().toISOString();
    const profile = {
      uid: authUser.uid,
      id: authUser.uid,
      email,
      displayName: clean(invite.principalName || employee.name),
      name: clean(invite.principalName || employee.name),
      phone: clean(invite.principalPhone || employee.phoneNumber || employee.phone),
      role: 'principal',
      branchId: clean(invite.branchId || invite.branchUid),
      branchCode: clean(invite.branchCode),
      branchName: clean(invite.branchName),
      employeeId: clean(invite.employeeId),
      linkedEmployeeDocId: employeeSnap.id,
      verificationStatus: 'verified',
      status: 'active',
      createdAt: now,
      principalSignupVerifiedAt: now,
      principalInviteId: inviteRef.id,
    };

    const batch = db.batch();
    batch.set(db.collection('users').doc(authUser.uid), profile);
    batch.set(employeeRef, { userId: authUser.uid, userEmail: email, hasUserAccount: true, verificationStatus: 'verified', principalPortalAccount: true }, { merge: true });
    batch.set(db.collection('users').doc(clean(invite.branchUid)), {
      principalUserId: authUser.uid,
      principalRegistrationStatus: 'verified',
      principalVerifiedAt: now,
    }, { merge: true });
    if (clean(invite.branchMasterDocId)) {
      batch.set(db.collection('branches').doc(clean(invite.branchMasterDocId)), {
        principalUserId: authUser.uid,
        principalRegistrationStatus: 'verified',
        principalVerifiedAt: now,
      }, { merge: true });
    }
    batch.set(inviteRef, { status: 'consumed', usedAt: now, redeemedBy: authUser.uid }, { merge: true });
    const auditRef = db.collection('audit_logs').doc();
    batch.set(auditRef, {
      id: auditRef.id,
      timestamp: now,
      action: 'PRINCIPAL_ACCOUNT_REGISTERED',
      userId: authUser.uid,
      userEmail: email,
      branchId: clean(invite.branchId || invite.branchUid),
      resource: 'principalSignupCodes',
      resourceId: inviteRef.id,
      success: true,
      details: { employeeId: clean(invite.employeeId), employeeDocId: employeeSnap.id },
    });
    await batch.commit();
    return NextResponse.json({ success: true, message: 'Principal account created. Sign in through the Principal Portal.' });
  } catch (error: unknown) {
    if (createdUid) {
      try { await getAdminAuth()?.deleteUser(createdUid); } catch (_) {}
    }
    console.error('[Principal Signup] Error:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Principal registration failed.' }, { status: 500 });
  }
}
