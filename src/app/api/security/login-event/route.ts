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

/** Only Developer/Super Admin can read the institution-wide login audit. */
export async function GET(req: Request) {
  try {
    const authorization = req.headers.get('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return NextResponse.json({ error: 'Audit service unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

    const decoded = await auth.verifyIdToken(token);
    const profileSnapshot = await db.collection('users').doc(decoded.uid).get();
    const profile = profileSnapshot.data() || {};
    const role = String(profile.role || '').toLowerCase().replace(/[\\s-]+/g, '_');
    if (!profileSnapshot.exists || !['superadmin', 'developer'].includes(role) ||
        ['suspended', 'deleted'].includes(String(profile.status || '').toLowerCase())) {
      return NextResponse.json({ error: 'Developer access required' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }

    const url = new URL(req.url);
    const requestedLimit = Number(url.searchParams.get('limit') || 50);
    const limit = Number.isFinite(requestedLimit) ? Math.min(100, Math.max(1, Math.floor(requestedLimit))) : 50;
    const snapshot = await db.collection('security_login_events').orderBy('createdAtEpochMs', 'desc').limit(limit).get();
    const events = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        email: typeof data.email === 'string' ? data.email : '',
        role: typeof data.role === 'string' ? data.role : 'unknown',
        branchId: typeof data.branchId === 'string' ? data.branchId : null,
        event: typeof data.event === 'string' ? data.event : 'login_success',
        ip: typeof data.ip === 'string' ? data.ip : null,
        userAgent: typeof data.userAgent === 'string' ? data.userAgent : '',
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
        location: null,
      };
    });
    return NextResponse.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load login history' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
