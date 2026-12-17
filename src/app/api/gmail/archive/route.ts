import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authContext = await getAdminRequestContext(request);
    const branchId = authContext?.profile?.branchId || authContext?.profile?.branchCode || 'central';
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ success: true, archives: [] });
    }

    let query: FirebaseFirestore.Query = adminDb.collection('archived_emails');
    if (branchId && branchId !== 'all-branches') {
      query = query.where('branchId', 'in', [branchId, 'central', 'all-branches']);
    }
    if (category && category !== 'ALL') {
      query = query.where('category', '==', category);
    }

    const snapshot = await query.orderBy('archivedAt', 'desc').limit(100).get();
    const archives = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return NextResponse.json({ success: true, archives });
  } catch (err: unknown) {
    console.error('[API /api/gmail/archive GET] Error:', err);
    return NextResponse.json({ success: false, error: (err instanceof Error ? err.message : String(err)) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authContext = await getAdminRequestContext(request);
    const userEmail = authContext?.authEmail || authContext?.profile?.email || 'Authorized User';
    const branchId = authContext?.profile?.branchId || authContext?.profile?.branchCode || 'central';

    const body = await request.json();
    const {
      messageId,
      threadId,
      subject,
      from,
      to,
      snippet,
      date,
      category,
      customTag,
      notes,
      attachmentsCount = 0,
    } = body;

    if (!messageId || !subject) {
      return NextResponse.json(
        { success: false, error: 'messageId and subject are required.' },
        { status: 400 }
      );
    }

    const assignedCategory = (category || 'General Archive').trim();

    const record = {
      messageId,
      threadId: threadId || '',
      subject: subject.trim(),
      from: from || '',
      to: to || '',
      snippet: snippet || '',
      date: date || new Date().toISOString(),
      category: assignedCategory,
      customTag: customTag ? customTag.trim() : assignedCategory,
      notes: notes ? notes.trim() : '',
      attachmentsCount: Number(attachmentsCount) || 0,
      branchId,
      archivedBy: userEmail,
      archivedAt: new Date().toISOString(),
    };

    const adminDb = getAdminDb();
    if (adminDb) {
      // Use messageId as document key to avoid duplicate archives of the same message
      await adminDb.collection('archived_emails').doc(messageId).set(record, { merge: true });
    }

    return NextResponse.json({ success: true, record });
  } catch (err: unknown) {
    console.error('[API /api/gmail/archive POST] Error:', err);
    return NextResponse.json({ success: false, error: (err instanceof Error ? err.message : String(err)) }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'id is required' }, { status: 400 });
    }

    const adminDb = getAdminDb();
    if (adminDb) {
      await adminDb.collection('archived_emails').doc(id).delete();
    }

    return NextResponse.json({ success: true, message: 'Archive record deleted.' });
  } catch (err: unknown) {
    console.error('[API /api/gmail/archive DELETE] Error:', err);
    return NextResponse.json({ success: false, error: (err instanceof Error ? err.message : String(err)) }, { status: 500 });
  }
}
