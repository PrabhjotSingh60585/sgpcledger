import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getRequestPrincipal } from '@/lib/api-auth';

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

const SAFE_COLLECTION_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

function isAuthorizedVerifiedOwner(principal: {
  uid: string;
  authEmail?: string | null;
  isSuperAdmin: boolean;
}): boolean {
  const cleanEmail = (principal.authEmail || '').trim().toLowerCase();
  const cleanUid = (principal.uid || '').trim();
  return (
    principal.isSuperAdmin &&
    (AUTHORIZED_SUPER_ADMIN_EMAILS.includes(cleanEmail) ||
      AUTHORIZED_SUPER_ADMIN_UIDS.includes(cleanUid))
  );
}

export async function GET(req: Request) {
  try {
    const principal = await getRequestPrincipal(req);
    if (!principal) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid authentication token is required.' },
        { status: 401 }
      );
    }
    if (!isAuthorizedVerifiedOwner(principal)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Database Console is restricted to Root Super Administrator.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const collectionName = searchParams.get('collection') || 'users';
    if (!SAFE_COLLECTION_REGEX.test(collectionName)) {
      return NextResponse.json({ success: false, error: 'Invalid collection name.' }, { status: 400 });
    }
    const limitNum = Math.min(Math.max(Number(searchParams.get('limit')) || 60, 1), 200);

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
  } catch (error: unknown) {
    console.warn('[Database API GET Warning]:', (error instanceof Error ? error.message : String(error)) || error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to query database collection.' }, { status: 200 });
  }
}

export async function POST(req: Request) {
  try {
    const principal = await getRequestPrincipal(req);
    if (!principal) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid authentication token is required.' },
        { status: 401 }
      );
    }
    if (!isAuthorizedVerifiedOwner(principal)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Action restricted to Root Super Administrator.' },
        { status: 403 }
      );
    }

    const rawText = await req.text().catch(() => '');
    let body: any = {};
    try {
      body = JSON.parse(rawText);
    } catch (_) {
      try {
        body = JSON.parse(decodeURIComponent(rawText));
      } catch (_) {}
    }

    const { action, collection: collectionName, docId, data } = body;
    if (collectionName && !SAFE_COLLECTION_REGEX.test(String(collectionName))) {
      return NextResponse.json({ success: false, error: 'Invalid collection name.' }, { status: 400 });
    }
    if (docId && (String(docId).includes('/') || String(docId).length > 180)) {
      return NextResponse.json({ success: false, error: 'Invalid document ID.' }, { status: 400 });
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
  } catch (error: unknown) {
    console.warn('[Database API POST Warning]:', (error instanceof Error ? error.message : String(error)) || error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Server error processing database operation.' }, { status: 200 });
  }
}

