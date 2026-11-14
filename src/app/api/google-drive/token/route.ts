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
    const userId = authContext?.uid;
    const branchId = authContext?.profile?.branchId || authContext?.profile?.branchCode || 'central';

    const adminDb = getAdminDb();

    // 1. Check user profile for gmailAccessToken
    if (adminDb && userId) {
      const userDoc = await adminDb.collection('users').doc(userId).get();
      if (userDoc.exists) {
        const data = userDoc.data();
        if (data?.gmailAccessToken) {
          return NextResponse.json({
            success: true,
            accessToken: data.gmailAccessToken,
            email: data.gmailEmail || authContext?.authEmail || 'Connected Google Account',
            source: 'user_profile',
          });
        }
      }
    }

    // 2. Check branch-level Gmail connections (gmail_connections)
    const connections = await getBranchGmailConnections(branchId);
    if (connections.length > 0) {
      for (const conn of connections) {
        const tokenRes = await getValidAccessToken(conn.id);
        if (tokenRes.accessToken) {
          return NextResponse.json({
            success: true,
            accessToken: tokenRes.accessToken,
            email: conn.email,
            source: 'branch_connection',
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
  } catch (err: any) {
    console.error('[API /api/google-drive/token GET] Error:', err);
    return NextResponse.json({
      success: false,
      error: err?.message || 'Failed to resolve Google Drive token.',
    }, { status: 500 });
  }
}
