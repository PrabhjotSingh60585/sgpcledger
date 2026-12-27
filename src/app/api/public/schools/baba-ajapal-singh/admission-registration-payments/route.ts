import type { Firestore } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_PRIMARY_BRANCH_ID,
  checkRateLimit,
  getBaskpsPublishedConfig,
  getRequestClientIp,
  publicJson,
  publicOptions,
} from '@/lib/public-school-api';
import { createCoupiPaymentSession, getCoupiCredentials } from '@/lib/coupi-server';
import { createRazorpayOrder, getRazorpayCredentials } from '@/lib/razorpay-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function clean(value: unknown, max = 160): string {
  return String(value ?? '').trim().slice(0, max);
}

async function selectGateway(db: Firestore): Promise<'razorpay' | 'coupi'> {
  const [razorpay, coupi, selectionSnap, razorpaySettingsSnap, coupiSettingsSnap] = await Promise.all([
    getRazorpayCredentials(BASKPS_PRIMARY_BRANCH_ID),
    getCoupiCredentials(BASKPS_PRIMARY_BRANCH_ID),
    db.collection('system_settings').doc('baskps_admission_payment_config').get(),
    db.collection('system_settings').doc('razorpay_config').get(),
    db.collection('system_settings').doc('coupi_config').get(),
  ]);
  const razorpaySettings = razorpaySettingsSnap.data() || {};
  const coupiSettings = coupiSettingsSnap.data() || {};
  const razorpayBranch = razorpaySettings.branches?.[BASKPS_PRIMARY_BRANCH_ID];
  const coupiBranch = coupiSettings.branches?.[BASKPS_PRIMARY_BRANCH_ID];
  const razorpayExplicitlyEnabled = razorpayBranch
    ? Boolean(razorpayBranch.keyId && razorpayBranch.enabled !== false)
    : Boolean((razorpaySettings.keyId && razorpaySettings.enabled !== false) ||
      (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET));
  const coupiExplicitlyEnabled = coupiBranch
    ? coupiBranch.enabled === true && Boolean(coupiBranch.merchantId || coupiSettings.merchantId) &&
      Boolean(coupiBranch.apiUrl || coupiSettings.apiUrl || process.env.COUPI_API_URL)
    : coupiSettings.enabled === true && Boolean(coupiSettings.merchantId) &&
      Boolean(coupiSettings.apiUrl || process.env.COUPI_API_URL) ||
      (process.env.COUPI_ENABLED === 'true' && Boolean(process.env.COUPI_MERCHANT_ID && process.env.COUPI_API_URL));
  const available = [
    ...(razorpayExplicitlyEnabled && razorpay.enabled && razorpay.keyId && razorpay.keySecret ? ['razorpay'] : []),
    ...(coupiExplicitlyEnabled && coupi.enabled && coupi.apiUrl && coupi.merchantId ? ['coupi'] : []),
  ];
  const preferred = clean(selectionSnap.data()?.gateway, 20).toLowerCase();
  if (preferred && preferred !== 'auto') {
    if (!available.includes(preferred)) throw new Error('The configured BASKPS admission gateway is not enabled for this branch.');
    return preferred as 'razorpay' | 'coupi';
  }
  if (available.length === 1) return available[0] as 'razorpay' | 'coupi';
  if (available.length === 0) throw new Error('No explicitly enabled SGPC Ledger payment gateway is configured for the BASKPS branch.');
  // Automatic priority when both branch gateways are enabled: Razorpay first,
  // then COUPI. A valid explicit preference in baskps_admission_payment_config
  // overrides this default without exposing credentials to the public website.
  return available[0] as 'razorpay' | 'coupi';
}

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

export async function POST(req: Request) {
  const rate = checkRateLimit(`baskps_reg_pay_${getRequestClientIp(req)}`, 5, 10 * 60_000);
  if (!rate.allowed) {
    return publicJson(req, { success: false, error: 'Too many payment attempts. Please try again later.' }, 429, 'no-store');
  }

  try {
    const db = getAdminDb();
    if (!db) return publicJson(req, { success: false, error: 'Admission payment service is temporarily unavailable.' }, 503, 'no-store');

    const body = await req.json().catch(() => ({}));
    const inquiryId = clean(body?.inquiryId, 160);
    const phone = clean(body?.phone, 24).replace(/\D/g, '');
    if (!inquiryId || phone.length < 10) {
      return publicJson(req, { success: false, error: 'A valid enquiry reference and registered phone number are required.' }, 400, 'no-store');
    }

    const inquirySnap = await db.collection('school_inquiries').doc(inquiryId).get();
    if (!inquirySnap.exists) return publicJson(req, { success: false, error: 'Admission enquiry not found.' }, 404, 'no-store');
    const inquiry = inquirySnap.data() || {};
    const storedPhone = String(inquiry.phone || '').replace(/\D/g, '');
    if (String(inquiry.branchId || '') !== BASKPS_PRIMARY_BRANCH_ID || storedPhone !== phone) {
      return publicJson(req, { success: false, error: 'Enquiry reference or phone verification did not match.' }, 403, 'no-store');
    }

    const publicConfig = await getBaskpsPublishedConfig(db);
    const fee = Number(publicConfig.admissionRegistrationFee);
    const amountPaise = Math.round(fee * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > 10_000_000) {
      return publicJson(req, { success: false, error: 'Admission registration fee has not been configured by the school. Please contact the office.' }, 409, 'no-store');
    }

    const existing = await db.collection('admission_registration_payments')
      .where('inquiryId', '==', inquiryId).where('status', '==', 'pending').limit(1).get();
    if (!existing.empty) {
      const pending = existing.docs[0].data();
      if (Number(pending.amountPaise) === amountPaise &&
          ((pending.gateway === 'razorpay' && pending.orderId && pending.keyId) ||
           (pending.gateway === 'coupi' && pending.checkoutUrl))) {
        return publicJson(req, {
          success: true, paymentId: existing.docs[0].id, gateway: pending.gateway,
          amount: fee, amountPaise, checkoutUrl: pending.checkoutUrl || null,
          orderId: pending.orderId || null, keyId: pending.keyId || null,
          currency: 'INR',
        }, 200, 'no-store');
      }
    }

    const gateway = await selectGateway(db);
    const paymentRef = db.collection('admission_registration_payments').doc();
    const merchantOrderId = `BASKPS-REG-${paymentRef.id}`;
    const now = new Date().toISOString();
    let checkoutUrl = '';
    let keyId = '';
    let providerOrderId = merchantOrderId;
    let providerPaymentId = '';

    if (gateway === 'razorpay') {
      const order = await createRazorpayOrder({
        amountInPaise: amountPaise,
        receiptId: merchantOrderId,
        branchId: BASKPS_PRIMARY_BRANCH_ID,
        notes: { purpose: 'BASKPS admission registration', inquiryId, branchId: BASKPS_PRIMARY_BRANCH_ID },
      });
      providerOrderId = order.orderId;
      keyId = order.keyId;
    } else {
      const session = await createCoupiPaymentSession({
        orderId: merchantOrderId,
        amountInPaise: amountPaise,
        branchId: BASKPS_PRIMARY_BRANCH_ID,
        customer: {
          fullName: clean(inquiry.parentName || inquiry.studentName, 120),
          phoneNumber: clean(inquiry.phone, 24),
          email: clean(inquiry.email, 160),
        },
        returnUrl: `https://baskps.vercel.app/?admissionPayment=return&paymentId=${paymentRef.id}`,
        metadata: { purpose: 'baskps_admission_registration', inquiryId, branchId: BASKPS_PRIMARY_BRANCH_ID },
        idempotencyKey: `baskps-reg-${paymentRef.id}`,
      });
      providerOrderId = session.orderId;
      providerPaymentId = clean(session.paymentId, 160);
      checkoutUrl = session.checkoutUrl || '';
      if (!providerPaymentId || !checkoutUrl || providerPaymentId.startsWith('cpi_')) {
        return publicJson(req, {
          success: false,
          error: 'COUPI did not return a provider-hosted registration checkout session. The generic fee fallback is disabled for admission registration.',
        }, 502, 'no-store');
      }
    }

    await paymentRef.set({
      id: paymentRef.id,
      purpose: 'baskps_admission_registration',
      inquiryId,
      inquiryNo: clean(inquiry.inquiryNo, 40),
      branchId: BASKPS_PRIMARY_BRANCH_ID,
      studentName: clean(inquiry.studentName, 120),
      parentName: clean(inquiry.parentName, 120),
      phone: storedPhone,
      amount: fee,
      amountPaise,
      currency: 'INR',
      gateway,
      orderId: providerOrderId,
      providerPaymentId: providerPaymentId || null,
      keyId: keyId || null,
      checkoutUrl: checkoutUrl || null,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    return publicJson(req, {
      success: true, paymentId: paymentRef.id, gateway, amount: fee,
      amountPaise, currency: 'INR', orderId: providerOrderId,
      keyId: keyId || null, checkoutUrl: checkoutUrl || null,
    }, 201, 'no-store');
  } catch (error) {
    console.error('[BASKPS admission registration payment]', error);
    return publicJson(req, { success: false, error: error instanceof Error ? error.message : 'Unable to start registration payment.' }, 503, 'no-store');
  }
}
