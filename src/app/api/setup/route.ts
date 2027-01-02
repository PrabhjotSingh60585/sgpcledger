import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

function tokensMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    // Fail-closed: initial setup requires an explicit server-side INITIAL_SETUP_TOKEN
    // and can only create a new account when no active Super Admin exists yet.
    const expectedToken = String(process.env.INITIAL_SETUP_TOKEN || '').trim();
    const providedToken = String(req.headers.get('x-setup-token') || '').trim();
    if (!expectedToken) {
      return NextResponse.json(
        { error: 'Database setup endpoint is disabled. Set INITIAL_SETUP_TOKEN on the server for one-time bootstrap.' },
        { status: 403 }
      );
    }
    if (!tokensMatch(providedToken, expectedToken)) {
      return NextResponse.json(
        { error: 'Invalid or missing setup authorization token.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }
    const { email, password, role = 'superadmin' } = body as { email?: string; password?: string; role?: string };

    if (!email || typeof email !== 'string' || !email.includes('@') || !password || typeof password !== 'string' || password.length < 10) {
      return NextResponse.json(
        { error: 'Valid email and a password of at least 10 characters are required.' },
        { status: 400 }
      );
    }
    const allowedRole = role === 'branch' ? 'branch' : role === 'superadmin' ? 'superadmin' : null;
    if (!allowedRole) {
      return NextResponse.json({ error: 'Invalid bootstrap role.' }, { status: 400 });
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
    const existingSuperAdmins = await usersRef.where('role', 'in', ['superadmin', 'super-admin']).limit(1).get();
    if (!existingSuperAdmins.empty) {
      return NextResponse.json(
        { error: 'Initial setup has already been completed. An active Super Admin account already exists.' },
        { status: 409 }
      );
    }

    const targetEmail = email.trim().toLowerCase();
    const existingUser = await auth.getUserByEmail(targetEmail).catch((err: unknown) => {
      if ((err as { code?: string }).code === 'auth/user-not-found') return null;
      throw err;
    });
    if (existingUser) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Existing passwords cannot be overwritten via setup.' },
        { status: 409 }
      );
    }

    const user = await auth.createUser({
      email: targetEmail,
      password,
      displayName: allowedRole === 'superadmin' ? 'SGPC Super Admin' : 'SGPC Branch Admin',
      emailVerified: false,
    });

    const now = new Date().toISOString();
    await usersRef.doc(user.uid).set({
      uid: user.uid,
      email: targetEmail,
      displayName: `SGPC ${allowedRole === 'superadmin' ? 'Super Admin' : 'Branch Admin'}`,
      role: allowedRole,
      status: 'active',
      governedBranchIds: [],
      mustChangePassword: false,
      isTemporaryPassword: false,
      createdAt: now,
      updatedAt: now,
    });

    const auditRef = db.collection('audit_logs').doc();
    await auditRef.set({
      id: auditRef.id,
      action: 'INITIAL_SETUP_ACCOUNT_CREATED',
      userId: user.uid,
      userEmail: targetEmail,
      role: allowedRole,
      timestamp: now,
    }).catch(() => {});

    return NextResponse.json({ success: true, uid: user.uid, email: targetEmail });
  } catch (error: unknown) {
    console.error('Super Admin Setup Error:', error);
    return NextResponse.json(
      { error: (error instanceof Error ? error.message : String(error)) || 'An internal server error occurred.' },
      { status: 500 }
    );
  }
}
