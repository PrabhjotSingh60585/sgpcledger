import { getAdminDb } from '@/lib/firebase-admin';
import { getCoupiPaymentStatus } from '@/lib/coupi-server';
import { BASKPS_PRIMARY_BRANCH_ID, checkRateLimit, getRequestClientIp, publicJson, publicOptions } from '@/lib/public-school-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

export async function GET(req: Request) {
  const rate = checkRateLimit(`baskps_reg_status_${getRequestClientIp(req)}`, 20, 10 * 60_000);
  if (!rate.allowed) return publicJson(req, { success: false, error: 'Too many status checks. Please retry later.' }, 429, 'no-store');
  const paymentId = new URL(req.url).searchParams.get('paymentId')?.trim() || '';
  if (!/^[A-Za-z0-9_-]{12,160}$/.test(paymentId)) {
    return publicJson(req, { success: false, error: 'A valid registration payment reference is required.' }, 400, 'no-store');
  }
  const db = getAdminDb();
  if (!db) return publicJson(req, { success: false, error: 'Payment status is temporarily unavailable.' }, 503, 'no-store');
  try {
    const snap = await db.collection('admission_registration_payments').doc(paymentId).get();
    if (!snap.exists) return publicJson(req, { success: false, error: 'Registration payment reference not found.' }, 404, 'no-store');
    let data = snap.data() || {};
    if (data.purpose !== 'baskps_admission_registration' || data.branchId !== BASKPS_PRIMARY_BRANCH_ID) {
      return publicJson(req, { success: false, error: 'Registration payment reference not found.' }, 404, 'no-store');
    }

    // Webhooks are authoritative, but a provider-side status lookup also lets
    // the parent return page recover safely if a signed webhook is delayed.
    if (data.status === 'pending' && data.gateway === 'coupi' && data.providerPaymentId && data.orderId) {
      try {
        const provider = await getCoupiPaymentStatus(String(data.providerPaymentId), BASKPS_PRIMARY_BRANCH_ID);
        const providerAmountPaise = Number.isSafeInteger(Number(provider.amountPaise))
          ? Number(provider.amountPaise)
          : Math.round(Number(provider.amount) * 100);
        const providerStatus = String(provider.status || '').toUpperCase();
        const providerOrderId = String(provider.orderId || '');
        const providerCurrency = String(provider.currency || data.currency || 'INR').toUpperCase();
        if (providerStatus === 'SUCCESS' &&
            providerOrderId === String(data.orderId) &&
            providerAmountPaise === Number(data.amountPaise) &&
            providerCurrency === 'INR') {
          const now = new Date().toISOString();
          const receiptNo = `BASKPS-REG-${paymentId.slice(-8).toUpperCase()}`;
          await db.runTransaction(async (tx) => {
            const liveSnap = await tx.get(snap.ref);
            const live = liveSnap.data() || {};
            if (liveSnap.exists && live.status === 'pending' &&
                live.purpose === 'baskps_admission_registration' &&
                live.branchId === BASKPS_PRIMARY_BRANCH_ID &&
                String(live.orderId || '') === providerOrderId &&
                Number(live.amountPaise) === providerAmountPaise) {
              tx.set(snap.ref, {
                status: 'verified',
                receiptNo,
                utrNumber: String(provider.utr || provider.utrNumber || ''),
                verifiedAt: now,
                updatedAt: now,
              }, { merge: true });
            }
          });
          const refreshed = await snap.ref.get();
          data = refreshed.data() || data;
        }
      } catch (providerError) {
        console.warn('[BASKPS admission payment status lookup]', providerError);
      }
    }

    return publicJson(req, {
      success: true,
      status: String(data.status || 'pending'),
      receiptNo: data.status === 'verified' ? String(data.receiptNo || '') : null,
      amount: Number(data.amount || 0),
      currency: 'INR',
    }, 200, 'no-store');
  } catch (error) {
    console.error('[BASKPS admission registration payment status]', error);
    return publicJson(req, { success: false, error: 'Unable to check registration payment status.' }, 503, 'no-store');
  }
}
