import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifyAndFinalizeCashfreeOrder } from '@/lib/cashfree-payment-finalizer';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const data = body?.data || body;
    const orderId = String(data?.order?.order_id || data?.order_id || '').trim();

    if (!orderId) {
      return NextResponse.json({ success: false, error: 'No order_id in webhook payload' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const result = await verifyAndFinalizeCashfreeOrder(db, orderId);
    return NextResponse.json({ success: true, verified: result.success });
  } catch (error: any) {
    console.error('[cashfree-webhook] Error processing webhook:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Webhook processing failed' }, { status: 500 });
  }
}

