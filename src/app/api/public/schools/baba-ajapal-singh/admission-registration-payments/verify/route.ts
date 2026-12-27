import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { BASKPS_PRIMARY_BRANCH_ID } from '@/lib/public-school-api';
import { verifyRazorpaySignature } from '@/lib/razorpay-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const paymentId = String(body.paymentId || '').trim();
    const orderId = String(body.orderId || '').trim();
    const providerPaymentId = String(body.razorpay_payment_id || '').trim();
    const signature = String(body.razorpay_signature || '').trim();
    if (!paymentId || !orderId || !providerPaymentId || !signature) {
      return json({ success: false, error: 'Incomplete payment verification details.' }, 400);
    }

    const db = getAdminDb();
    if (!db) return json({ success: false, error: 'Payment verification is temporarily unavailable.' }, 503);
    const paymentRef = db.collection('admission_registration_payments').doc(paymentId);
    const paymentSnap = await paymentRef.get();
    if (!paymentSnap.exists) return json({ success: false, error: 'Registration payment attempt not found.' }, 404);
    const payment = paymentSnap.data() || {};
    if (payment.gateway !== 'razorpay' || payment.branchId !== BASKPS_PRIMARY_BRANCH_ID || String(payment.orderId) !== orderId) {
      return json({ success: false, error: 'Payment order does not match this admission registration.' }, 409);
    }

    if (payment.status === 'verified') {
      return json({ success: true, alreadyVerified: true, receiptNo: payment.receiptNo, paymentId });
    }

    const verification = await verifyRazorpaySignature({
      orderId,
      paymentId: providerPaymentId,
      signature,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
    });
    if (!verification.isValid ||
        (verification.amountPaise !== undefined && verification.amountPaise !== Number(payment.amountPaise)) ||
        (verification.currency && verification.currency !== 'INR')) {
      return json({ success: false, error: verification.reason || 'Payment verification failed.' }, 400);
    }

    const now = new Date().toISOString();
    const receiptNo = `BASKPS-REG-${providerPaymentId.slice(-8).toUpperCase()}`;
    await db.runTransaction(async (tx) => {
      const current = await tx.get(paymentRef);
      const data = current.data() || {};
      if (!current.exists || data.status === 'failed' || data.status === 'refunded' ||
          String(data.orderId) !== orderId || Number(data.amountPaise) !== Number(payment.amountPaise)) {
        throw new Error('Registration payment changed during verification.');
      }
      if (data.status === 'verified') return;
      tx.set(paymentRef, {
        status: 'verified',
        providerPaymentId,
        providerSignature: signature,
        receiptNo,
        verifiedAt: now,
        updatedAt: now,
      }, { merge: true });
    });

    return json({ success: true, paymentId, receiptNo, amount: Number(payment.amountPaise) / 100 });
  } catch (error) {
    console.error('[BASKPS admission registration verification]', error);
    return json({ success: false, error: error instanceof Error ? error.message : 'Unable to verify registration payment.' }, 409);
  }
}
