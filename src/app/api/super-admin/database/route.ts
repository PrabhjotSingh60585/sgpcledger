import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const ctx = await getAdminRequestContext(req);
    if (!ctx || (!ctx.isSuperAdmin && !ctx.isDeveloper)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Database Console requires verified Root Developer / Super Administrator authentication.' },
        { status: ctx ? 403 : 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const collectionName = searchParams.get('collection') || 'users';
    const limitNum = Math.min(Number(searchParams.get('limit')) || 60, 200);
    if (['student_portal_secrets', 'student_portal_challenges', 'twoFactorSecrets', 'otp_challenges'].includes(collectionName)) {
      return NextResponse.json({ success: false, error: 'Access to credential/OTP collections is prohibited.' }, { status: 403 });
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
    const ctx = await getAdminRequestContext(req);
    if (!ctx || (!ctx.isSuperAdmin && !ctx.isDeveloper)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Action restricted to verified Root Developer / Super Administrator.' },
        { status: ctx ? 403 : 401 }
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
    if (['student_portal_secrets', 'student_portal_challenges', 'twoFactorSecrets', 'otp_challenges'].includes(String(collectionName || ''))) {
      return NextResponse.json({ success: false, error: 'Mutations to credential/OTP collections are prohibited.' }, { status: 403 });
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

