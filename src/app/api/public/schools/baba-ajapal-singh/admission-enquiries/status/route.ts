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

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

/**
 * GET /api/public/schools/baba-ajapal-singh/admission-enquiries/status?ref=ENQ-XXXX&phone=XXXX
 *
 * Requires both exact `inquiryNo` AND matching phone digits (full 10+ digits or last 4 digits)
 * so random visitors cannot enumerate enquiries. Returns ONLY non-private status fields.
 */
export async function GET(req: Request) {
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`baskps_enq_status_${ip}`, 20, 10 * 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many status checks. Please try again later.' }, 429, 'no-store');
  }

  try {
    const { searchParams } = new URL(req.url);
    const ref = cleanText(searchParams.get('ref') || searchParams.get('inquiryNo'), 40).toUpperCase();
    const phoneInput = cleanText(searchParams.get('phone'), 20).replace(/\D/g, '');

    if (!ref || !/^ENQ-\d{4}-[A-Z0-9]{4,12}$/.test(ref)) {
      return publicJson(
        req,
        { success: false, error: 'Provide a valid enquiry reference (e.g., ?ref=ENQ-2026-AB12CD&phone=1234).' },
        400,
        'no-store'
      );
    }

    if (phoneInput.length < 4) {
      return publicJson(
        req,
        { success: false, error: 'Provide the registered phone number or its last 4 digits to verify tracking.' },
        400,
        'no-store'
      );
    }

    const db = getAdminDb();
    if (!db) {
      return publicJson(req, { success: false, error: 'Enquiry tracking service is temporarily unavailable.' }, 503, 'no-store');
    }

    const snap = await db
      .collection('school_inquiries')
      .where('inquiryNo', '==', ref)
      .limit(5)
      .get();

    const matched = snap.docs.find((d) => {
      const data = d.data() || {};
      if (String(data.branchId || '') !== BASKPS_PRIMARY_BRANCH_ID) return false;
      const storedDigits = String(data.phone || '').replace(/\D/g, '');
      if (!storedDigits) return false;
      return storedDigits === phoneInput || (phoneInput.length === 4 && storedDigits.endsWith(phoneInput));
    });

    if (!matched) {
      return publicJson(
        req,
        { success: false, error: 'No matching admission enquiry found for that reference and phone verification.' },
        404,
        'no-store'
      );
    }

    const data = matched.data() || {};
    return publicJson(
      req,
      {
        success: true,
        enquiry: {
          slug: BASKPS_SLUG,
          inquiryNo: String(data.inquiryNo || ref),
          status: cleanText(data.status || 'New', 40),
          followUpStatus: cleanText(data.followUpStatus || 'Pending', 40),
          classApplyingFor: cleanText(data.classApplyingFor || '', 80),
          session: data.session ? cleanText(data.session, 32) : null,
          createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
        },
      },
      200,
      'no-store'
    );
  } catch (err) {
    console.error('[Public API /baba-ajapal-singh/admission-enquiries/status]', err);
    return publicJson(req, { success: false, error: 'Unable to check enquiry status right now.' }, 500, 'no-store');
  }
}
