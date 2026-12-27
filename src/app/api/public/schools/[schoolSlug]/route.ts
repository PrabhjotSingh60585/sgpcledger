import { getAdminDb } from '@/lib/firebase-admin';
import {
  checkRateLimit,
  cleanText,
  getPublishedBaskpsProfile,
  getRequestClientIp,
  publicJson,
  publicOptions,
  BASKPS_SLUG,
} from '@/lib/public-school-api';
import { resolveSchoolTenant } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

export async function GET(
  req: Request,
  context: { params: Promise<{ schoolSlug: string }> }
) {
  const { schoolSlug } = await context.params;
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`school_profile_${schoolSlug}_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests. Please retry shortly.' }, 429, 'no-store');
  }

  try {
    const tenant = await resolveSchoolTenant(schoolSlug);
    if (!tenant) {
      return publicJson(req, { success: false, error: 'School website not found.' }, 404, 'no-store');
    }

    if (tenant.slug === BASKPS_SLUG) {
      const profile = await getPublishedBaskpsProfile();
      return publicJson(req, { success: true, school: profile });
    }

    const db = getAdminDb();
    if (!db) {
      return publicJson(req, { success: false, error: 'School profile is temporarily unavailable.' }, 503, 'no-store');
    }

    const doc = await db.collection('system_settings').doc(tenant.cmsConfigDocId).get();
    const data = doc.exists ? doc.data() || {} : {};
    if (data.workflowStatus && data.workflowStatus !== 'published') {
      return publicJson(req, { success: false, error: 'School profile is not published yet.' }, 404, 'no-store');
    }

    return publicJson(req, {
      success: true,
      school: {
        slug: tenant.slug,
        schoolName: cleanText(data.schoolName || tenant.schoolName, 180),
        punjabiName: cleanText(data.punjabiName || tenant.punjabiName, 200),
        city: cleanText(data.city, 100) || null,
        address: cleanText(data.address, 300) || null,
        phone: cleanText(data.phone, 40) || null,
        email: cleanText(data.email, 160) || null,
        websiteUrl: cleanText(data.websiteUrl || tenant.defaultWebsiteUrl, 240) || null,
        updatedAt: cleanText(data.updatedAt, 64) || null,
      },
    });
  } catch (err) {
    console.error('[Public API /schools/[schoolSlug]]', err);
    return publicJson(req, { success: false, error: 'School profile is temporarily unavailable.' }, 503, 'no-store');
  }
}
