import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { getBranchBankAlerts } from '@/lib/gmail/gmail-bank-transaction-service';
import { approveAndPostBankAlertJV, getBankReconciliationStatement } from '@/lib/gmail/bank-reconciliation-service';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { confirmGmailBankPayment } from '@/lib/gmail/gmail-bank-payment-finalizer';
import type { ParsedBankAlert } from '@/lib/gmail/gmail-types';
import { getRequestPrincipal } from '@/lib/api-auth';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { canPostAccountingEvent } from '@/lib/accounting-integration';

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || undefined;
    const status = (searchParams.get('status') as any) || undefined;
    const startDate = searchParams.get('startDate') || undefined;
    const endDate = searchParams.get('endDate') || undefined;
    const selectedStartYear = startDate ? Number(startDate.slice(0, 4)) : new Date().getFullYear();
    const selectedMonth = startDate ? Number(startDate.slice(5, 7)) : new Date().getMonth() + 1;
    const fyStart = selectedMonth >= 4 ? selectedStartYear : selectedStartYear - 1;
    const financialYear = searchParams.get('financialYear') || `${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')}`;
    if (!startDate || !endDate || !validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, error: 'A valid date range is required.' }, { status: 400 });
    if (!branchId) return NextResponse.json({ success: false, error: 'branchId is required.' }, { status: 400 });
    const principal = await getRequestPrincipal(request);
    if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!(await hasCompletedAccountingTwoFactor(request, principal))) return NextResponse.json({ success: false, error: 'Complete two-factor verification before accessing banking data.' }, { status: 403 });
    await authorizeGmailBranch(request, branchId);

    const [alerts, brsSummary] = await Promise.all([
      getBranchBankAlerts(branchId, status, { startDate, endDate }),
      getBankReconciliationStatement(branchId || 'central', financialYear),
    ]);

    return NextResponse.json({
      success: true,
      alerts,
      brsSummary,
    });
  } catch (err: any) {
    console.error('[API /api/gmail/bank-transactions GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const action = body.action as string | undefined;
    const branchId = body.branchId || 'central';
    if (action === 'confirm-payment-match') {
      const principal = await getRequestPrincipal(request);
      if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
      if (!(await hasCompletedAccountingTwoFactor(request, principal))) return NextResponse.json({ success: false, error: 'Complete two-factor verification before confirming a bank payment.' }, { status: 403 });
      await authorizeGmailBranch(request, branchId);
      if (!canPostAccountingEvent(principal, branchId)) return NextResponse.json({ success: false, error: 'You cannot post accounting entries for this institution.' }, { status: 403 });
      if (body.confirmedAgainstBankStatement !== true || !body.alertId) return NextResponse.json({ success: false, error: 'Explicit bank-statement confirmation and alertId are required.' }, { status: 400 });
      const db = getAdminDb();
      if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
      const result = await confirmGmailBankPayment(db, { alertId: String(body.alertId), branchId, reviewedBy: principal.authEmail || principal.uid });
      return NextResponse.json(result);
    }
    const {
      alertId,
      debitAccount,
      creditAccount,
      narration,
      financialYear = '2026-27',
    } = body;

    if (!alertId || !debitAccount || !creditAccount) {
      return NextResponse.json(
        { success: false, error: 'alertId, debitAccount, and creditAccount are required.' },
        { status: 400 }
      );
    }

    const principal = await getRequestPrincipal(request);
    if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (!(await hasCompletedAccountingTwoFactor(request, principal))) return NextResponse.json({ success: false, error: 'Complete two-factor verification before posting a bank journal.' }, { status: 403 });
    await authorizeGmailBranch(request, branchId);
    if (!canPostAccountingEvent(principal, branchId)) return NextResponse.json({ success: false, error: 'You do not have permission to post a bank journal.' }, { status: 403 });
    const result = await approveAndPostBankAlertJV(alertId, {
      approvedBy: principal.authEmail || principal.uid,
      approvedRole: String(principal.role || ''),
      branchId,
      debitAccount,
      creditAccount,
      narration,
      financialYear,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/bank-transactions POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

