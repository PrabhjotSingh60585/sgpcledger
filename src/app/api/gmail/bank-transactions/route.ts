import { NextRequest, NextResponse } from 'next/server';
import { getBranchBankAlerts } from '@/lib/gmail/gmail-bank-transaction-service';
import { approveAndPostBankAlertJV, getBankReconciliationStatement } from '@/lib/gmail/bank-reconciliation-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || undefined;
    const status = (searchParams.get('status') as any) || undefined;
    const financialYear = searchParams.get('financialYear') || '2026-27';

    const [alerts, brsSummary] = await Promise.all([
      getBranchBankAlerts(branchId, status),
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
  try {
    const body = await request.json();
    const {
      alertId,
      branchId = 'central',
      approvedBy,
      debitAccount,
      creditAccount,
      narration,
      financialYear = '2026-27',
    } = body;

    if (!alertId || !approvedBy || !debitAccount || !creditAccount) {
      return NextResponse.json(
        { success: false, error: 'alertId, approvedBy, debitAccount, and creditAccount are required.' },
        { status: 400 }
      );
    }

    const result = await approveAndPostBankAlertJV(alertId, {
      approvedBy,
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

