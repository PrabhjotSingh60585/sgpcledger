import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getRequestPrincipal } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

const validDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export async function POST(request: Request) {
  try {
    const principal = await getRequestPrincipal(request);
    if (!principal) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    if (!(principal.isBranch || principal.isAdmin || principal.isSuperAdmin || principal.isExecutive)) {
      return NextResponse.json({ error: 'Institutional or management access required' }, { status: 403 });
    }
    const body = await request.json();
    const branchId = String(body.branchId || '').trim();
    const startDate = body.startDate;
    const endDate = body.endDate;
    const employeeIds: string[] = body.employeeIds;
    const reason = String(body.reason || '').trim();
    if (!branchId || !validDate(startDate) || !validDate(endDate) || startDate > endDate ||
        !Array.isArray(employeeIds) || employeeIds.length < 1 || employeeIds.length > 500 ||
        employeeIds.some(id => typeof id !== 'string' || !id.trim()) || reason.length < 10) {
      return NextResponse.json({ error: 'Valid branch, dates, employees and a reason of at least 10 characters are required' }, { status: 400 });
    }
    const assigned = String(principal.profile?.branchId || principal.profile?.branchCode || (principal.isBranch ? principal.uid : '') || '');
    if (!principal.isAdmin && !principal.isSuperAdmin && !principal.isExecutive && branchId !== assigned) {
      return NextResponse.json({ error: 'Cannot modify another branch' }, { status: 403 });
    }
    const db = getAdminDb();
    const employeeSet = new Set(employeeIds);
    const employeeDocs = await Promise.all(employeeIds.map(id => db.collection('employees').doc(id).get()));
    // Employee records can be stored in different collections; verify branch using the saved attendance data below.
    const ref = db.collection('biometricData').doc(branchId);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: 'No attendance data found' }, { status: 404 });
    const all = Array.isArray(snap.data()?.data) ? snap.data()!.data : [];
    const matches = all.filter((r: any) => employeeSet.has(String(r.employeeId)) && String(r.date) >= startDate && String(r.date) <= endDate);
    if (!matches.length) return NextResponse.json({ error: 'No matching calculated attendance records' }, { status: 404 });
    const affectedMonths = new Set(matches.map((r: any) => String(r.date).slice(0, 7)));
    const salarySnap = await db.collection('salaries').where('branchId', '==', branchId).get();
    const locked = salarySnap.docs.some(d => {
      const s = d.data();
      const key = String(s.year) + '-' + String(s.month).padStart(2, '0');
      return employeeSet.has(String(s.employeeId)) && affectedMonths.has(key) &&
        /approved|paid|final|locked|disbursed/i.test(String(s.status || ''));
    });
    if (locked) return NextResponse.json({ error: 'Approved or paid salary exists for this period. Obtain an authorized payroll correction first.' }, { status: 409 });
    const backupRef = db.collection('attendanceCorrectionAudit').doc();
    await db.runTransaction(async tx => {
      const latest = await tx.get(ref);
      if (!latest.exists || latest.updateTime?.toMillis() !== snap.updateTime?.toMillis()) {
        throw new Error('Attendance changed during confirmation. Refresh and retry.');
      }
      const records = Array.isArray(latest.data()?.data) ? latest.data()!.data : [];
      const removed = records.filter((r: any) => employeeSet.has(String(r.employeeId)) && String(r.date) >= startDate && String(r.date) <= endDate);
      tx.create(backupRef, {
        branchId, employeeIds, startDate, endDate, reason,
        actorUid: principal.uid, createdAt: new Date().toISOString(),
        removedRecords: removed, action: 'clear_calculated_attendance',
      });
      tx.update(ref, {
        data: records.filter((r: any) => !(employeeSet.has(String(r.employeeId)) && String(r.date) >= startDate && String(r.date) <= endDate)),
        updatedAt: new Date().toISOString(),
      });
    });
    return NextResponse.json({ success: true, removed: matches.length, auditId: backupRef.id });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Attendance correction failed' }, { status: 500 });
  }
}
