import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TEMPLATES_COLLECTION = 'website_notification_templates';
const LOGS_COLLECTION = 'website_notification_logs';

type Channel = 'email' | 'whatsapp' | 'sms' | 'web_notice';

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

function normalizeChannel(raw: unknown): Channel {
  const c = cleanText(raw, 20).toLowerCase();
  if (c === 'whatsapp' || c === 'sms' || c === 'web_notice') return c;
  return 'email';
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const [tplSnap, logSnap] = await Promise.all([
      db.collection(TEMPLATES_COLLECTION).where('branchId', '==', auth.tenant.branchId).limit(100).get(),
      db.collection(LOGS_COLLECTION).where('branchId', '==', auth.tenant.branchId).limit(50).get(),
    ]);

    const templates = tplSnap.docs
      .map((d) => {
        const r = d.data() || {};
        return {
          id: d.id,
          name: cleanText(r.name, 140),
          channel: normalizeChannel(r.channel),
          category: cleanText(r.category || 'transactional', 40),
          subjectEn: cleanText(r.subjectEn, 180),
          bodyEn: cleanText(r.bodyEn, 2000),
          bodyPa: cleanText(r.bodyPa, 2000),
          requiresConsent: Boolean(r.requiresConsent),
          active: r.active !== false,
          updatedAt: cleanText(r.updatedAt, 64),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    const logs = logSnap.docs
      .map((d) => {
        const r = d.data() || {};
        return {
          id: d.id,
          templateName: cleanText(r.templateName, 140),
          channel: normalizeChannel(r.channel),
          recipientCount: Number(r.recipientCount || 0),
          status: cleanText(r.status || 'queued', 40),
          sentAt: cleanText(r.sentAt, 64),
        };
      })
      .sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1));

    return NextResponse.json({ success: true, schoolSlug: auth.tenant.slug, templates, logs });
  } catch (err) {
    console.error('[GET /api/website-cms/notifications]', err);
    return NextResponse.json({ success: false, error: 'Failed to load notification centre.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const name = cleanText(body?.name, 140);
  const bodyEn = cleanText(body?.bodyEn, 2000);
  if (!name || !bodyEn) {
    return NextResponse.json({ success: false, error: 'Template name and English message body are required.' }, { status: 400 });
  }

  const category = cleanText(body?.category || 'transactional', 40).toLowerCase() === 'promotional'
    ? 'promotional'
    : 'transactional';
  const requiresConsent = category === 'promotional' ? true : Boolean(body?.requiresConsent);

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const now = new Date().toISOString();
    const record = {
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      name,
      channel: normalizeChannel(body?.channel),
      category,
      subjectEn: cleanText(body?.subjectEn, 180),
      bodyEn,
      bodyPa: cleanText(body?.bodyPa, 2000),
      requiresConsent,
      active: body?.active !== false,
      updatedAt: now,
      updatedBy: auth.principal.authEmail || auth.principal.uid,
    };

    const ref = await db.collection(TEMPLATES_COLLECTION).add(record);
    return NextResponse.json({ success: true, id: ref.id, template: { id: ref.id, ...record } }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/website-cms/notifications]', err);
    return NextResponse.json({ success: false, error: 'Failed to save template.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const id = cleanText(url.searchParams.get('id'), 120);
  if (!id) return NextResponse.json({ success: false, error: 'Missing template id.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(TEMPLATES_COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'Template not found.' }, { status: 404 });
    if (String(snap.data()?.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }
    await ref.delete();
    return NextResponse.json({ success: true, id });
  } catch (err) {
    console.error('[DELETE /api/website-cms/notifications]', err);
    return NextResponse.json({ success: false, error: 'Failed to delete template.' }, { status: 500 });
  }
}
