import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getPhonePeClient } from '@/lib/phonepe-server';
import { verifyAndFinalizePhonePeOrder } from '@/lib/phonepe-payment-finalizer';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const body = JSON.parse(rawBody);
    const orderId = String(body?.payload?.merchantOrderId || body?.payload?.originalMerchantOrderId || '').trim();
    if (!orderId) return NextResponse.json({ success: false, error: 'PhonePe callback has no merchant order reference.' }, { status: 400 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    const pending = await db.collection('online_fee_payments').doc(`phonepe_${orderId}`).get();
    if (!pending.exists) return NextResponse.json({ success: false, error: 'Unknown PhonePe order.' }, { status: 404 });
    const data = pending.data() || {};
    const { client, credentials } = await getPhonePeClient(String(data.branchId || ''));
    if (!credentials.webhookUsername || !credentials.webhookPassword) return NextResponse.json({ success: false, error: 'PhonePe callback credentials are not configured.' }, { status: 503 });
    const authorization = request.headers.get('authorization') || '';
    const callback = client.validateCallback(credentials.webhookUsername, credentials.webhookPassword, authorization, rawBody);
    if (String(callback?.payload?.merchantOrderId || '') !== orderId) return NextResponse.json({ success: false, error: 'Callback order reference mismatch.' }, { status: 401 });
    const result = await verifyAndFinalizePhonePeOrder(db, orderId);
    return NextResponse.json({ success: true, state: result.state || 'PENDING' });
  } catch (error: any) {
    console.error('[phonepe-webhook] Rejected callback:', error);
    return NextResponse.json({ success: false, error: 'Invalid PhonePe callback.' }, { status: 401 });
  }
}
