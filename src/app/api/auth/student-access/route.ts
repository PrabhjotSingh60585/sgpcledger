import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

function cleanCode(value: unknown) {
  return String(value || '').trim().toUpperCase();
}

function authEmail(studentId: string) {
  return `student-${studentId}@student.sgpcledger.local`;
}

async function findStudent(db: any, code: string) {
  for (const field of ['studentAccessCode', 'portalAccessCode', 'accessCode', 'admissionNo']) {
    const snap = await db.collection('students').where(field, '==', code).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  }
  const all = await db.collection('students').limit(5000).get();
  return all.docs.find((doc: any) => {
    const data = doc.data() || {};
    return [data.studentAccessCode, data.portalAccessCode, data.accessCode, data.admissionNo]
      .some((value) => cleanCode(value) === code);
  }) || null;
}

function validPassword(password: unknown) {
  return typeof password === 'string' && password.length >= 8 && password.length <= 128;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!db || !adminAuth) return NextResponse.json({ error: 'Student access service is unavailable.' }, { status: 503 });

    if (body.action === 'set-password') {
      const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
      if (!token) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
      if (!validPassword(body.password)) return NextResponse.json({ error: 'Password must be 8 to 128 characters.' }, { status: 400 });

      const decoded = await adminAuth.verifyIdToken(token);
      const userRef = db.collection('users').doc(decoded.uid);
      const userSnap = await userRef.get();
      const profile = userSnap.exists ? userSnap.data() || {} : {};
      if (profile.role !== 'student' || !profile.studentId) {
        return NextResponse.json({ error: 'Student profile is not valid.' }, { status: 403 });
      }

      await adminAuth.updateUser(decoded.uid, { password: body.password });
      await userRef.set({ studentPasswordSet: true, mustSetStudentPassword: false, passwordUpdatedAt: new Date().toISOString() }, { merge: true });
      await db.collection('students').doc(profile.studentId).set({ portalPasswordSet: true, portalUserId: decoded.uid }, { merge: true });
      return NextResponse.json({ success: true });
    }

    const code = cleanCode(body.code);
    if (code.length < 4) return NextResponse.json({ error: 'Enter the student access code issued by your branch.' }, { status: 400 });
    const studentDoc = await findStudent(db, code);
    if (!studentDoc) return NextResponse.json({ error: 'Student access code was not found.' }, { status: 404 });

    const student = studentDoc.data() || {};
    if (String(student.status || 'Active').toLowerCase() !== 'active') {
      return NextResponse.json({ error: 'This student access code is inactive.' }, { status: 403 });
    }

    const email = authEmail(studentDoc.id);
    let authUser: any;
    try {
      authUser = await adminAuth.getUserByEmail(email);
    } catch (error: any) {
      if (error?.code !== 'auth/user-not-found') throw error;
      authUser = await adminAuth.createUser({
        email,
        password: randomBytes(32).toString('hex'),
        displayName: student.name || student.admissionNo || 'Student',
      });
    }

    const userRef = db.collection('users').doc(authUser.uid);
    const existingUserSnap = await userRef.get();
    const existingUser = existingUserSnap.exists ? existingUserSnap.data() || {} : {};
    if (existingUser.role && existingUser.role !== 'student') {
      return NextResponse.json({ error: 'This access code is linked to a non-student account.' }, { status: 403 });
    }

    await userRef.set({
      uid: authUser.uid,
      role: 'student',
      email,
      studentId: studentDoc.id,
      studentName: student.name || '',
      admissionNo: student.admissionNo || '',
      branchId: student.branchId || '',
      branchName: student.branchName || '',
      status: 'active',
      mustSetStudentPassword: existingUser.studentPasswordSet !== true,
      studentPasswordSet: existingUser.studentPasswordSet === true,
      accessCode: code,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    await studentDoc.ref.set({ studentAccessCode: student.studentAccessCode || code, portalUserId: authUser.uid }, { merge: true });

    if (existingUser.studentPasswordSet === true) {
      return NextResponse.json({ success: true, email });
    }

    const customToken = await adminAuth.createCustomToken(authUser.uid, { role: 'student', studentId: studentDoc.id });
    return NextResponse.json({ success: true, customToken, needsPasswordSetup: true });
  } catch (error: any) {
    console.error('[student-access]', error);
    return NextResponse.json({ error: error?.message || 'Unable to verify student access code.' }, { status: 500 });
  }
}

