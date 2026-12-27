import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';
import {
  ENQUIRY_CRM_STAGES,
  type EnquiryCrmStage,
} from '@/lib/school-admissions-intelligence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STAGES = new Set<EnquiryCrmStage>(ENQUIRY_CRM_STAGES);

async function authorizeSchool(req: Request, requestedSlug?: string | null) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 }),
    };
  }
  const isCentral = principal.isSuperAdmin || principal.isAdmin;
  const userKeys = [
    principal.uid,
    principal.authEmail,
    principal.profile?.branchId,
    principal.profile?.branchCode,
  ].filter(Boolean) as string[];
  const tenants = await listAuthorizedSchoolTenants(userKeys, isCentral);
  const slug = cleanText(requestedSlug, 80).toLowerCase();
  const tenant = slug ? tenants.find((t) => t.slug === slug) : tenants[0];
  if (!tenant) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, error: 'Not authorized for this school.' }, { status: 403 }),
    };
  }
  return { ok: true as const, principal, tenant };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  try {
    const snap = await db
      .collection('school_inquiries')
      .where('branchId', '==', auth.tenant.branchId)
      .limit(300)
      .get();

    const nowDate = new Date().toISOString().slice(0, 10);
    const stageCounts: Record<EnquiryCrmStage, number> = {
      new_enquiry: 0,
      contact_pending: 0,
      contacted: 0,
      visit_scheduled: 0,
      application_received: 0,
      documents_pending: 0,
      admission_confirmed: 0,
      closed: 0,
    };

    const items = snap.docs
      .map((d) => {
        const data = d.data() || {};
        const rawStage = String(data.crmStage || 'new_enquiry') as EnquiryCrmStage;
        const crmStage: EnquiryCrmStage = ALLOWED_STAGES.has(rawStage) ? rawStage : 'new_enquiry';
        stageCounts[crmStage] = (stageCounts[crmStage] || 0) + 1;
        const nextFollowUpAt = cleanText(data.nextFollowUpAt, 32) || null;
        const isOverdue = Boolean(
          nextFollowUpAt &&
            nextFollowUpAt.slice(0, 10) < nowDate &&
            crmStage !== 'admission_confirmed' &&
            crmStage !== 'closed'
        );
        return {
          id: d.id,
          inquiryNo: cleanText(data.inquiryNo, 48),
          studentName: cleanText(data.studentName, 120),
          parentName: cleanText(data.parentName, 120),
          phone: cleanText(data.phone, 24),
          classApplyingFor: cleanText(data.classApplyingFor, 60),
          session: cleanText(data.session, 24) || null,
          crmStage,
          nextFollowUpAt,
          isOverdue,
          assignedToUid: cleanText(data.assignedToUid, 120) || null,
          utmSource: cleanText(data.utmSource, 80) || null,
          utmCampaign: cleanText(data.utmCampaign, 120) || null,
          createdAt: cleanText(data.createdAt, 64),
          communicationLogCount: Array.isArray(data.communicationLog) ? data.communicationLog.length : 0,
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

    const overdueCount = items.filter((i) => i.isOverdue).length;

    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      total: items.length,
      overdueCount,
      stageCounts,
      enquiries: items,
    });
  } catch (err) {
    console.error('[GET /api/website-cms/enquiry-crm]', err);
    return NextResponse.json({ success: false, error: 'Failed to load enquiries.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const inquiryId = cleanText(body?.inquiryId, 120);
  if (!inquiryId) {
    return NextResponse.json({ success: false, error: 'Missing inquiryId.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  try {
    const docRef = db.collection('school_inquiries').doc(inquiryId);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 });
    }
    const existing = snap.data() || {};
    if (String(existing.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden for this branch.' }, { status: 403 });
    }

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (body?.crmStage && ALLOWED_STAGES.has(body.crmStage as EnquiryCrmStage)) {
      patch.crmStage = body.crmStage;
    }
    if ('nextFollowUpAt' in body) {
      patch.nextFollowUpAt = cleanText(body.nextFollowUpAt, 32) || null;
    }
    if ('assignedToUid' in body) {
      patch.assignedToUid = cleanText(body.assignedToUid, 120) || null;
    }
    const note = cleanText(body?.note, 500);
    if (note) {
      const prevLog = Array.isArray(existing.communicationLog) ? existing.communicationLog : [];
      patch.communicationLog = [
        ...prevLog.slice(-49),
        {
          note,
          at: new Date().toISOString(),
          byUid: auth.principal.uid,
          byEmail: auth.principal.authEmail || '',
        },
      ];
    }

    await docRef.set(patch, { merge: true });
    return NextResponse.json({ success: true, inquiryId, updatedAt: patch.updatedAt });
  } catch (err) {
    console.error('[PATCH /api/website-cms/enquiry-crm]', err);
    return NextResponse.json({ success: false, error: 'Failed to update enquiry.' }, { status: 500 });
  }
}
