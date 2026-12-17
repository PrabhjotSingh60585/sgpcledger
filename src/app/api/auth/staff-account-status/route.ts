import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Checks staff user IDs against Firebase Authentication (the source of truth).
 * Requires a signed-in caller; never accepts account IDs without authentication.
 */
export async function POST(req: Request) {
  try {
    const authorization = req.headers.get('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!token) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return NextResponse.json({ error: 'Account verification service is unavailable.' }, { status: 503 });

    const caller = await auth.verifyIdToken(token);
    const callerDoc = await db.collection('users').doc(caller.uid).get();
    const callerProfile = callerDoc.exists ? callerDoc.data() || {} : {};
    const role = String(callerProfile.role || callerProfile.systemRole || '').toLowerCase();
    if (!['admin', 'superadmin', 'executive', 'branch', 'staff', 'user', 'hr', 'payroll_officer', 'auditor', 'developer'].includes(role)) {
      return NextResponse.json({ error: 'Not authorized to verify staff accounts.' }, { status: 403 });
    }

    const body = await req.json();
    const userIds: string[] = Array.isArray(body?.userIds) ? ([...new Set(body.userIds.map((id: unknown) => String(id || '').trim()).filter(Boolean))] as string[]).slice(0, 500) : [];
    const activeUserIds: string[] = [];
    const deletedUserIds: string[] = [];
    for (const uid of userIds) {
      try {
        const user = await auth.getUser(uid);
        if (!user.disabled) activeUserIds.push(uid);
        else deletedUserIds.push(uid);
      } catch (error: unknown) {
        if ((error as { code?: string })?.code === 'auth/user-not-found') deletedUserIds.push(uid);
        else throw error;
      }
    }
    return NextResponse.json({ activeUserIds, deletedUserIds, checkedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: unknown) {
    console.error('[Staff Account Status] Verification failed:', error);
    return NextResponse.json({ error: (error instanceof Error ? error.message : String(error)) || 'Could not verify staff accounts against Firebase Authentication.' }, { status: 500 });
  }
}
