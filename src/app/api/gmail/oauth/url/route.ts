import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { generateAuthUrl, getBranchGmailConnections } from '@/lib/gmail/gmail-oauth-service';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || 'central';
    const purpose = (searchParams.get('purpose') as any) || 'both';
    const institutionName = searchParams.get('institutionName') || 'SGPC Institution';
    const principal = await authorizeGmailBranch(request, branchId);
    if (!canManageGmail(principal.role)) return NextResponse.json({ success: false, error: 'Only authorised institution managers can connect Gmail.' }, { status: 403 });
    const userId = principal.uid;
    if (!['banking', 'communication', 'both', 'forms'].includes(purpose)) return NextResponse.json({ success: false, error: 'Invalid Gmail permission purpose.' }, { status: 400 });

    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    const proto = request.headers.get('x-forwarded-proto') || (request.url.startsWith('https') ? 'https' : 'http');
    const runtimeOrigin = host ? `${proto}://${host}` : undefined;

    const existingConnections = purpose === 'forms' ? await getBranchGmailConnections(branchId) : [];
    const existingInstitutionalAccount = existingConnections.find(connection => connection.status === 'Connected' && connection.hasRefreshToken);

    const result = generateAuthUrl({
      branchId,
      purpose,
      institutionName,
      userId,
      loginHint: existingInstitutionalAccount?.email,
      requestOrigin: runtimeOrigin,
      desktop: request.headers.get('x-sgpc-desktop-oauth') === '1',
    });

    return NextResponse.json({ success: true, url: result.url, isConfigured: result.isConfigured, error: result.error });
  } catch (err: any) {
    console.error('[API /api/gmail/oauth/url] Error:', err);
    const message = String(err?.message || 'Failed to generate OAuth URL.');
    const isQuotaError = /resource_exhausted|quota exceeded|too many requests/i.test(message);
    return NextResponse.json(
      {
        success: false,
        error: isQuotaError
          ? 'Firebase project quota is temporarily exhausted during the authorization check.'
          : message,
      },
      { status: isQuotaError ? 503 : 500 }
    );
  }
}

