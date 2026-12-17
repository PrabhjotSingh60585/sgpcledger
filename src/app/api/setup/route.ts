import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  try {
    const { email, password, role = 'superadmin' } = await req.json();

    if (!email || !password || password.length < 8) {
      return NextResponse.json(
        { error: 'Valid email and a password of at least 8 characters are required.' },
        { status: 400 }
      );
    }

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) {
      return NextResponse.json(
        { error: 'Firebase Admin Auth or DB unavailable.' },
        { status: 503 }
      );
    }
    const usersRef = db.collection('users');

    const targetEmail = email.trim().toLowerCase();
    let user;

    try {
      user = await auth.getUserByEmail(targetEmail);
      user = await auth.updateUser(user.uid, {
        password,
        displayName: 'SGPC Super Admin',
        disabled: false,
        emailVerified: true
      });
    } catch (error: unknown) {
      if ((error as { code?: string }).code === 'auth/user-not-found') {
        user = await auth.createUser({
          email: targetEmail,
          password,
          displayName: 'SGPC Super Admin',
          emailVerified: true
        });
      } else {
        throw error;
      }
    }

    const now = new Date().toISOString();
    await usersRef.doc(user.uid).set({
      uid: user.uid,
      email: targetEmail,
      displayName: `SGPC ${role === 'superadmin' ? 'Super Admin' : 'Branch Admin'}`,
      role: role,
      status: 'active',
      governedBranchIds: [],
      mustChangePassword: false,
      isTemporaryPassword: false,
      updatedAt: now,
    }, { merge: true });

    return NextResponse.json({ success: true, uid: user.uid, email: targetEmail });

  } catch (error: unknown) {
    console.error('Super Admin Setup Error:', error);
    return NextResponse.json(
      { error: (error instanceof Error ? error.message : String(error)) || 'An internal server error occurred.' },
      { status: 500 }
    );
  }
}
