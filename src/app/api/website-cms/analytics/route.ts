import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';
import { ENQUIRY_CRM_STAGES, ENQUIRY_CRM_STAGE_LABELS, type EnquiryCrmStage } from '@/lib/school-admissions-intelligence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const [inqSnap, campSnap] = await Promise.all([
      db.collection('school_inquiries').where('branchId', '==', auth.tenant.branchId).limit(500).get(),
      db.collection('website_campaigns').where('branchId', '==', auth.tenant.branchId).limit(100).get(),
    ]);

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
    const sourceMap = new Map<string, number>();
    const campaignMap = new Map<string, number>();

    inqSnap.docs.forEach((d) => {
      const r = d.data() || {};
      const stageRaw = cleanText(r.crmStage || 'new_enquiry', 40) as EnquiryCrmStage;
      const stage = ENQUIRY_CRM_STAGES.includes(stageRaw) ? stageRaw : 'new_enquiry';
      stageCounts[stage] += 1;

      const source = cleanText(r.utmSource || r.source || 'direct', 60).toLowerCase() || 'direct';
      sourceMap.set(source, (sourceMap.get(source) || 0) + 1);

      const campaign = cleanText(r.utmCampaign || '', 80).toLowerCase();
      if (campaign) {
        campaignMap.set(campaign, (campaignMap.get(campaign) || 0) + 1);
      }
    });

    const totalEnquiries = inqSnap.size;
    const confirmed = stageCounts.admission_confirmed;
    const conversionRate = totalEnquiries > 0 ? Math.round((confirmed / totalEnquiries) * 1000) / 10 : 0;

    const funnel = ENQUIRY_CRM_STAGES.map((stage) => ({
      stage,
      label: ENQUIRY_CRM_STAGE_LABELS[stage],
      count: stageCounts[stage],
      sharePercent: totalEnquiries > 0 ? Math.round((stageCounts[stage] / totalEnquiries) * 100) : 0,
    }));

    const topSources = Array.from(sourceMap.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topCampaigns = Array.from(campaignMap.entries())
      .map(([campaign, count]) => ({ campaign, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      metrics: {
        totalEnquiries,
        confirmedAdmissions: confirmed,
        conversionRate,
        activeCampaignsCount: campSnap.size,
      },
      funnel,
      topSources,
      topCampaigns,
    });
  } catch (err) {
    console.error('[GET /api/website-cms/analytics]', err);
    return NextResponse.json({ success: false, error: 'Failed to load admission analytics.' }, { status: 500 });
  }
}
