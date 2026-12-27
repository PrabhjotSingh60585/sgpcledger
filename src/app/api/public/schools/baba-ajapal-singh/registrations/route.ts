import { randomBytes } from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_PRIMARY_BRANCH_ID,
  BASKPS_SLUG,
  checkRateLimit,
  cleanText,
  getRequestClientIp,
  publicJson,
  publicOptions,
} from '@/lib/public-school-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'admission_registrations';

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

/**
 * Online Admission Registration (Batch C).
 * - Creates a unique registration reference (REG-YYYY-XXXXXX).
 * - Payment status ALWAYS starts as 'pending_verification' — never trusts browser payment success.
 * - Registration fees stay strictly isolated from regular tuition fee collections.
 * - Does NOT automatically mark an applicant as admitted.
 */
export async function POST(req: Request) {
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`baskps_reg_post_${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests. Please retry shortly.' }, 429, 'no-store');
  }

  const db = getAdminDb();
  if (!db) {
    return publicJson(req, { success: false, error: 'Registration service unavailable.' }, 503, 'no-store');
  }

  try {
    // Honour emergency kill-switch if enabled in Website Management Centre
    const emerSnap = await db.collection('system_settings').doc(`website_emergency_${BASKPS_PRIMARY_BRANCH_ID}`).get();
    if (emerSnap.exists && emerSnap.data()?.enquiriesPaused === true) {
      return publicJson(req, { success: false, error: 'Online registrations are temporarily paused by the school.' }, 503, 'no-store');
    }

    const body = await req.json().catch(() => ({}));
    const studentName = cleanText(body?.studentName, 120);
    const parentName = cleanText(body?.parentName, 120);
    const phone = cleanText(body?.phone, 24);
    const classApplyingFor = cleanText(body?.classApplyingFor, 40);
    const session = cleanText(body?.academicSession || body?.session || '2027-28', 24);
    const dob = cleanText(body?.dateOfBirth, 24);
    const consent = body?.consentToContact === true;

    const digits = phone.replace(/\D/g, '');
    if (!studentName || !parentName || digits.length < 7 || !classApplyingFor || !consent) {
      return publicJson(
        req,
        { success: false, error: 'Student name, parent name, valid phone, class, and consent are required.' },
        400,
        'no-store'
      );
    }

    const year = new Date().getFullYear();
    const token = randomBytes(3).toString('hex').toUpperCase();
    const registrationNo = `REG-${year}-${token}`;
    const now = new Date().toISOString();

    const record = {
      registrationNo,
      schoolSlug: BASKPS_SLUG,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
      academicSession: session,
      classApplyingFor,
      studentName,
      dateOfBirth: dob || null,
      parentName,
      phone,
      phoneLast4: digits.slice(-4),
      email: cleanText(body?.email, 160) || null,
      previousSchool: cleanText(body?.previousSchool, 160) || null,
      // Payment & admission separation guardrails
      feeCategory: 'admission_registration',
      paymentStatus: 'pending_verification',
      paymentVerifiedByServer: false,
      paymentTransactionRef: null,
      admissionStatus: 'registered',
      consentToContact: true,
      utmSource: cleanText(body?.utmSource, 80) || null,
      utmMedium: cleanText(body?.utmMedium, 80) || null,
      utmCampaign: cleanText(body?.utmCampaign, 80) || null,
      createdAt: now,
    };

    const ref = await db.collection(COLLECTION).add(record);
    return publicJson(
      req,
      {
        success: true,
        id: ref.id,
        registrationNo,
        paymentStatus: 'pending_verification',
        admissionStatus: 'registered',
        message: 'Registration recorded. Fee verification must be completed server-side via the enabled branch payment gateway.',
      },
      201,
      'no-store'
    );
  } catch (err) {
    console.error('[POST /api/public/schools/baba-ajapal-singh/registrations]', err);
    return publicJson(req, { success: false, error: 'Failed to submit registration.' }, 500, 'no-store');
  }
}

export async function GET(req: Request) {
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`baskps_reg_get_${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests.' }, 429, 'no-store');
  }

  const url = new URL(req.url);
  const refNo = cleanText(url.searchParams.get('ref'), 40).toUpperCase();
  const phoneLast4 = cleanText(url.searchParams.get('phone'), 10).replace(/\D/g, '').slice(-4);
  if (!refNo || phoneLast4.length < 4) {
    return publicJson(req, { success: false, error: 'Registration reference and last 4 phone digits are required.' }, 400, 'no-store');
  }

  const db = getAdminDb();
  if (!db) {
    return publicJson(req, { success: false, error: 'Service unavailable.' }, 503, 'no-store');
  }

  try {
    const snap = await db
      .collection(COLLECTION)
      .where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID)
      .where('registrationNo', '==', refNo)
      .limit(2)
      .get();

    const doc = snap.docs.find((d) => String(d.data()?.phoneLast4 || '') === phoneLast4);
    if (!doc) {
      return publicJson(req, { success: false, error: 'No matching registration found.' }, 404, 'no-store');
    }
    const r = doc.data() || {};
    return publicJson(
      req,
      {
        success: true,
        registration: {
          registrationNo: r.registrationNo,
          academicSession: r.academicSession,
          classApplyingFor: r.classApplyingFor,
          paymentStatus: r.paymentStatus || 'pending_verification',
          admissionStatus: r.admissionStatus || 'registered',
          createdAt: r.createdAt || null,
        },
      },
      200,
      'no-store'
    );
  } catch (err) {
    console.error('[GET /api/public/schools/baba-ajapal-singh/registrations]', err);
    return publicJson(req, { success: false, error: 'Unable to fetch registration status.' }, 500, 'no-store');
  }
}
