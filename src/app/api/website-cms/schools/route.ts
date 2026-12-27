import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Authenticated multi-school website tenant listing for the
 * SGPC Ledger Website Management Centre (Phase 15).
 */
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

  return NextResponse.json({
    success: true,
    schools: tenants.map((t) => ({
      slug: t.slug,
      schoolName: t.schoolName,
      punjabiName: t.punjabiName,
      branchId: t.branchId,
      defaultWebsiteUrl: t.defaultWebsiteUrl,
      cmsPath: t.cmsPath,
      enabled: t.enabled,
    })),
  });
}
