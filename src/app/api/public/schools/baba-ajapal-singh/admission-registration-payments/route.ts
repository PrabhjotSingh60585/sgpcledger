import { NextResponse } from 'next/server';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import { BASKPS_PRIMARY_BRANCH_ID, BASKPS_PUBLIC_CONFIG_DOC, checkRateLimit, getRequestClientIp, publicOptions, publicJson, getBaskpsPublishedConfig } from '@/lib/public-school-api';
import { getRazorpayCredentials, createRazorpayOrder } from '@/lib/razorpay-server';
import { getCoupiCredentials, createCoupiPaymentSession } from '@/lib/coupi-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

function clean(value: unknown, max = 160) {
  return String(value ?? '').trim().slice(0, max);
}

async function selectGateway(db: Firestore) {
  const [razorpay, coupi, selectionSnap] = await Promise.all([
    getRazorpayCredentials(BASKPS_PRIMARY_BRANCH_ID),
    getCoupiCredentials(BASKPS_PRIMARY_BRANCH_ID),
    db.collection('system_settings').doc('baskps_admission_payment_config').get(),
  ]);
  const available = [
    ...(razorpay.enabled && razorpay.keyId && razorpay.keySecret ? ['razorpay'] : []),
    ...(coupi.enabled && coupi.apiUrl && coupi.merchantId ? ['coupi'] : []),
  ];
  const preferred = clean(selectionSnap.data()?.gateway, 20).toLowerCase();
  if (preferred && preferred !== 'auto') {
    if (!available.includes(preferred)) throw new Error('The configured BASKPS admission gateway is not enabled for this branch.');
    return preferred as 'razorpay' | 'coupi';
  }
  if (available.length === 1) return available[0] as 'razorpay' | 'coupi';
  if (available.length === 0) throw new Error('No enabled SGPC Ledger payment gateway is configured for the BASKPS branch.');
  throw new Error('Both payment gateways are enabled. Select the preferred BASKPS admission gateway in SGPC Ledger admission payment settings.');
}

export async function POST(req: Request) {
  try {
    const db = getAdminDb();
    if (!db) return json(req, { success: false, error: 'Admission payment service is temporarily unavailable.' }, 503);
    const body = await req.json().catch(() => ({}));
    const inquiryId = clean(body.inquiryId, 160);
    const phone = clean(body.phone, 24).replace(/\\D/g, '');
    if (!inquiryId || phone.length < 10) return json({ success: false, error: 'A valid enquiry reference and registered phone number are required.' }, 400);

    const inquiryRef = db.collection('school_inquiries').doc(inquiryId);
    const inquirySnap = await inquiryRef.get();
    if (!inquirySnap.exists) return json({ success: false, error: 'Admission enquiry not found.' }, 404);
    const inquiry = inquirySnap.data() || {};
    const storedPhone = String(inquiry.phone || '').replace(/\\D/g, '');
    if (String(inquiry.branchId || '') !== BASKPS_PRIMARY_BRANCH_ID || storedPhone !== phone) {
      return json({ success: false, error: 'Enquiry reference or phone verification did not match.' }, 403);
    }

    const publicConfigSnap = await db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC).get();
    const publicConfig = publicConfigSnap.data() || {};
    const fee = Number(publicConfig.admissionRegistrationFee);
    const amountPaise = Math.round(fee * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > 10000000) {
      return json({ success: false, error: 'Admission registration fee has not been configured by the school. Please contact the office.' }, 409);
    }

    const existing = await db.collection('admission_registration_payments')
      .where('inquiryId', '==', inquiryId).where('status', '==', 'pending').limit(1).get();
    if (!existing.empty) {
      const p = existing.docs[0].data();
      if (Number(p.amountPaise) === amountPaise && p.checkoutUrl) {
        return json({ success: true, paymentId: existing.docs[0].id, gateway: p.gateway, amount: fee, amountPaise, checkoutUrl: p.checkoutUrl, orderId: p.orderId || null, keyId: p.keyId || null });
      }
    }

    const gateway = await selectGateway(db);
    const paymentRef = db.collection('admission_registration_payments').doc();
    const orderId = `BASKPS-REG-${paymentRef.id}`;
    const now = new Date().toISOString();
    let checkoutUrl = '';
    let keyId = '';
    let providerOrderId = orderId;\n    let providerPaymentId = '';

    if (gateway === 'razorpay') {
      const order = await createRazorpayOrder({
        amountInPaise,
        receiptId: orderId,
        branchId: BASKPS_PRIMARY_BRANCH_ID,
        notes: { purpose: 'BASKPS admission registration', inquiryId, branchId: BASKPS_PRIMARY_BRANCH_ID },
      });
      providerOrderId = order.orderId;
      keyId = order.keyId;
    } else {
      const session = await createCoupiPaymentSession({
        orderId,
        amountInPaise,
        branchId: BASKPS_PRIMARY_BRANCH_ID,
        customer: { fullName: clean(inquiry.parentName || inquiry.studentName, 120), phoneNumber: clean(inquiry.phone, 24), email: clean(inquiry.email, 160) },
        returnUrl: 'https://baskps.vercel.app/?admissionPayment=return',\n        metadata: { purpose: 'baskps_admission_registration', inquiryId, branchId: BASKPS_PRIMARY_BRANCH_ID },
        idempotencyKey: `baskps-reg-${paymentRef.id}`,
      });
      providerOrderId = session.orderId;
      checkoutUrl = session.checkoutUrl || '';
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
      keyId: keyId || null,
      checkoutUrl: checkoutUrl || null,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    return json({ success: true, paymentId: paymentRef.id, gateway, amount: fee, amountPaise, currency: 'INR', orderId: providerOrderId, keyId: keyId || null, checkoutUrl: checkoutUrl || null });
  } catch (error) {
    console.error('[BASKPS admission registration payment]', error);
    return json({ success: false, error: error instanceof Error ? error.message : 'Unable to start registration payment.' }, 503);
  }
}
