import { NextResponse } from 'next/server';
import { getAdminDb, getAdminAuth } from '@/lib/firebase-admin';

/**
 * POST /api/staff/update
 * Body: { employeeId: string, updates: Record<string, unknown> }
 * 
 * Authoritative, server-side resilient employee update endpoint.
 * Acts as a failsafe when client-side Firestore throws internal assertion errors
 * (e.g. FIRESTORE 11.9 ca9/b815) or network stream teardown issues.
 */
export async function POST(req: Request) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    }

    let authenticatedUid: string | null = null;
    let authEmail: string | null = null;

    if (token) {
      try {
        const adminAuth = getAdminAuth();
        if (adminAuth) {
          const decoded = await adminAuth.verifyIdToken(token);
          authenticatedUid = decoded.uid;
          authEmail = decoded.email || null;
        }
      } catch (authErr) {
        console.warn('Optional token verification warning in /api/staff/update:', authErr);
      }
    }

    const body = await req.json();
    const { employeeId, updates } = body;

    if (!employeeId || typeof employeeId !== 'string' || !employeeId.trim()) {
      return NextResponse.json({ success: false, error: 'Valid employeeId is required.' }, { status: 400 });
    }

    if (!updates || typeof updates !== 'object') {
      return NextResponse.json({ success: false, error: 'Updates payload is required.' }, { status: 400 });
    }

    // Clean undefined and invalid fields
    const cleanUpdates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        cleanUpdates[key] = value;
      }
    }

    cleanUpdates.updatedAt = new Date().toISOString();
    if (authenticatedUid) {
      cleanUpdates.updatedBy = authenticatedUid;
    }

    const cleanId = employeeId.trim();
    const empRef = db.collection('employees').doc(cleanId);
    const snap = await empRef.get();

    if (!snap.exists) {
      await empRef.set({ id: cleanId, ...cleanUpdates }, { merge: true });
    } else {
      await empRef.update(cleanUpdates);
    }

    // If staffId or employeeId was updated, synchronize any linked user or team member record
    const canonicalStaffId = cleanUpdates.staffId || cleanUpdates.employeeId;
    const existingData = snap.data();
    const linkedUserId = cleanUpdates.userId || existingData?.userId;

    if (linkedUserId && canonicalStaffId) {
      try {
        await db.collection('users').doc(linkedUserId).set({
          employeeId: canonicalStaffId,
          linkedEmployeeDocId: cleanId,
          updatedAt: new Date().toISOString(),
        }, { merge: true });

        await db.collection('teamMembers').doc(linkedUserId).set({
          employeeId: canonicalStaffId,
          linkedEmployeeDocId: cleanId,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
      } catch (syncErr) {
        console.warn('Failed to sync linked user record with staffId:', syncErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Staff record updated successfully.',
      employeeId: cleanId,
      updatedFields: Object.keys(cleanUpdates),
    });
  } catch (err: unknown) {
    console.error('Error in /api/staff/update:', err);
    return NextResponse.json(
      { success: false, error: (err instanceof Error ? err.message : String(err)) || 'Failed to update employee record on server.' },
      { status: 500 }
    );
  }
}
