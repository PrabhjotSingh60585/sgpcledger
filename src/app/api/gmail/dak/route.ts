import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { createDakAttachmentReadUrl, listGmailDak, syncGmailDak, type DakDirection } from '@/lib/gmail/gmail-dak-service';

async function authorize(request: NextRequest, branchId: string) {
  return authorizeGmailBranch(request, branchId);
}
function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const direction = (searchParams.get('direction') || undefined) as DakDirection | undefined;
    if (!branchId || !validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, error: 'branchId and a valid date range are required.' }, { status: 400 });
    await authorize(request, branchId);
    const [records, senderSnapshot] = await Promise.all([
      listGmailDak({ branchId, direction, startDate, endDate }),
      getAdminDb()!.collection('gmail_dak_senders').where('branchId', '==', branchId).get(),
    ]);
    return NextResponse.json({ success: true, records, senderConfigs: senderSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Unable to load Dak records.' }, { status: /Sign in|permission/.test(error.message) ? 403 : 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, branchId, connectionId, direction, startDate, endDate, storagePath, recordId, category, purpose, urgency, register, registerReference, registerType } = body;
    if (!branchId) return NextResponse.json({ success: false, error: 'branchId is required.' }, { status: 400 });
    const principal = await authorize(request, branchId);
    const privilegedDakRoles = ['admin', 'superadmin', 'super-admin', 'super_admin', 'head_office', 'secretary', 'secretary_education', 'executive', 'assistant_director', 'branch_manager', 'principal'];
    if (['add-sender', 'remove-sender'].includes(action) && !privilegedDakRoles.includes(principal.role)) return NextResponse.json({ success: false, error: 'Only authorised institution managers can change approved Dak senders.' }, { status: 403 });
    if (action === 'add-sender') {
      const clean = String(body.emailOrDomain || '').trim().toLowerCase();
      const label = String(body.label || '').trim().slice(0, 100);
      if (!clean || clean.length > 254 || !/^(?:[^\s@]+@[^\s@]+|[a-z0-9.-]+\.[a-z]{2,})$/.test(clean)) return NextResponse.json({ success: false, error: 'Enter a valid sender email address or domain.' }, { status: 400 });
      const db = getAdminDb();
      const id = clean.replace(/[^a-z0-9]/g, '_');
      await db!.collection('gmail_dak_senders').doc(branchId + '_' + id).set({ branchId, emailOrDomain: clean, label, active: true, createdAt: new Date().toISOString() }, { merge: true });
      return NextResponse.json({ success: true });
    }
    if (action === 'remove-sender') {
      const senderId = String(body.senderId || '');
      const db = getAdminDb();
      const ref = db!.collection('gmail_dak_senders').doc(senderId);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.branchId !== branchId) return NextResponse.json({ success: false, error: 'Sender configuration not found.' }, { status: 404 });
      await ref.delete();
      return NextResponse.json({ success: true });
    }
    if (action === 'sync') {
      if (!connectionId || !['INWARD', 'OUTWARD'].includes(direction) || !validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, error: 'Connection, direction and valid date range are required.' }, { status: 400 });
      const result = await syncGmailDak({ branchId, connectionId, direction, startDate, endDate });
      return NextResponse.json(result);
    }
    if (action === 'attachment-url') {
      if (!storagePath) return NextResponse.json({ success: false, error: 'storagePath is required.' }, { status: 400 });
      const url = await createDakAttachmentReadUrl(branchId, storagePath);
      return NextResponse.json({ success: true, url });
    }
    if (action === 'review') {
      if (register === true && !privilegedDakRoles.includes(principal.role)) return NextResponse.json({ success: false, error: 'Only authorised institution managers can register official Dak.' }, { status: 403 });
      if (!recordId) return NextResponse.json({ success: false, error: 'recordId is required.' }, { status: 400 });
      const db = getAdminDb();
      const ref = db!.collection('gmail_dak_documents').doc(recordId);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.branchId !== branchId) return NextResponse.json({ success: false, error: 'Dak record not found.' }, { status: 404 });
      const update: any = { updatedAt: new Date().toISOString() };
      if (typeof category === 'string') update.category = category.slice(0, 80);
      if (typeof purpose === 'string') update.suggestedPurpose = purpose.slice(0, 200);
      if (typeof urgency === 'string' && ['URGENT', 'ROUTINE'].includes(urgency)) update.urgency = urgency;
      if (register === true) {
        update.status = 'REGISTERED';
        update.registered = true;
        update.registeredAt = new Date().toISOString();
        update.registeredReference = typeof registerReference === 'string' ? registerReference.slice(0, 120) : null;
        update.registeredType = ['INWARD_RECEIPT', 'OUTWARD_DISPATCH'].includes(registerType) ? registerType : null;
      } else update.status = 'REVIEWED';
      await ref.update(update);
      return NextResponse.json({ success: true, record: { ...snap.data(), ...update } });
    }
    return NextResponse.json({ success: false, error: 'Unknown action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Dak operation failed.' }, { status: /Sign in|permission/.test(error.message) ? 403 : 500 });
  }
}
