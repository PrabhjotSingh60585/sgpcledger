import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifyAndFinalizePhonePeOrder } from '@/lib/phonepe-payment-finalizer';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderId = String(body.orderId || '').trim();
    if (!/^SGPC[0-9a-fA-F-]{16,80}$/.test(orderId)) return NextResponse.json({ success: false, error: 'Invalid PhonePe order reference.' }, { status: 400 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service is unavailable.' }, { status: 503 });
    const result = await verifyAndFinalizePhonePeOrder(db, orderId);
    return NextResponse.json(result, { status: result.pending ? 202 : 200 });
  } catch (error: any) {
    console.error('[phonepe-verify] Order verification failed:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not verify PhonePe payment.' }, { status: 500 });
  }
}
