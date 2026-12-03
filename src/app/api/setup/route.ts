import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

function isBootstrapAuthorized(req: Request): boolean {
  if (process.env.ALLOW_BOOTSTRAP_SETUP !== 'true') return false;
  const expected = String(process.env.SETUP_BOOTSTRAP_SECRET || '').trim();
  const provided = String(req.headers.get('x-setup-bootstrap-secret') || '').trim();
  if (!expected || !provided || expected.length < 24) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    // P0-013: Privileged account setup is permanently disabled in production
    // unless explicitly authorized for one-time empty-tenant bootstrap.
    if (process.env.NODE_ENV === 'production' && !isBootstrapAuthorized(req)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (!isBootstrapAuthorized(req)) {
      return NextResponse.json({ error: 'Unauthorized setup invocation' }, { status: 403 });
    }

    const { email, password, role = 'superadmin' } = await req.json();

    if (!email || !password || password.length < 12) {
      return NextResponse.json(
        { error: 'Valid email and a strong password of at least 12 characters are required.' },
        { status: 400 }
      );
    }

    const normalizedRole = String(role || '').trim().toLowerCase();
    if (normalizedRole !== 'superadmin' && normalizedRole !== 'developer') {
      return NextResponse.json(
        { error: 'Bootstrap setup may only provision initial developer/superadmin.' },
        { status: 403 }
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
    const existingRoot = await usersRef
      .where('role', 'in', ['superadmin', 'super-admin', 'developer'])
      .limit(1)
      .get();
    if (!existingRoot.empty) {
      return NextResponse.json(
        { error: 'Bootstrap setup already completed for this deployment.' },
        { status: 409 }
      );
    }

    const targetEmail = email.trim().toLowerCase();
    try {
      await auth.getUserByEmail(targetEmail);
      return NextResponse.json(
        { error: 'Account already exists; setup cannot overwrite existing credentials.' },
        { status: 409 }
      );
    } catch (error: any) {
      if (error.code !== 'auth/user-not-found') {
        throw error;
      }
    }

    const user = await auth.createUser({
      email: targetEmail,
      password,
      displayName: 'SGPC Super Admin',
      emailVerified: true,
    });

    const now = new Date().toISOString();
    await usersRef.doc(user.uid).set({
      uid: user.uid,
      email: targetEmail,
      displayName: 'SGPC Super Admin',
      role: normalizedRole,
      status: 'active',
      governedBranchIds: [],
      mustChangePassword: true,
      isTemporaryPassword: true,
      twoFactorEnabled: true,
      updatedAt: now,
    }, { merge: true });

    return NextResponse.json({ success: true, uid: user.uid, email: targetEmail });

  } catch (error: any) {
    console.error('Super Admin Setup Error:', error);
    return NextResponse.json(
      { error: 'Setup operation failed.' },
      { status: 500 }
    );
  }
}
