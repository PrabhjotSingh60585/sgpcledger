'use client';

import { useMemo } from 'react';
import { useData } from '@/context/data-context';
import { getStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import { getStoredTallyAccountMappings } from '@/lib/tally-account-identity-service';
import { getStoredTallyErpMappings } from '@/lib/tally-erp-bridge';

export type TallyReadinessState =
  | 'NOT_IMPORTED'
  | 'IMPORTED'
  | 'ACCOUNTS_MAPPED'
  | 'TRANSACTIONS_PENDING'
  | 'READY';

export interface BranchTallyReadiness {
  branchId: string;
  state: TallyReadinessState;
  hasImportedData: boolean;
  importedVouchersCount: number;
  mappedAccountsCount: number;
  unmappedAccountsCount: number;
  mappedTransactionsCount: number;
  pendingTransactionsCount: number;
  isReady: boolean;
  lastImportTimestamp?: string;
  reconciliationRate: number; // 0 to 100 percentage
}

/**
 * Computes authoritative Tally Import & Mapping Readiness
 * for the current branch or globally across all branches.
 */
export function useTallyReadiness(targetBranchId?: string): BranchTallyReadiness {
  const { currentBranchId, currentUserProfile } = useData();
  const effectiveBranchId = targetBranchId || currentBranchId || currentUserProfile?.branchId || 'default-branch';

  return useMemo(() => {
    // 1. Check for imported Tally records in DayBook and Journal Vouchers
    let dayBook: any[] = [];
    let jvs: any[] = [];
    try {
      dayBook = getStoredDayBook();
      jvs = getStoredJournalVouchers();
    } catch {
      dayBook = [];
      jvs = [];
    }

    const tallyDayBook = dayBook.filter(entry => 
      entry.accountingSource === 'TALLY' || 
      (entry.sourceId && String(entry.sourceId).startsWith('TBATCH-')) ||
      entry.sourceType === 'bank_statement'
    );
    const tallyJvs = jvs.filter(jv => (jv as any).source === 'TALLY' || (jv as any).isTallyImported);

    const importedVouchersCount = tallyDayBook.length + tallyJvs.length;
    const hasImportedData = importedVouchersCount > 0;

    // 2. Check Tally Account Mappings
    let accountMappings: any[] = [];
    try {
      accountMappings = getStoredTallyAccountMappings();
    } catch {
      accountMappings = [];
    }

    const branchAccountMappings = accountMappings.filter(m => !effectiveBranchId || m.branchId === effectiveBranchId || m.branchId === 'all');
    const mappedAccountsCount = branchAccountMappings.filter(m => m.status === 'approved' || m.status === 'auto_approved').length;
    const unmappedAccountsCount = branchAccountMappings.filter(m => m.status === 'pending_review' || m.status === 'proposed_new').length;

    // 3. Check Transaction Mappings & Reconciliation Links
    let txMappings: any[] = [];
    try {
      txMappings = getStoredTallyErpMappings();
    } catch {
      txMappings = [];
    }
    const branchTxMappings = txMappings.filter(m => !effectiveBranchId || m.branchId === effectiveBranchId);
    const mappedTransactionsCount = branchTxMappings.length;
    const pendingTransactionsCount = Math.max(0, importedVouchersCount - mappedTransactionsCount);

    // 4. Derive Authoritative State
    let state: TallyReadinessState = 'NOT_IMPORTED';
    if (!hasImportedData) {
      state = 'NOT_IMPORTED';
    } else if (mappedAccountsCount === 0 || unmappedAccountsCount > 0) {
      state = 'IMPORTED';
    } else if (mappedTransactionsCount === 0 && importedVouchersCount > 5) {
      state = 'ACCOUNTS_MAPPED';
    } else if (pendingTransactionsCount > 0 && importedVouchersCount > 20) {
      state = 'TRANSACTIONS_PENDING';
    } else {
      state = 'READY';
    }

    const reconciliationRate = importedVouchersCount > 0
      ? Math.min(100, Math.round((mappedTransactionsCount / importedVouchersCount) * 100))
      : 0;

    return {
      branchId: effectiveBranchId,
      state,
      hasImportedData,
      importedVouchersCount,
      mappedAccountsCount,
      unmappedAccountsCount,
      mappedTransactionsCount,
      pendingTransactionsCount,
      isReady: state === 'READY' || state === 'ACCOUNTS_MAPPED',
      reconciliationRate,
    };
  }, [effectiveBranchId]);
}
