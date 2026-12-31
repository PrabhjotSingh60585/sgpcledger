import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';
import { checkSupabaseWebsiteHealth } from '@/lib/supabase/website-publication-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CheckStatus = 'pass' | 'warn' | 'fail';

interface QaCheckItem {
  id: string;
  category: 'Endpoint' | 'SEO' | 'Media' | 'Pages' | 'Supabase';
  label: string;
  status: CheckStatus;
  detail: string;
}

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

  const checks: QaCheckItem[] = [];
  const checkedAt = new Date().toISOString();

  // 1. Probe school public endpoints using the current request origin
  const origin = url.origin;
  const endpoints = [
    { id: 'ep-profile', label: 'Public School Profile API', path: `/api/public/schools/${auth.tenant.slug}` },
    { id: 'ep-classes', label: 'Public Classes API', path: `/api/public/schools/${auth.tenant.slug}/classes` },
    { id: 'ep-notices', label: 'Public Notices API', path: `/api/public/schools/${auth.tenant.slug}/notices` },
    { id: 'ep-transport', label: 'Public Transport Routes API', path: `/api/public/schools/${auth.tenant.slug}/transport-routes` },
  ];

  await Promise.all(
    endpoints.map(async (ep) => {
      try {
        const res = await fetch(`${origin}${ep.path}`, { cache: 'no-store' });
        checks.push({
          id: ep.id,
          category: 'Endpoint',
          label: ep.label,
          status: res.ok ? 'pass' : 'fail',
          detail: `HTTP ${res.status} — ${ep.path}`,
        });
      } catch (err) {
        checks.push({
          id: ep.id,
          category: 'Endpoint',
          label: ep.label,
          status: 'fail',
          detail: err instanceof Error ? err.message : 'Request failed',
        });
      }
    }),
  );

  // 2. Check Media Library altText & consent coverage
  try {
    const mediaSnap = await db
      .collection('website_media')
      .where('branchId', '==', auth.tenant.branchId)
      .limit(200)
      .get();

    const totalMedia = mediaSnap.size;
    const missingAlt = mediaSnap.docs.filter((d) => !cleanText(d.data()?.altText, 200)).length;
    const missingConsent = mediaSnap.docs.filter((d) => d.data()?.consentVerified === false).length;

    checks.push({
      id: 'media-alt',
      category: 'Media',
      label: 'Media Alt Text Coverage',
      status: missingAlt === 0 ? 'pass' : 'warn',
      detail: totalMedia === 0 ? 'No assets in media library yet.' : `${totalMedia - missingAlt}/${totalMedia} assets have alt text.`,
    });
    checks.push({
      id: 'media-consent',
      category: 'Media',
      label: 'Student/Photo Consent Verification',
      status: missingConsent === 0 ? 'pass' : 'warn',
      detail: missingConsent === 0 ? 'No unverified consent flags found.' : `${missingConsent} asset(s) marked without verified consent.`,
    });
  } catch (err) {
    checks.push({
      id: 'media-err',
      category: 'Media',
      label: 'Media Library Audit',
      status: 'warn',
      detail: err instanceof Error ? err.message : 'Unable to audit media library.',
    });
  }

  // 3. Check Dynamic Pages SEO metadata
  try {
    const pagesSnap = await db
      .collection('website_pages')
      .where('branchId', '==', auth.tenant.branchId)
      .limit(150)
      .get();

    const published = pagesSnap.docs.filter((d) => d.data()?.status === 'published');
    const missingSeo = published.filter((d) => {
      const seo = d.data()?.seo || {};
      return !cleanText(seo.metaTitle, 160) || !cleanText(seo.metaDescription, 320);
    }).length;

    checks.push({
      id: 'pages-seo',
      category: 'Pages',
      label: 'Published Dynamic Pages SEO',
      status: missingSeo === 0 ? 'pass' : 'warn',
      detail:
        published.length === 0
          ? 'No published dynamic pages yet.'
          : missingSeo === 0
            ? `All ${published.length} published page(s) have meta title & description.`
            : `${missingSeo}/${published.length} published page(s) missing meta title or description.`,
    });
  } catch (err) {
    checks.push({
      id: 'pages-err',
      category: 'Pages',
      label: 'Dynamic Pages SEO Audit',
      status: 'warn',
      detail: err instanceof Error ? err.message : 'Unable to audit dynamic pages.',
    });
  }

  // 4. Probe Supabase Website CMS connectivity & latency
  const sbHealth = await checkSupabaseWebsiteHealth();
  checks.push({
    id: 'supabase-connectivity',
    category: 'Supabase',
    label: 'Supabase Website CMS Connectivity',
    status: !sbHealth.configured ? 'warn' : sbHealth.ok ? 'pass' : 'fail',
    detail: !sbHealth.configured
      ? sbHealth.error || 'Not configured.'
      : sbHealth.ok
        ? `Connected to ${sbHealth.host} (${sbHealth.latencyMs} ms).`
        : sbHealth.error || 'Supabase unreachable.',
  });

  const summary = {
    total: checks.length,
    passed: checks.filter((c) => c.status === 'pass').length,
    warnings: checks.filter((c) => c.status === 'warn').length,
    failed: checks.filter((c) => c.status === 'fail').length,
  };

  return NextResponse.json({
    success: true,
    schoolSlug: auth.tenant.slug,
    checkedAt,
    supabase: sbHealth,
    summary,
    checks,
  });
}
