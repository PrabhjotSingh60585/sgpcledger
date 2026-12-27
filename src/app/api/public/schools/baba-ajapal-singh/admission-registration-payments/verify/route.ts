import { getAdminDb } from '@/lib/firebase-admin';
import { BASKPS_PRIMARY_BRANCH_ID, publicJson, publicOptions } from '@/lib/public-school-api';
import { verifyRazorpaySignature } from '@/lib/razorpay-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const paymentId = String(body.paymentId || '').trim();
    const orderId = String(body.orderId || '').trim();
    const providerPaymentId = String(body.razorpay_payment_id || '').trim();
    const signature = String(body.razorpay_signature || '').trim();
    if (!paymentId || !orderId || !providerPaymentId || !signature) {
      return publicJson(req, { success: false, error: 'Incomplete payment verification details.' }, 400, 'no-store');
    }

    const db = getAdminDb();
    if (!db) return publicJson(req, { success: false, error: 'Payment verification is temporarily unavailable.' }, 503, 'no-store');
    const paymentRef = db.collection('admission_registration_payments').doc(paymentId);
    const paymentSnap = await paymentRef.get();
    if (!paymentSnap.exists) return publicJson(req, { success: false, error: 'Registration payment attempt not found.' }, 404, 'no-store');
    const payment = paymentSnap.data() || {};
    if (payment.purpose !== 'baskps_admission_registration' ||
        payment.gateway !== 'razorpay' ||
        payment.branchId !== BASKPS_PRIMARY_BRANCH_ID ||
        String(payment.orderId || '') !== orderId) {
      return publicJson(req, { success: false, error: 'Payment order does not match this admission registration.' }, 409, 'no-store');
    }

    if (payment.status === 'verified') {
      return publicJson(req, { success: true, alreadyVerified: true, receiptNo: payment.receiptNo, paymentId }, 200, 'no-store');
    }

    const verification = await verifyRazorpaySignature({
      orderId,
      paymentId: providerPaymentId,
      signature,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
    });
    if (!verification.isValid ||
        verification.providerOrderId !== orderId ||
        verification.amountPaise !== Number(payment.amountPaise) ||
        verification.currency !== 'INR' ||
        verification.status !== 'captured') {
      return publicJson(req, { success: false, error: verification.reason || 'Payment verification failed.' }, 400, 'no-store');
    }

    const now = new Date().toISOString();
    const receiptNo = `BASKPS-REG-${providerPaymentId.slice(-8).toUpperCase()}`;
    await db.runTransaction(async (tx) => {
      const current = await tx.get(paymentRef);
      const data = current.data() || {};
      if (!current.exists || data.purpose !== 'baskps_admission_registration' ||
          data.status === 'failed' || data.status === 'refunded' ||
          String(data.orderId || '') !== orderId ||
          Number(data.amountPaise) !== Number(payment.amountPaise)) {
        throw new Error('Registration payment changed during verification.');
      }
      if (data.status !== 'verified') {
        tx.set(paymentRef, {
          status: 'verified',
          providerPaymentId,
          providerSignature: signature,
          receiptNo,
          verifiedAt: now,
          updatedAt: now,
        }, { merge: true });
      }
    });

    return publicJson(req, { success: true, paymentId, receiptNo, amount: Number(payment.amountPaise) / 100 }, 200, 'no-store');
  } catch (error) {
    console.error('[BASKPS admission registration verification]', error);
    return publicJson(req, { success: false, error: error instanceof Error ? error.message : 'Unable to verify registration payment.' }, 409, 'no-store');
  }
}
