import { NextRequest, NextResponse } from 'next/server';
import { executeBankSync, calculateInternalLedger } from '@/lib/bank-sync-service';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export async function POST(req: NextRequest) {
  try {
    const caller = await getAdminRequestContext(req);
    if (!caller) {
      return NextResponse.json(
        { error: 'Authentication required to synchronize bank details.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      bankAccountId,
      bankName,
      accountNumber,
      ifscCode,
      branchId,
      syncType = 'BALANCE_ONLY',
      openingBalance = 0,
      advances = [],
      expenses = [],
    } = body;

    if (!bankAccountId || !accountNumber) {
      return NextResponse.json(
        { error: 'bankAccountId and accountNumber are required' },
        { status: 400 }
      );
    }

    const targetBranch = String(branchId || caller.profile.branchId || caller.uid).trim();
    const isCentral =
      caller.isSuperAdmin ||
      caller.isAdmin ||
      Boolean(caller.isAuditor) ||
      Boolean(caller.isHeadOffice) ||
      Boolean(caller.isSecretaryEducation);
    const callerScopes = new Set(
      [caller.uid, caller.profile.branchId, caller.profile.branchCode, caller.profile.email, caller.authEmail]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase())
    );
    if (!isCentral && !callerScopes.has(targetBranch.toLowerCase())) {
      return NextResponse.json(
        { error: 'You are not authorized to sync bank accounts for another institution.' },
        { status: 403 }
      );
    }

    // 1. Calculate authoritative internal ledger balance
    const internalCalc = calculateInternalLedger({
      bankAccountId,
      openingBalance,
      advances,
      expenses,
    });

    // 2. Execute authoritative bank sync adapter (Axis / HDFC / Manual)
    const syncResult = await executeBankSync({
      bankAccountId,
      bankName: bankName || '',
      accountNumber,
      ifscCode: ifscCode || '',
      branchId: targetBranch,
      syncType,
    });

    // 3. Compute unreconciled difference if bank balance is available
    let unreconciledDifference: number | null = null;
    if (syncResult.bankReportedAvailableBalance !== null) {
      unreconciledDifference =
        syncResult.bankReportedAvailableBalance - internalCalc.calculatedLedgerBalance;
    }

    // 4. Update bank_details in Firestore if connected to keep records up to date
    try {
      const db = getAdminDb();
      if (db && targetBranch) {
        const docRef = db.collection('users').doc(targetBranch).collection('bank_details').doc(bankAccountId);
        await docRef.set(
          {
            connectionStatus: syncResult.connectionStatus,
            syncStatus: syncResult.syncStatus,
            bankReportedAvailableBalance: syncResult.bankReportedAvailableBalance,
            bankReportedLedgerBalance: syncResult.bankReportedLedgerBalance,
            bankDataTimestamp: syncResult.bankDataTimestamp,
            lastSuccessfulSync: syncResult.lastSuccessfulSync,
            syncErrorMessage: syncResult.errorMessage || null,
            provider: syncResult.provider,
            unreconciledDifference,
            internalCalculatedBalance: internalCalc.calculatedLedgerBalance,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      }
    } catch (dbErr) {
      console.warn('Could not persist bank sync status to Firestore:', dbErr);
    }

    return NextResponse.json({
      success: true,
      syncResult,
      internalCalc,
      unreconciledDifference,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: (error instanceof Error ? error.message : String(error)) || 'Bank synchronization failed' },
      { status: 500 }
    );
  }
}
