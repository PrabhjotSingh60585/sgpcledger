import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Read/Prepare-only AI Website Assistant.
 * Never mutates Firestore, never publishes changes, and never invents
 * admission vacancies or fee figures.
 */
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

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const command = cleanText(body?.command, 300).toLowerCase();
  if (!command) {
    return NextResponse.json({ success: false, error: 'Please enter a command or question.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const [pagesSnap, mediaSnap, inqSnap, campSnap] = await Promise.all([
      db.collection('website_pages').where('branchId', '==', auth.tenant.branchId).limit(150).get(),
      db.collection('website_media').where('branchId', '==', auth.tenant.branchId).limit(200).get(),
      db.collection('school_inquiries').where('branchId', '==', auth.tenant.branchId).limit(300).get(),
      db.collection('website_campaigns').where('branchId', '==', auth.tenant.branchId).limit(100).get(),
    ]);

    const items: string[] = [];
    let mode: 'read' | 'prepare' = 'read';
    let summary = '';

    if (command.includes('seo') || command.includes('meta')) {
      const missing = pagesSnap.docs
        .map((d) => d.data() || {})
        .filter((p) => !cleanText(p.seo?.metaTitle, 160) || !cleanText(p.seo?.metaDescription, 320))
        .map((p) => `/${cleanText(p.pageSlug, 100)} (${cleanText(p.titleEn, 120)})`);
      summary = missing.length === 0
        ? `All ${pagesSnap.size} dynamic page(s) have SEO title and description.`
        : `Found ${missing.length} page(s) missing SEO metadata.`;
      items.push(...missing);
    } else if (command.includes('duplicate') || command.includes('image') || command.includes('media') || command.includes('alt')) {
      const seen = new Map<string, number>();
      const missingAlt: string[] = [];
      mediaSnap.docs.forEach((d) => {
        const r = d.data() || {};
        const urlKey = cleanText(r.url, 400).toLowerCase();
        if (urlKey) seen.set(urlKey, (seen.get(urlKey) || 0) + 1);
        if (!cleanText(r.altText, 200)) {
          missingAlt.push(`Missing alt text: ${cleanText(r.title || r.url, 120)}`);
        }
      });
      const dupes = Array.from(seen.entries()).filter(([, c]) => c > 1).map(([u, c]) => `Duplicate (${c}×): ${u}`);
      summary = `Media audit: ${mediaSnap.size} asset(s), ${dupes.length} duplicate URL(s), ${missingAlt.length} missing alt text.`;
      items.push(...dupes, ...missingAlt.slice(0, 15));
    } else if (command.includes('unpublished') || command.includes('draft')) {
      const drafts = pagesSnap.docs
        .map((d) => d.data() || {})
        .filter((p) => p.status !== 'published')
        .map((p) => `/${cleanText(p.pageSlug, 100)} [${cleanText(p.status || 'draft', 20)}]`);
      summary = `Found ${drafts.length} unpublished dynamic page(s).`;
      items.push(...drafts);
    } else if (command.includes('prepare') || command.includes('notice') || command.includes('announcement')) {
      mode = 'prepare';
      summary = 'Prepared draft reminder (requires authorised admin review before publishing — no data was changed):';
      items.push('EN: Confirm approved admission dates, fee structure, and eligibility before publishing an announcement.');
      items.push('ਪੰ: ਦਾਖ਼ਲੇ ਦੀ ਮਿਤੀ, ਫੀਸ ਢਾਂਚਾ ਅਤੇ ਯੋਗਤਾ ਦੀ ਪੁਸ਼ਟੀ ਕਰਨ ਤੋਂ ਬਾਅਦ ਹੀ ਸੂਚਨਾ ਪ੍ਰਕਾਸ਼ਿਤ ਕਰੋ।');
    } else if (command.includes('campaign') || command.includes('utm')) {
      summary = `Active/recorded marketing campaigns: ${campSnap.size}.`;
      campSnap.docs.slice(0, 10).forEach((d) => {
        const r = d.data() || {};
        items.push(`${cleanText(r.name, 100)} — utm_campaign=${cleanText(r.slug, 80)}`);
      });
    } else {
      summary = `Snapshot for ${auth.tenant.schoolName}: ${pagesSnap.size} page(s), ${mediaSnap.size} media asset(s), ${inqSnap.size} enquiry record(s), ${campSnap.size} campaign(s).`;
      items.push('Try asking: "Find pages with missing SEO", "Find duplicate images", "Show unpublished pages", or "Prepare announcement".');
    }

    return NextResponse.json({
      success: true,
      mode,
      schoolSlug: auth.tenant.slug,
      summary,
      items,
      notice: 'Read/Prepare only — AI cannot publish changes or alter seat capacities/fees without human approval.',
    });
  } catch (err) {
    console.error('[POST /api/website-cms/ai-assistant]', err);
    return NextResponse.json({ success: false, error: 'Assistant request failed.' }, { status: 500 });
  }
}
