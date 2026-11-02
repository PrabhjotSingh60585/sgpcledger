import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').trim().toLowerCase().replace(/[\\s-]+/g, '_');
  const branchAdminRoles = ['branch_admin', 'branch', 'branch_manager'];
  const centralOverrideRoles = ['secretary_education'];
  if (principal.isSuperAdmin || ['superadmin', 'super_admin', 'developer'].includes(role)) {
    return jsonError('Developer accounts have governance access but cannot perform operational fee overrides.', 403);
  }
  if (!branchAdminRoles.includes(role) && !centralOverrideRoles.includes(role)) {
    return jsonError('Only the assigned Branch Admin or Secretary Education can override outstanding fees.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  try {
    const body = await request.json();
    const studentId = String(body.studentId || '').trim();
    const requestId = String(body.requestId || '').trim();
    const reason = String(body.reason || '').trim();
    const mode = body.mode === 'full' ? 'full' : 'partial';
    const amount = Number(body.amount);
    const items = Array.isArray(body.items) ? body.items : [];
    if (!studentId || !requestId || !reason || reason.length < 5) return jsonError('Student, request ID and a meaningful reason are required.', 400);
    if (!Number.isFinite(amount) || amount <= 0 || !items.length) return jsonError('A positive waiver amount and at least one fee head are required.', 400);
    if (items.length > 50) return jsonError('Too many fee heads in one override.', 400);

    const studentSnap = await db.collection('students').doc(studentId).get();
    if (!studentSnap.exists) return jsonError('Student not found.', 404);
    const student = studentSnap.data() as any;
    const studentBranch = String(student.branchId || '').trim();
    const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
    if (!studentBranch) return jsonError('Student has no verified branch assignment; override blocked.', 409);
    if (branchAdminRoles.includes(role) && (!ownBranch || ownBranch.toLowerCase() !== studentBranch.toLowerCase())) {
      return jsonError('Branch Admin can only override students in their own assigned branch.', 403);
    }

    const normalizedItems = items.map((item: any) => ({
      headId: String(item.headId || '').slice(0, 120),
      headName: String(item.headName || '').slice(0, 160),
      outstandingAmount: Number(item.outstandingAmount),
    }));
    if (normalizedItems.some((item: any) => !item.headId || !item.headName || !Number.isFinite(item.outstandingAmount) || item.outstandingAmount <= 0)) {
      return jsonError('One or more fee head entries are invalid.', 400);
    }
    const selectedTotal = normalizedItems.reduce((sum: number, item: any) => sum + item.outstandingAmount, 0);
    if (amount > selectedTotal) return jsonError('Waiver cannot exceed the outstanding amount of selected fee heads.', 400);
    if (mode === 'full' && Math.abs(amount - selectedTotal) > 1) return jsonError('Full override amount must equal the selected outstanding total.', 400);

    const ref = db.collection('fee_outstanding_overrides').doc(requestId);
    await db.runTransaction(async (tx: any) => {
      const existing = await tx.get(ref);
      if (existing.exists) throw new Error('This override request has already been recorded.');
      tx.create(ref, {
        id: requestId,
        studentId,
        studentName: String(student.name || student.studentName || ''),
        admissionNo: String(student.admissionNo || ''),
        classId: String(student.classId || ''),
        section: String(student.section || ''),
        branchId: studentBranch,
        mode,
        amount,
        items: normalizedItems,
        reason,
        status: 'effective',
        requestedBy: principal.uid || principal.userId || '',
        requestedByName: String(principal.name || principal.profile?.name || principal.email || ''),
        requestedByRole: role,
        approvedBy: centralOverrideRoles.includes(role) ? (principal.uid || principal.userId || '') : null,
        approvedByRole: centralOverrideRoles.includes(role) ? role : null,
        approvedAt: centralOverrideRoles.includes(role) ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
        source: 'student_fee_ledger',
      });
    });

    return NextResponse.json({ success: true, overrideId: requestId, amount, branchId: studentBranch }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: any) {
    const message = String(error?.message || '');
    if (message.includes('already been recorded')) return jsonError(message, 409);
    console.error('[Fee outstanding override] Failed to record override', error);
    return jsonError('Could not record the fee override.', 500);
  }
}
