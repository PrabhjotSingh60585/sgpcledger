import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { syncBranchBankEmails, getGmailSyncLogs } from '@/lib/gmail/gmail-bank-transaction-service';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { getRequestPrincipal } from '@/lib/api-auth';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json().catch(() => ({}));
    const { branchId = 'central', connectionId, maxResults = 25, startDate, endDate } = body;
    if (!startDate || !endDate || !validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, message: 'A valid date range is required.' }, { status: 400 });
    const principal = await getRequestPrincipal(request);
    if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!(await hasCompletedAccountingTwoFactor(request, principal))) return NextResponse.json({ success: false, error: 'Complete two-factor verification before accessing banking data.' }, { status: 403 });
    await authorizeGmailBranch(request, branchId);

    const result = await syncBranchBankEmails(branchId, {
      connectionId,
      maxResults,
      startDate,
      endDate,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/bank-sync POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    if (!branchId || !startDate || !endDate || !validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, error: 'Branch and valid date range are required.' }, { status: 400 });
    const principal = await getRequestPrincipal(request);
    if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!(await hasCompletedAccountingTwoFactor(request, principal))) return NextResponse.json({ success: false, error: 'Complete two-factor verification before viewing banking sync history.' }, { status: 403 });
    await authorizeGmailBranch(request, branchId);
    const logs = await getGmailSyncLogs(branchId, { startDate, endDate });
    return NextResponse.json({ success: true, logs });
  } catch (err: any) {
    console.error('[API /api/gmail/bank-sync GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

