import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import {
  getBranchGmailConnections,
  testGmailConnection,
  disconnectGmailConnection,
  getGmailAccessAuditLogs,
} from '@/lib/gmail/gmail-oauth-service';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || '';
    if (!branchId) return NextResponse.json({ success: false, error: 'branchId is required.' }, { status: 400 });
    await authorizeGmailBranch(request, branchId);

    const [accounts, logs] = await Promise.all([
      getBranchGmailConnections(branchId),
      getGmailAccessAuditLogs(branchId),
    ]);

    // Omit sensitive tokens before returning to client
    const safeAccounts = accounts.map(({ encryptedRefreshToken, accessToken, ...safe }: any) => safe);

    return NextResponse.json({
      success: true,
      accounts: safeAccounts,
      logs,
    });
  } catch (err: any) {
    console.error('[API /api/gmail/accounts GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const { connectionId, action } = body;

    if (action === 'auto_connect' || action === 'connect_direct') {
      return NextResponse.json({
        success: false,
        error: 'A Gmail address or SMTP app password cannot establish Gmail API read access. Use the authorised Google OAuth connection flow.',
      }, { status: 400 });
    }

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

    if (action === 'test') {
      const db = getAdminDb();
      const connectionDoc = db ? await db.collection('gmail_connections').doc(connectionId).get() : null;
      if (!connectionDoc?.exists) return NextResponse.json({ success: false, error: 'Gmail connection not found.' }, { status: 404 });
      await authorizeGmailBranch(request, String(connectionDoc.data()?.branchId || ''));
      const result = await testGmailConnection(connectionId);
      return NextResponse.json(result);
    }

    return NextResponse.json({ success: false, error: 'Unknown action.' }, { status: 400 });
  } catch (err: any) {
    console.error('[API /api/gmail/accounts POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get('connectionId');

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

    const db = getAdminDb();
    const connectionDoc = db ? await db.collection('gmail_connections').doc(connectionId).get() : null;
    if (!connectionDoc?.exists) return NextResponse.json({ success: false, error: 'Gmail connection not found.' }, { status: 404 });
    const principal = await authorizeGmailBranch(request, String(connectionDoc.data()?.branchId || ''));
    if (!canManageGmail(principal.role)) return NextResponse.json({ success: false, error: 'Only authorised institution managers can disconnect Gmail.' }, { status: 403 });
    const result = await disconnectGmailConnection(connectionId, principal.email || principal.uid);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/accounts DELETE] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

