import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AUDIT_COLLECTION = 'website_audit_logs';

export async function GET(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }

  const isCentral = principal.isSuperAdmin || principal.isAdmin;
  const userKeys = [
    principal.uid,
    principal.authEmail,
    principal.profile?.branchId,
    principal.profile?.branchCode,
  ].filter(Boolean) as string[];
  const tenants = await listAuthorizedSchoolTenants(userKeys, isCentral);

  const url = new URL(req.url);
  const slug = cleanText(url.searchParams.get('school'), 80).toLowerCase();
  const tenant = slug ? tenants.find((t) => t.slug === slug) : tenants[0];
  if (!tenant) {
    return NextResponse.json({ success: false, error: 'Not authorized for this school.' }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const snap = await db
      .collection(AUDIT_COLLECTION)
      .where('branchId', '==', tenant.branchId)
      .limit(100)
      .get();

    const logs = snap.docs
      .map((d) => {
        const r = d.data() || {};
        return {
          id: d.id,
          action: cleanText(r.action, 80),
          schoolSlug: cleanText(r.schoolSlug, 80),
          actorEmail: cleanText(r.actorEmail, 160),
          before: r.before || null,
          after: r.after || null,
          timestamp: cleanText(r.timestamp, 64),
        };
      })
      .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));

    return NextResponse.json({ success: true, schoolSlug: tenant.slug, logs });
  } catch (err) {
    console.error('[GET /api/website-cms/audit-logs]', err);
    return NextResponse.json({ success: false, error: 'Failed to load audit logs.' }, { status: 500 });
  }
}
