import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifyAndFinalizeCashfreeOrder } from '@/lib/cashfree-payment-finalizer';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderId = String(body.orderId || body.order_id || '').trim();
    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Order ID is required.' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    }

    const result = await verifyAndFinalizeCashfreeOrder(db, orderId);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('[cashfree-verify] Verification error:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Could not verify Cashfree order.',
    }, { status: 500 });
  }
}

