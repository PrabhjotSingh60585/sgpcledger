import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

/**
 * Records successful authentication events for the Developer security audit.
 * Never accepts a client-supplied UID/email as identity; the Firebase ID token
 * is the source of truth. IP/UA data is security-sensitive and must be access
 * controlled and retained only as long as policy requires.
 */
export async function POST(req: Request) {
  try {
    const authorization = req.headers.get('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) {
      return NextResponse.json({ error: 'Audit service unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }

    const decoded = await auth.verifyIdToken(token);
    const profileSnapshot = await db.collection('users').doc(decoded.uid).get();
    if (!profileSnapshot.exists) {
      return NextResponse.json({ error: 'Active profile required' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }
    const profile = profileSnapshot.data() || {};
    if (['suspended', 'deleted'].includes(String(profile.status || '').toLowerCase())) {
      return NextResponse.json({ error: 'Account inactive' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }

    // On Vercel, x-vercel-forwarded-for is platform-provided. Do not trust
    // arbitrary x-forwarded-for from untrusted deployments as authenticated IP.
    const platformIp = req.headers.get('x-vercel-forwarded-for');
    const ip = platformIp?.split(',')[0]?.trim().slice(0, 80) || null;
    const userAgent = (req.headers.get('user-agent') || '').slice(0, 500);
    const forwardedHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').slice(0, 255);
    const now = new Date();

    await db.collection('security_login_events').add({
      uid: decoded.uid,
      email: (decoded.email || profile.email || '').toLowerCase().slice(0, 254),
      role: String(profile.role || 'unknown').slice(0, 80),
      branchId: typeof profile.branchId === 'string' ? profile.branchId.slice(0, 120) : null,
      event: 'login_success',
      ip,
      userAgent,
      host: forwardedHost,
      createdAt: now.toISOString(),
      createdAtEpochMs: now.getTime(),
      // Approximate location is intentionally not guessed from IP here.
      location: null,
      source: 'authenticated-client',
    });

    return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to record login event' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
