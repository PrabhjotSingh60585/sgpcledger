import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBranchGmailConnections, getValidAccessToken } from '@/lib/gmail/gmail-oauth-service';
import { getActiveSmtpCredentialsAsync } from '@/lib/smtp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }
    const userId = authContext.uid;
    const isPrivilegedCentral = authContext.isAdmin || authContext.isSuperAdmin || authContext.isExecutive || authContext.isAuditor || authContext.isHeadOffice;
    const requestedBranch = request.nextUrl.searchParams.get('branchId')?.trim();
    const branchId = (isPrivilegedCentral && requestedBranch)
      ? requestedBranch
      : authContext.profile?.branchId || authContext.profile?.branchCode || (isPrivilegedCentral ? 'central' : authContext.isBranch ? authContext.uid : '');
    if (!branchId) {
      return NextResponse.json({ success: false, error: 'Institutional branch scope is required.' }, { status: 400 });
    }

    const adminDb = getAdminDb();

    // 1. Check caller's own branch-level Gmail/Drive/Sheets connections first (supports automatic refresh_token renewal)
    const connections = await getBranchGmailConnections(branchId);
    if (connections.length > 0) {
      for (const conn of connections) {
        if (conn.branchId !== branchId) continue;
        const tokenRes = await getValidAccessToken(conn.id);
        if (tokenRes.accessToken) {
          return NextResponse.json({
            success: true,
            accessToken: tokenRes.accessToken,
            email: conn.email,
            scopes: conn.scopes || [],
            source: 'branch_connection',
          });
        }
      }
    }

    // 2. Fallback to caller's own user profile token only if valid/non-empty
    if (adminDb && userId) {
      const userDoc = await adminDb.collection('users').doc(userId).get();
      if (userDoc.exists) {
        const data = userDoc.data();
        if (data?.gmailAccessToken) {
          return NextResponse.json({
            success: true,
            accessToken: data.gmailAccessToken,
            email: data.gmailEmail || authContext.authEmail || 'Connected Google Account',
            source: 'user_profile',
          });
        }
      }
    }

    // 3. Check system runtime OAuth credentials
    const creds = await getActiveSmtpCredentialsAsync();
    if (creds.hasOAuthToken && creds.oauthEmail) {
      const sysToken = process.env.GMAIL_ACCESS_TOKEN || '';
      if (sysToken) {
        return NextResponse.json({
          success: true,
          accessToken: sysToken,
          email: creds.oauthEmail,
          source: 'system_oauth',
        });
      }
    }

    return NextResponse.json({
      success: false,
      error: 'No active Google account connection found.',
    }, { status: 404 });
  } catch (err: unknown) {
    console.error('[API /api/google-drive/token GET] Error:', err);
    return NextResponse.json({
      success: false,
      error: (err instanceof Error ? err.message : String(err)) || 'Failed to resolve Google Drive token.',
    }, { status: 500 });
  }
}
