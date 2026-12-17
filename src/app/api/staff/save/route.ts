import { NextResponse } from 'next/server';
import { getAdminDb, getAdminAuth } from '@/lib/firebase-admin';

/**
 * POST /api/staff/save
 * Body: { employees: Record<string, unknown>[], branchId?: string }
 * 
 * Resilient batch employee enrollment endpoint using backend firebase-admin.
 */
export async function POST(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    }

    let authenticatedUid: string | null = null;
    if (token) {
      try {
        const adminAuth = getAdminAuth();
        if (adminAuth) {
          const decoded = await adminAuth.verifyIdToken(token);
          authenticatedUid = decoded.uid;
        }
      } catch (authErr) {
        console.warn('Optional token verification warning in /api/staff/save:', authErr);
      }
    }

    const body = await req.json();
    const { employees: staffList, branchId } = body;

    if (!Array.isArray(staffList) || staffList.length === 0) {
      return NextResponse.json({ success: false, error: 'Employees array is required.' }, { status: 400 });
    }

    const batch = db.batch();
    const nowIso = new Date().toISOString();

    for (const emp of staffList) {
      const empId = emp.id || db.collection('employees').doc().id;
      const cleanEmp: Record<string, unknown> = { ...emp, id: empId };

      if (branchId && !cleanEmp.branchId) {
        cleanEmp.branchId = branchId;
      }
      cleanEmp.createdAt = cleanEmp.createdAt || nowIso;
      cleanEmp.updatedAt = nowIso;
      if (authenticatedUid) {
        cleanEmp.createdBy = cleanEmp.createdBy || authenticatedUid;
        cleanEmp.updatedBy = authenticatedUid;
      }

      // Ensure staffId / employeeId parity
      const staffCode = cleanEmp.staffId || cleanEmp.employeeId;
      if (staffCode) {
        cleanEmp.staffId = staffCode;
        cleanEmp.employeeId = staffCode;
      }

      const docRef = db.collection('employees').doc(empId);
      batch.set(docRef, cleanEmp, { merge: true });
    }

    await batch.commit();

    return NextResponse.json({
      success: true,
      message: `Enrolled ${staffList.length} staff records successfully.`,
      count: staffList.length,
    });
  } catch (err: unknown) {
    console.error('Error in /api/staff/save:', err);
    return NextResponse.json(
      { success: false, error: (err instanceof Error ? err.message : String(err)) || 'Failed to enroll staff on server.' },
      { status: 500 }
    );
  }
}
