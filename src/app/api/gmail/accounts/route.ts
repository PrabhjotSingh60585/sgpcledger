import { NextRequest, NextResponse } from 'next/server';
import {
  getBranchGmailConnections,
  testGmailConnection,
  disconnectGmailConnection,
  getGmailAccessAuditLogs,
  connectDirectGmailAccount,
  ensureDefaultInstitutionalAccount,
} from '@/lib/gmail/gmail-oauth-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || undefined;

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
  try {
    const body = await request.json();
    const { connectionId, action } = body;

    if (action === 'auto_connect') {
      const record = ensureDefaultInstitutionalAccount();
      return NextResponse.json({ success: true, connection: record });
    }

    if (action === 'connect_direct') {
      const { email, appPassword, branchId, institutionName, purpose, userName } = body;
      if (!email) {
        return NextResponse.json({ success: false, error: 'Email address is required.' }, { status: 400 });
      }
      const record = connectDirectGmailAccount({
        email,
        appPassword,
        branchId,
        institutionName,
        purpose,
        userName,
      });
      return NextResponse.json({ success: true, connection: record });
    }

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

    if (action === 'test') {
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
  try {
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get('connectionId');
    const performedBy = searchParams.get('performedBy') || 'user';

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

    const result = await disconnectGmailConnection(connectionId, performedBy);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/accounts DELETE] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

