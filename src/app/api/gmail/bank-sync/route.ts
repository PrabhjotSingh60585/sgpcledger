import { NextRequest, NextResponse } from 'next/server';
import { syncBranchBankEmails, simulateMockBankAlerts, getGmailSyncLogs } from '@/lib/gmail/gmail-bank-transaction-service';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { branchId = 'central', connectionId, maxResults = 25, simulate = false } = body;

    if (simulate) {
      // Diagnostic mock simulation mode for testing reconciliation
      const mockAlerts = simulateMockBankAlerts(branchId);
      return NextResponse.json({
        success: true,
        alertsFound: mockAlerts.length,
        newAlertsCount: mockAlerts.length,
        duplicateCount: 0,
        errorsCount: 0,
        alerts: mockAlerts,
        message: `Diagnostic Simulator: Generated ${mockAlerts.length} realistic Indian bank alerts (SBI, PNB, HDFC) for reconciliation testing.`,
        isSimulated: true,
      });
    }

    const result = await syncBranchBankEmails(branchId, {
      connectionId,
      maxResults,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/bank-sync POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || undefined;

    const logs = await getGmailSyncLogs(branchId);
    return NextResponse.json({ success: true, logs });
  } catch (err: any) {
    console.error('[API /api/gmail/bank-sync GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

