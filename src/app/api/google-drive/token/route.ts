import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBranchGmailConnections, getValidAccessToken } from '@/lib/gmail/gmail-oauth-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Resolves Google Drive connection status for the authenticated user's branch.
 * Security hardening (Desktop 5.1 P0):
 *  - Never falls back to shared environment/system OAuth tokens.
 *  - Never returns raw Google OAuth access tokens to the general renderer;
 *    client uploads/listings use `/api/google-drive/proxy` server-side.
 */
export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }
    const userId = authContext.uid;
    const branchId = authContext.profile?.branchId || authContext.profile?.branchCode || '';
    if (!branchId) {
      return NextResponse.json({ success: false, error: 'Institutional branch scope is required.' }, { status: 400 });
    }

    const connections = await getBranchGmailConnections(branchId);
    if (connections.length > 0) {
      for (const conn of connections) {
        if (conn.branchId !== branchId) continue;
        const tokenRes = await getValidAccessToken(conn.id);
        if (tokenRes.accessToken) {
          return NextResponse.json({
            success: true,
            connected: true,
            email: conn.email,
            scopes: conn.scopes || [],
            source: 'branch_connection',
          });
        }
      }
    }

    const adminDb = getAdminDb();
    if (adminDb && userId) {
      const userDoc = await adminDb.collection('users').doc(userId).get();
      if (userDoc.exists) {
        const data = userDoc.data();
        if (data?.gmailAccessToken) {
          return NextResponse.json({
            success: true,
            connected: true,
            email: data.gmailEmail || authContext.authEmail || 'Connected Google Account',
            scopes: Array.isArray(data.gmailScopes) ? data.gmailScopes : [],
            source: 'user_profile',
          });
        }
      }
    }

    return NextResponse.json(
      {
        success: false,
        connected: false,
        error: 'No active branch or user Google account connection found.',
      },
      { status: 404 }
    );
  } catch (err: any) {
    console.error('[API /api/google-drive/token GET] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Failed to resolve Google Drive connection.',
      },
      { status: 500 }
    );
  }
}
