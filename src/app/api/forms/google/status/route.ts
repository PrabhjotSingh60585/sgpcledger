import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { findGoogleFormsConnection } from '@/lib/google-forms/google-forms-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || 'central';
    const principal = await authorizeGmailBranch(request, branchId);
    if (!canManageGmail(principal.role) && principal.role !== 'user') return NextResponse.json({ success: false, error: 'You do not have permission to manage institutional forms.' }, { status: 403 });
    const connection = await findGoogleFormsConnection(branchId);
    return NextResponse.json({
      success: true,
      connected: Boolean(connection),
      email: connection?.email || null,
      connectionId: connection?.id || null,
      scopes: connection?.scopes || [],
      branchId: connection?.branchId || null,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Could not check Google Forms connection.' }, { status: 401 });
  }
}
