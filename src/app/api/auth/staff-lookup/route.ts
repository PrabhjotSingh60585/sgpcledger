import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/staff-lookup
 * Resolves a staff member's login identifier (Employee ID, Staff ID, Signup Code, or Username)
 * to their registered account email address in the User Directory.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawIdentifier = String(body.identifier || '').trim();

    if (!rawIdentifier) {
      return NextResponse.json(
        { success: false, error: 'Staff ID or login identifier is required.' },
        { status: 400 }
      );
    }

    // If identifier is already an email address, return directly
    if (rawIdentifier.includes('@')) {
      return NextResponse.json({
        success: true,
        email: rawIdentifier.toLowerCase(),
      });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Database service is currently unavailable.' },
        { status: 503 }
      );
    }

    const cleanUpper = rawIdentifier.toUpperCase();
    const cleanLower = rawIdentifier.toLowerCase();

    // 1. Search in employees collection (official employee dossiers)
    // Matches by signupCode, employeeId, staffId, empCode, biometricId, or document ID
    const empQueries = [
      db.collection('employees').where('signupCode', '==', cleanUpper).limit(1).get(),
      db.collection('employees').where('employeeId', '==', rawIdentifier).limit(1).get(),
      db.collection('employees').where('employeeId', '==', cleanUpper).limit(1).get(),
      db.collection('employees').where('staffId', '==', rawIdentifier).limit(1).get(),
      db.collection('employees').where('staffId', '==', cleanUpper).limit(1).get(),
      db.collection('employees').where('empCode', '==', rawIdentifier).limit(1).get(),
      db.collection('employees').where('empCode', '==', cleanUpper).limit(1).get(),
      db.collection('employees').where('biometricId', '==', rawIdentifier).limit(1).get(),
      db.collection('employees').doc(rawIdentifier).get(),
    ];

    const empResults = await Promise.all(empQueries);
    for (const res of empResults) {
      let data: any = null;
      if ('docs' in res && res.docs.length > 0) {
        data = res.docs[0].data();
      } else if ('exists' in res && res.exists) {
        data = res.data();
      }
      if (data) {
        const foundEmail = (data.userEmail || data.email || data.officialEmail || data.personalEmail || '').trim().toLowerCase();
        if (foundEmail && foundEmail.includes('@')) {
          if (data.status && String(data.status).toLowerCase() === 'inactive') {
            return NextResponse.json(
              { success: false, error: 'This staff record is currently inactive. Contact your branch administrator.' },
              { status: 403 }
            );
          }
          return NextResponse.json({
            success: true,
            email: foundEmail,
            name: data.name || '',
            designation: data.designation || 'Staff Member',
            employeeId: data.employeeId || data.signupCode || rawIdentifier,
          });
        }
      }
    }

    // 2. Search in users collection (User Directory)
    // Matches by employeeId, signupCode, username, staffId, biometricId, or UID
    const userQueries = [
      db.collection('users').where('employeeId', '==', rawIdentifier).limit(1).get(),
      db.collection('users').where('employeeId', '==', cleanUpper).limit(1).get(),
      db.collection('users').where('signupCode', '==', cleanUpper).limit(1).get(),
      db.collection('users').where('username', '==', cleanLower).limit(1).get(),
      db.collection('users').where('staffId', '==', rawIdentifier).limit(1).get(),
      db.collection('users').where('staffId', '==', cleanUpper).limit(1).get(),
      db.collection('users').where('biometricId', '==', rawIdentifier).limit(1).get(),
      db.collection('users').doc(rawIdentifier).get(),
    ];

    const userResults = await Promise.all(userQueries);
    for (const res of userResults) {
      let data: any = null;
      if ('docs' in res && res.docs.length > 0) {
        data = res.docs[0].data();
      } else if ('exists' in res && res.exists) {
        data = res.data();
      }
      if (data) {
        const foundEmail = (data.email || '').trim().toLowerCase();
        if (foundEmail && foundEmail.includes('@')) {
          const st = String(data.status || '').toLowerCase();
          if (st === 'deleted' || st === 'suspended') {
            return NextResponse.json(
              { success: false, error: 'This staff account has been deactivated or suspended.' },
              { status: 403 }
            );
          }
          return NextResponse.json({
            success: true,
            email: foundEmail,
            name: data.name || data.displayName || '',
            designation: data.designation || 'Staff Member',
            employeeId: data.employeeId || data.signupCode || rawIdentifier,
          });
        }
      }
    }

    // 3. Search in teamMembers collection
    const tmQueries = [
      db.collection('teamMembers').where('employeeId', '==', rawIdentifier).limit(1).get(),
      db.collection('teamMembers').where('employeeId', '==', cleanUpper).limit(1).get(),
      db.collection('teamMembers').where('signupCode', '==', cleanUpper).limit(1).get(),
      db.collection('teamMembers').doc(rawIdentifier).get(),
    ];

    const tmResults = await Promise.all(tmQueries);
    for (const res of tmResults) {
      let data: any = null;
      if ('docs' in res && res.docs.length > 0) {
        data = res.docs[0].data();
      } else if ('exists' in res && res.exists) {
        data = res.data();
      }
      if (data) {
        const foundEmail = (data.email || '').trim().toLowerCase();
        if (foundEmail && foundEmail.includes('@')) {
          return NextResponse.json({
            success: true,
            email: foundEmail,
            name: data.name || '',
            designation: data.role || data.designation || 'Staff Member',
            employeeId: data.employeeId || data.signupCode || rawIdentifier,
          });
        }
      }
    }

    return NextResponse.json({
      success: false,
      error: `No registered staff account found matching Staff ID "${rawIdentifier}". Please verify your ID or enter your registered email address.`,
    }, { status: 404 });
  } catch (error: unknown) {
    console.error('[Staff Lookup API Error]:', error);
    return NextResponse.json({
      success: false,
      error: (error instanceof Error ? error.message : String(error)) || 'Error looking up staff credentials.',
    }, { status: 500 });
  }
}
