import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * Resolve a Branch/Institution ID to its registered login email.
 * This endpoint never authenticates a user; Firebase password auth and the
 * branch-role check in the client remain mandatory.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawId = String(body.identifier ?? '').trim();
    if (!rawId || rawId.length > 128) {
      return NextResponse.json({ success: false, error: 'Enter a valid Branch/Institution ID.' }, { status: 400 });
    }

    // Email login remains supported and does not need directory lookup.
    if (rawId.includes('@')) {
      return NextResponse.json({ success: true, email: rawId.toLowerCase() });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Login service is temporarily unavailable.' }, { status: 503 });
    }

    const lower = rawId.toLowerCase();
    const upper = rawId.toUpperCase();
    const queries = [
      db.collection('users').doc(rawId).get(),
      db.collection('users').where('branchCode', '==', upper).limit(3).get(),
      db.collection('users').where('branchId', '==', rawId).limit(3).get(),
      db.collection('users').where('institutionId', '==', rawId).limit(3).get(),
      db.collection('users').where('username', '==', lower).limit(3).get(),
    ];

    const snapshots = await Promise.all(queries);
    const candidates = new Map<string, any>();
    for (const snapshot of snapshots) {
      if ('docs' in snapshot) {
        for (const d of snapshot.docs) candidates.set(d.id, { uid: d.id, ...d.data() });
      } else if (snapshot.exists) {
        candidates.set(snapshot.id, { uid: snapshot.id, ...snapshot.data() });
      }
    }

    // A branch login ID must resolve to exactly one active branch profile.
    const matches = [...candidates.values()].filter((p) => {
      const role = String(p.role || '').trim().toLowerCase();
      const email = String(p.email || p.userEmail || '').trim().toLowerCase();
      const status = String(p.status || 'active').trim().toLowerCase();
      const idMatches = [p.branchId, p.branchCode, p.institutionId, p.username, p.uid]
        .some((v) => typeof v === 'string' && [v.trim(), v.trim().toLowerCase(), v.trim().toUpperCase()].includes(rawId));
      return role === 'branch' && Boolean(email && email.includes('@')) &&
        !['inactive', 'disabled', 'suspended', 'deleted'].includes(status) &&
        (idMatches || p.uid === rawId);
    });

    if (matches.length !== 1) {
      // Do not disclose whether a particular ID belongs to another role.
      return NextResponse.json({
        success: false,
        error: matches.length > 1
          ? 'This Branch ID matches more than one account. Contact the administrator to correct the branch directory.'
          : 'Branch ID not found. Enter the registered Branch ID or use the branch account email.',
      }, { status: matches.length > 1 ? 409 : 404 });
    }

    return NextResponse.json({
      success: true,
      email: String(matches[0].email || matches[0].userEmail).trim().toLowerCase(),
    });
  } catch (error) {
    console.error('[Branch Login Lookup] Failed:', error);
    return NextResponse.json({ success: false, error: 'Unable to resolve Branch ID right now. Please try again.' }, { status: 500 });
  }
}
