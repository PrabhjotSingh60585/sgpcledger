import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const AUTHORIZED_SUPER_ADMIN_EMAILS = [
  'prabhjotsinghmusic@gmail.com',
  'prabhjotsinghmsuic@gmail.com',
  'prabhjotsinghmusis@gmail.com',
  'babaajapalsingh@gmail.com',
  'sgpcledger@gmail.com',
];

const AUTHORIZED_SUPER_ADMIN_UIDS = [
  '8zH7VYp5CzOTFTowKJiwcPf9f023',
  'qfNmMOdLBFcvGv5whZusePkRSpF2',
  'prabhjotsinghmusic-superadmin',
  'c5krDomKW1eoQac5ErLAoz0WJzn1',
  // NOTE: YoRUUJ06Y8gtoi4HhnyLHUWjY7o2 is a Branch account and has been removed.
];

function isAuthorizedOwner(email?: string, uid?: string, role?: string): boolean {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanUid = (uid || '').trim();
  const cleanRole = (role || '').trim().toLowerCase();

  return (
    AUTHORIZED_SUPER_ADMIN_EMAILS.includes(cleanEmail) ||
    AUTHORIZED_SUPER_ADMIN_UIDS.includes(cleanUid) ||
    cleanRole === 'superadmin' ||
    cleanRole === 'super-admin'
  );
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const collectionName = searchParams.get('collection') || 'users';
    const limitNum = Math.min(Number(searchParams.get('limit')) || 60, 200);
    const requesterEmail = searchParams.get('requesterEmail') || '';
    const requesterUid = searchParams.get('requesterUid') || '';
    const requesterRole = searchParams.get('requesterRole') || '';

    if (!isAuthorizedOwner(requesterEmail, requesterUid, requesterRole)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Database Console is restricted to Root Super Administrator.' },
        { status: 403 }
      );
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ success: false, error: 'Firebase Admin Database not initialized in current environment.' }, { status: 200 });
    }

    const snap = await adminDb.collection(collectionName).limit(limitNum).get();
    const docs = snap.docs.map((d) => ({
      id: d.id,
      data: d.data(),
    }));

    return NextResponse.json({
      success: true,
      collection: collectionName,
      totalCount: snap.size,
      docs,
    });
  } catch (error: any) {
    console.warn('[Database API GET Warning]:', error?.message || error);
    return NextResponse.json({ success: false, error: error?.message || 'Failed to query database collection.' }, { status: 200 });
  }
}

export async function POST(req: Request) {
  try {
    const rawText = await req.text().catch(() => '');
    let body: any = {};
    try {
      body = JSON.parse(rawText);
    } catch (_) {
      try {
        body = JSON.parse(decodeURIComponent(rawText));
      } catch (_) {}
    }

    const { action, collection: collectionName, docId, data, requesterEmail, requesterUid, requesterRole } = body;

    if (!isAuthorizedOwner(requesterEmail, requesterUid, requesterRole)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Action restricted to Root Super Administrator.' },
        { status: 403 }
      );
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ success: false, error: 'Firebase Admin Database not initialized in current environment.' }, { status: 200 });
    }

    if (action === 'save_doc') {
      if (!collectionName || !docId) {
        return NextResponse.json({ success: false, error: 'Collection and Document ID are required.' }, { status: 400 });
      }
      await adminDb.collection(collectionName).doc(docId).set(data, { merge: true });
      return NextResponse.json({ success: true, message: `Document ${docId} updated successfully.` });
    }

    if (action === 'delete_doc') {
      if (!collectionName || !docId) {
        return NextResponse.json({ success: false, error: 'Collection and Document ID are required.' }, { status: 400 });
      }
      await adminDb.collection(collectionName).doc(docId).delete();
      return NextResponse.json({ success: true, message: `Document ${docId} deleted successfully.` });
    }

    return NextResponse.json({ success: false, error: 'Unknown action specified.' }, { status: 400 });
  } catch (error: any) {
    console.warn('[Database API POST Warning]:', error?.message || error);
    return NextResponse.json({ success: false, error: error?.message || 'Server error processing database operation.' }, { status: 200 });
  }
}

