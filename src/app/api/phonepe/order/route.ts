import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { validatePublicFeePayment } from '@/lib/payments/server-fee-validation';
import { getPhonePeClient } from '@/lib/phonepe-server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    const validation = await validatePublicFeePayment(db, { studentId: body.studentId, amount: body.amount, branchId: body.branchId });
    if (!validation.ok) return NextResponse.json({ success: false, error: validation.error }, { status: validation.status });
    const { client, credentials } = await getPhonePeClient(validation.branchId);
    const merchantOrderId = `SGPC${Date.now()}${randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const amount = validation.amountPaise;
    const origin = new URL(request.url).origin;
    const redirectUrl = new URL(`/pay/${encodeURIComponent(validation.student.id)}`, origin);
    redirectUrl.searchParams.set('phonepe_order_id', merchantOrderId);
    const payment = await client.pay((await import('@phonepe-pg/pg-sdk-node')).StandardCheckoutPayRequest.builder()
      .merchantOrderId(merchantOrderId).amount(amount).redirectUrl(redirectUrl.toString())
      .message(`Fee payment ${validation.admissionNo}`)
      .build());
    const now = new Date().toISOString();
    await db.collection('online_fee_payments').doc(`phonepe_${merchantOrderId}`).set({
      id: `phonepe_${merchantOrderId}`, studentId: validation.student.id, studentName: validation.studentName,
      admissionNo: validation.admissionNo, branchId: validation.branchId, amount: amount / 100, amountPaise: amount,
      currency: 'INR', payerName: String(body.payerName || 'Parent').trim(), payerPhone: String(body.payerPhone || '').trim(),
      paymentDate: now.slice(0, 10), status: 'pending', gateway: 'phonepe', phonepeMerchantOrderId: merchantOrderId,
      period: String(body.period || 'Current Cycle'), feeHeads: validation.feeHeads,
      narration: `PhonePe order initialized (${merchantOrderId})`, createdAt: now, updatedAt: now,
    });
    if (!payment.redirectUrl || !/^https:\/\//i.test(payment.redirectUrl)) throw new Error('PhonePe returned an invalid checkout URL.');
    return NextResponse.json({ success: true, orderId: merchantOrderId, redirectUrl: payment.redirectUrl, amount, currency: 'INR', instituteName: credentials.instituteName });
  } catch (error: any) {
    console.error('[phonepe-order] Create failed:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not start PhonePe checkout.' }, { status: 500 });
  }
}
