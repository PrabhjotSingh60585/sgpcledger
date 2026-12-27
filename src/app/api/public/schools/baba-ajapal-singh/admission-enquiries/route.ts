import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_PRIMARY_BRANCH_ID,
  BASKPS_SCHOOL_NAME,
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

export async function POST(req: Request) {
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`baskps_enq_${ip}`, 5, 10 * 60_000);
  if (!rl.allowed) {
    return publicJson(
      req,
      { success: false, error: 'Too many enquiries submitted. Please try again later.' },
      429,
      'no-store'
    );
  }

  try {
    const db = getAdminDb();
    if (!db) {
      return publicJson(req, { success: false, error: 'Enquiry service is temporarily unavailable.' }, 503, 'no-store');
    }

    // Honor central admin emergency pause toggle (fail soft if config doc is absent).
    try {
      const ctrlSnap = await db.collection('website_emergency_controls').doc(BASKPS_PRIMARY_BRANCH_ID).get();
      if (ctrlSnap.exists && ctrlSnap.data()?.enquiriesPaused === true) {
        const msg = cleanText(ctrlSnap.data()?.maintenanceMessageEn, 300) ||
          'Online admission enquiries are temporarily paused by the school administration.';
        return publicJson(req, { success: false, paused: true, error: msg }, 503, 'no-store');
      }
    } catch {
      // fail soft so a missing/transient read never blocks genuine parents
    }

    const body = await req.json().catch(() => ({}));

    // Honeypot anti-spam field: bots fill this hidden field; genuine visitors leave it empty.
    if (cleanText(body?.website, 200)) {
      return publicJson(req, { success: true, message: 'Enquiry received.' }, 200, 'no-store');
    }

    const studentName = cleanText(body?.studentName, 120);
    const parentName = cleanText(body?.parentName, 120);
    const phone = cleanText(body?.phone, 20).replace(/[^0-9+\-\s]/g, '');
    const classApplyingFor = cleanText(body?.classApplyingFor || body?.class, 100);
    const session = cleanText(body?.session || body?.academicSession, 32);
    const email = cleanText(body?.email, 160).toLowerCase();
    const city = cleanText(body?.city, 100);
    const dateOfBirth = cleanText(body?.dateOfBirth, 32);
    const previousSchool = cleanText(body?.previousSchool, 160);
    const transportRequirement = cleanText(body?.transportRequirement, 60);
    const message = cleanText(body?.message, 1500);
    const utmSource = cleanText(body?.utmSource || body?.utm_source, 80);
    const utmMedium = cleanText(body?.utmMedium || body?.utm_medium, 80);
    const utmCampaign = cleanText(body?.utmCampaign || body?.utm_campaign, 120);

    if (
      studentName.length < 2 ||
      parentName.length < 2 ||
      phone.replace(/\D/g, '').length < 10 ||
      !classApplyingFor
    ) {
      return publicJson(
        req,
        {
          success: false,
          error: 'Please provide student name, parent name, a valid 10-digit phone number, and class applying for.',
        },
        400,
        'no-store'
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return publicJson(req, { success: false, error: 'Please enter a valid email address.' }, 400, 'no-store');
    }

    const phoneDigits = phone.replace(/\D/g, '');
    const nowMs = Date.now();
    const cutoffIso = new Date(nowMs - 24 * 60 * 60_000).toISOString();

    // Safe duplicate detection within 24 hours for the same branch, student, class & phone.
    // Never block a genuine parent enquiry if the duplicate-check query transiently fails.
    try {
      const existingSnap = await db
        .collection('school_inquiries')
        .where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID)
        .limit(100)
        .get();

      const duplicateDoc = existingSnap.docs.find((d) => {
        const data = d.data() || {};
        if (String(data.createdAt || '') < cutoffIso) return false;
        const dPhone = String(data.phone || '').replace(/\D/g, '');
        const dStudent = String(data.studentName || '').trim().toLowerCase();
        const dClass = String(data.classApplyingFor || '').trim().toLowerCase();
        return (
          dPhone === phoneDigits &&
          dStudent === studentName.toLowerCase() &&
          dClass === classApplyingFor.toLowerCase()
        );
      });

      if (duplicateDoc) {
        const dupData = duplicateDoc.data() || {};
        return publicJson(
          req,
          {
            success: true,
            duplicate: true,
            inquiryId: duplicateDoc.id,
            inquiryNo: String(dupData.inquiryNo || ''),
            message: 'An identical admission enquiry was already received within the last 24 hours.',
          },
          200,
          'no-store'
        );
      }
    } catch (dupErr) {
      console.warn('[Public API /baba-ajapal-singh/admission-enquiries] duplicate check skipped:', dupErr);
    }

    const inquiryNo = `ENQ-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const now = new Date(nowMs).toISOString();

    // Branch identity is strictly pinned server-side — ignores any caller-supplied branchId.
    const docRef = await db.collection('school_inquiries').add({
      inquiryNo,
      studentName,
      parentName,
      phone,
      email,
      institutionType: 'school',
      schoolName: BASKPS_SCHOOL_NAME,
      collegeName: '',
      branchId: BASKPS_PRIMARY_BRANCH_ID,
      schoolSlug: BASKPS_SLUG,
      classApplyingFor,
      session: session || null,
      dateOfBirth: dateOfBirth || null,
      previousSchool: previousSchool || null,
      transportRequirement: transportRequirement || null,
      city,
      message,
      status: 'New',
      crmStage: 'new_enquiry',
      assignedToUid: null,
      nextFollowUpAt: null,
      communicationLog: [],
      utmSource: utmSource || null,
      utmMedium: utmMedium || null,
      utmCampaign: utmCampaign || null,
      source: 'BASKPS Public Website',
      followUpStatus: 'Pending',
      consentToContact: body?.consentToContact === true,
      createdAt: now,
      updatedAt: now,
    });

    return publicJson(
      req,
      {
        success: true,
        inquiryId: docRef.id,
        inquiryNo,
        message: 'Admission enquiry submitted successfully.',
      },
      201,
      'no-store'
    );
  } catch (err) {
    const rawCode =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const safeCode = rawCode.replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 48) || undefined;
    console.error('[Public API /baba-ajapal-singh/admission-enquiries]', safeCode || err);
    return publicJson(
      req,
      {
        success: false,
        error: 'Unable to submit admission enquiry right now.',
        ...(safeCode ? { errorCode: safeCode } : {}),
      },
      500,
      'no-store'
    );
  }
}
