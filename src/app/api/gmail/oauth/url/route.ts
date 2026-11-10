import { NextRequest, NextResponse } from 'next/server';
import { generateAuthUrl } from '@/lib/gmail/gmail-oauth-service';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || 'central';
    const purpose = (searchParams.get('purpose') as any) || 'both';
    const institutionName = searchParams.get('institutionName') || 'SGPC Institution';
    const principal = await authorizeGmailBranch(request, branchId);
    if (!['admin', 'superadmin', 'super-admin', 'super_admin', 'head_office', 'secretary_education', 'executive', 'branch_manager', 'principal'].includes(principal.role)) return NextResponse.json({ success: false, error: 'Only authorised institution managers can connect Gmail.' }, { status: 403 });
    const userId = principal.uid;
    if (!['banking', 'communication', 'both'].includes(purpose)) return NextResponse.json({ success: false, error: 'Invalid Gmail permission purpose.' }, { status: 400 });

    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    const proto = request.headers.get('x-forwarded-proto') || (request.url.startsWith('https') ? 'https' : 'http');
    const runtimeOrigin = host ? `${proto}://${host}` : undefined;

    const result = generateAuthUrl({
      branchId,
      purpose,
      institutionName,
      userId,
      requestOrigin: runtimeOrigin,
    });

    return NextResponse.json({ success: true, url: result.url, isConfigured: result.isConfigured });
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

