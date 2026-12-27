import { getAdminDb } from '@/lib/firebase-admin';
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
    const data = snap.data() || {};
    if (data.purpose !== 'baskps_admission_registration' || data.branchId !== BASKPS_PRIMARY_BRANCH_ID) {
      return publicJson(req, { success: false, error: 'Registration payment reference not found.' }, 404, 'no-store');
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
