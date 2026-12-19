import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isTwoFactorExempt } from '@/lib/two-factor-exempt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function respond(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' } });
}

/**
 * Resolve existing ERP identity links without trusting user-supplied student
 * IDs, employee IDs, admission numbers, email, or branch identifiers.
 * A missing explicit UID link is NOT a reason to guess.
 */
export async function GET(request: NextRequest) {
  try {
    const bearer = request.headers.get('authorization') || '';
    if (!bearer.startsWith('Bearer ')) return respond({ success: false, error: 'Authentication required' }, 401);
    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return respond({ success: false, error: 'Service unavailable' }, 503);
    const token = await auth.verifyIdToken(bearer.slice(7).trim(), true);
    const verifiedAt = Number(token.twoFactorVerifiedAt || 0);
    if (!isTwoFactorExempt({ uid: token.uid, email: token.email })
        && (!Number(token.auth_time) || verifiedAt < Number(token.auth_time)
        || verifiedAt > Math.floor(Date.now() / 1000) + 60))
      return respond({ success: false, error: 'Two-factor verification required' }, 403);
    const user = await db.collection('users').doc(token.uid).get();
    if (!user.exists) return respond({ success: false, error: 'Account not found' }, 403);
    const profile = user.data() || {};
    if (profile.twoFactorEnabled !== true || profile.isActive === false
        || ['inactive', 'suspended', 'deleted'].includes(String(profile.status || '').toLowerCase()))
      return respond({ success: false, error: 'Account inactive' }, 403);
    const role = String(profile.role || '').toLowerCase().replace(/-/g, '_');
    const student = role === 'student';
    const staff = ['user', 'staff', 'teacher', 'teaching_staff', 'non_teaching_staff'].includes(role);
    if (!student && !staff) return respond({ success: false, error: 'Mobile role not permitted' }, 403);

    const collection = db.collection(student ? 'students' : 'employees');
    // Existing student portal already recognizes portalUserId and userId.
    // Employee UID fields must be confirmed before broader matching is enabled.
    const fields = student ? ['portalUserId', 'userId'] : ['userId', 'portalUserId'];
    const snapshots = await Promise.all(fields.map(field =>
      collection.where(field, '==', token.uid).limit(11).get()));
    const docs = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    for (const snapshot of snapshots) for (const doc of snapshot.docs) docs.set(doc.id, doc);
    // Staff onboarding stores a server-managed dossier reference in users/{uid}.
    // Use it only when the dossier does not belong to a different auth UID.
    if (staff) {
      const linkedId = String(profile.linkedEmployeeDocId || '').trim();
      if (linkedId && !linkedId.includes('/') && linkedId.length <= 200) {
        const dossier = await db.collection('employees').doc(linkedId).get();
        if (dossier.exists) {
          const owner = dossier.data() || {};
          if ((!owner.userId || owner.userId === token.uid) &&
              (!owner.portalUserId || owner.portalUserId === token.uid)) docs.set(dossier.id, dossier as FirebaseFirestore.QueryDocumentSnapshot);
        }
      }
    }
    if (docs.size > 10) return respond({ success: false, error: 'Too many linked records; contact administrator' }, 409);
    if (staff && role === 'user' && docs.size === 0) return respond({ success: false, error: 'Staff dossier must be linked to this account' }, 403);
    const records = [...docs.values()].map(doc => {
      const data = doc.data();
      // Identity mapping intentionally excludes contact, financial and health data.
      const name = typeof data.name === 'string' ? data.name : typeof data.studentName === 'string' ? data.studentName : '';
      const branchId = typeof data.branchId === 'string' ? data.branchId : '';
      return { id: doc.id, name: name.slice(0, 160), branchId: branchId.slice(0, 100),
        kind: student ? 'student' : 'employee' };
    });
    return respond({ success: true, uid: token.uid, audience: student ? 'student' : 'staff',
      records, mapping: 'explicit_uid_only', requiresAdminLink: records.length === 0 });
  } catch (error) {
    console.error('[mobile identity]', error instanceof Error ? error.message : 'Unknown');
    return respond({ success: false, error: 'Identity mapping failed' }, 401);
  }
}
