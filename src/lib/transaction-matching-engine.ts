/**
 * SGPC Ledger - Imported Transaction Matching Engine
 * 
 * Intelligent matching engine comparing imported external records (Tally, Bank statements, Excel)
 * against official SGPC Ledger journal entries and operational records.
 * 
 * Enforces all 8 statutory matching statuses:
 * - Matched: Exact match on amount, date (within tolerance), reference, and account.
 * - Partially Matched: Matching narration/account or fuzzy reference with slight variance.
 * - Amount Mismatch: Same reference and date/party, but amounts differ.
 * - Date Mismatch: Same reference and amount, but dates differ beyond tolerance window.
 * - Account Mismatch: Same reference, amount, and date, but mapped to different ledger account heads.
 * - Duplicate: Imported row matches an already posted or previously reconciled voucher.
 * - Unmatched: No candidate found in SGPC Ledger.
 * - Requires Manual Review: Multiple ambiguous candidates or high-variance items requiring auditor sign-off.
 */

export type ReconciliationMatchingStatus =
  | 'Matched'
  | 'Partially Matched'
  | 'Amount Mismatch'
  | 'Date Mismatch'
  | 'Account Mismatch'
  | 'Duplicate'
  | 'Unmatched'
  | 'Requires Manual Review';

export interface ImportedTransactionRow {
  id: string;
  sourceType: 'TALLY' | 'BANK_STATEMENT' | 'EXCEL' | 'OTHER';
  date: string;
  amount: number;
  type: 'RECEIPT' | 'PAYMENT' | 'CONTRA' | 'JOURNAL';
  referenceNo?: string;
  voucherNo?: string;
  accountName?: string;
  accountCode?: string;
  description?: string;
  branchId?: string;
  rawPayload?: Record<string, unknown>;
}

export interface LedgerRecordedTransaction {
  id: string;
  journalEntryId?: string;
  voucherNumber?: string;
  referenceNo?: string;
  date: string;
  amount: number;
  type: 'RECEIPT' | 'PAYMENT' | 'CONTRA' | 'JOURNAL';
  accountName?: string;
  accountCode?: string;
  narration?: string;
  branchId?: string;
  isPosted: boolean;
  status?: string;
}

export interface ReconciliationComparisonResult {
  importedId: string;
  imported: ImportedTransactionRow;
  ledger?: LedgerRecordedTransaction;
  status: ReconciliationMatchingStatus;
  confidenceScore: number; // 0 to 100
  discrepancies: {
    amountDiff?: number;
    daysDiff?: number;
    accountMismatch?: boolean;
    referenceMismatch?: boolean;
    notes?: string;
  };
  suggestedAction: 'CONFIRM' | 'CREATE_JOURNAL' | 'MAP_JOURNAL' | 'REJECT' | 'INVESTIGATE';
  reason: string;
}

export interface ReconciliationAuditLog {
  id: string;
  importedId: string;
  ledgerId?: string;
  action: 'CONFIRM_MATCH' | 'MAP_JOURNAL' | 'CREATE_JOURNAL' | 'CORRECT_MAPPING' | 'REJECT' | 'RECONCILE_AND_CLOSE';
  actorUid: string;
  actorEmail?: string;
  actorRole?: string;
  reason: string;
  timestamp: string;
  previousValues?: Record<string, unknown>;
  updatedValues?: Record<string, unknown>;
}

function normalizeRef(val?: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function parseDateMs(dateStr: string): number {
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

/**
 * Intelligent Matching Classifier
 * Evaluates an imported row against candidate ledger transactions.
 */
export function classifyImportedTransaction(
  imported: ImportedTransactionRow,
  ledgerCandidates: LedgerRecordedTransaction[],
  alreadyMatchedLedgerIds: Set<string> = new Set(),
  alreadyReconciledImportIds: Set<string> = new Set()
): ReconciliationComparisonResult {
  const importedRef = normalizeRef(imported.referenceNo || imported.voucherNo);
  const importedAmount = Number(imported.amount) || 0;
  const importedDateMs = parseDateMs(imported.date);

  // Check 1: Duplicate check (already reconciled in a previous session or batch)
  if (alreadyReconciledImportIds.has(imported.id)) {
    return {
      importedId: imported.id,
      imported,
      status: 'Duplicate',
      confidenceScore: 100,
      discrepancies: { notes: 'Transaction has already been reconciled and posted to the General Ledger.' },
      suggestedAction: 'REJECT',
      reason: 'This imported voucher has already been recorded and closed in the accounting system.',
    };
  }

  // Filter candidates by branch if specified
  const branchFiltered = ledgerCandidates.filter((c) => {
    if (!imported.branchId || !c.branchId) return true;
    return c.branchId.toLowerCase() === imported.branchId.toLowerCase();
  });

  // Candidate scoring
  const scored = branchFiltered.map((ledger) => {
    let score = 0;
    const ledgerRef = normalizeRef(ledger.referenceNo || ledger.voucherNumber);
    const ledgerAmount = Number(ledger.amount) || 0;
    const ledgerDateMs = parseDateMs(ledger.date);

    // Exact reference match
    const hasRefMatch = Boolean(importedRef && ledgerRef && (importedRef === ledgerRef || importedRef.includes(ledgerRef) || ledgerRef.includes(importedRef)));
    if (hasRefMatch) score += 40;

    // Amount match
    const amountDiff = Math.abs(importedAmount - ledgerAmount);
    if (amountDiff < 0.01) {
      score += 35;
    } else if (amountDiff < 1.0) {
      score += 15;
    }

    // Date proximity (within 3 calendar days)
    const daysDiff = Math.abs(importedDateMs - ledgerDateMs) / (1000 * 60 * 60 * 24);
    if (daysDiff <= 1) {
      score += 20;
    } else if (daysDiff <= 3) {
      score += 10;
    } else if (daysDiff <= 7) {
      score += 5;
    }

    // Account / Type agreement
    const typeMatch = imported.type === ledger.type;
    if (typeMatch) score += 5;

    return { ledger, score, hasRefMatch, amountDiff, daysDiff, typeMatch };
  });

  // Sort candidates by match score descending
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];

  // Case A: No candidates found at all (requires at least reference match or amount match)
  if (!best || best.score < 40 || (!best.hasRefMatch && best.amountDiff >= 0.01)) {
    return {
      importedId: imported.id,
      imported,
      status: 'Unmatched',
      confidenceScore: 0,
      discrepancies: { notes: 'No corresponding voucher or receipt found in SGPC Ledger.' },
      suggestedAction: 'CREATE_JOURNAL',
      reason: 'Missing journal entry in SGPC Ledger books for this imported transaction.',
    };
  }

  const { ledger, score, hasRefMatch, amountDiff, daysDiff } = best;
  const isDuplicateUsage = alreadyMatchedLedgerIds.has(ledger.id);

  // Check 2: Duplicate ledger candidate match
  if (isDuplicateUsage) {
    return {
      importedId: imported.id,
      imported,
      ledger,
      status: 'Duplicate',
      confidenceScore: score,
      discrepancies: { notes: `Ledger entry ${ledger.voucherNumber || ledger.id} is already linked to another transaction.` },
      suggestedAction: 'INVESTIGATE',
      reason: 'Potential duplicate import: matching ledger entry has already been paired.',
    };
  }

  // Check 3: Ambiguous candidates with identical high scores
  const highScorers = scored.filter((s) => s.score >= 70 && Math.abs(s.score - score) < 5);
  if (highScorers.length > 1) {
    return {
      importedId: imported.id,
      imported,
      ledger,
      status: 'Requires Manual Review',
      confidenceScore: score,
      discrepancies: { notes: `${highScorers.length} equally probable candidate entries exist in the ledger.` },
      suggestedAction: 'INVESTIGATE',
      reason: 'Multiple matching ledger transactions detected. Auditor review required to pick correct voucher.',
    };
  }

  // Check 4: Exact Match
  if (score >= 90 && amountDiff < 0.01 && daysDiff <= 3) {
    // Check account mismatch
    const importedAcc = (imported.accountName || imported.accountCode || '').toLowerCase().trim();
    const ledgerAcc = (ledger.accountName || ledger.accountCode || '').toLowerCase().trim();
    const accountMismatch = Boolean(importedAcc && ledgerAcc && !importedAcc.includes(ledgerAcc) && !ledgerAcc.includes(importedAcc));

    if (accountMismatch) {
      return {
        importedId: imported.id,
        imported,
        ledger,
        status: 'Account Mismatch',
        confidenceScore: 80,
        discrepancies: { accountMismatch: true, amountDiff, daysDiff },
        suggestedAction: 'MAP_JOURNAL',
        reason: `Voucher reference and amount match, but account head differs (${imported.accountName} vs ${ledger.accountName}).`,
      };
    }

    return {
      importedId: imported.id,
      imported,
      ledger,
      status: 'Matched',
      confidenceScore: score,
      discrepancies: { amountDiff, daysDiff },
      suggestedAction: 'CONFIRM',
      reason: 'Verified match on reference, amount, and date window.',
    };
  }

  // Check 5: Amount Mismatch (Same reference and date, but amount differs)
  if (hasRefMatch && amountDiff >= 0.01) {
    return {
      importedId: imported.id,
      imported,
      ledger,
      status: 'Amount Mismatch',
      confidenceScore: score,
      discrepancies: { amountDiff, daysDiff },
      suggestedAction: 'INVESTIGATE',
      reason: `Reference matches (${imported.referenceNo || imported.voucherNo}), but amount differs by ₹${amountDiff.toFixed(2)}.`,
    };
  }

  // Check 6: Date Mismatch (Same reference and amount, but date differs > 7 days)
  if (hasRefMatch && amountDiff < 0.01 && daysDiff > 7) {
    return {
      importedId: imported.id,
      imported,
      ledger,
      status: 'Date Mismatch',
      confidenceScore: score,
      discrepancies: { amountDiff, daysDiff },
      suggestedAction: 'CONFIRM',
      reason: `Amount and reference match, but transaction dates differ by ${Math.round(daysDiff)} days.`,
    };
  }

  // Check 7: Partially Matched
  if (score >= 50) {
    return {
      importedId: imported.id,
      imported,
      ledger,
      status: 'Partially Matched',
      confidenceScore: score,
      discrepancies: { amountDiff, daysDiff },
      suggestedAction: 'MAP_JOURNAL',
      reason: 'Probable match based on description, party name, or partial reference. Auditor verification required.',
    };
  }

  // Default Fallback
  return {
    importedId: imported.id,
    imported,
    ledger,
    status: 'Requires Manual Review',
    confidenceScore: score,
    discrepancies: { amountDiff, daysDiff },
    suggestedAction: 'INVESTIGATE',
    reason: 'Significant variance across date, reference, and amount. Requires manual ledger lookup.',
  };
}

/**
 * Batch Process Reconciliation
 */
export function runBatchReconciliation(
  importedRows: ImportedTransactionRow[],
  ledgerEntries: LedgerRecordedTransaction[],
  existingMappings: Array<{ importedId: string; ledgerId: string }> = []
): {
  results: ReconciliationComparisonResult[];
  summary: {
    totalImported: number;
    matched: number;
    partiallyMatched: number;
    amountMismatch: number;
    dateMismatch: number;
    accountMismatch: number;
    duplicate: number;
    unmatched: number;
    requiresManualReview: number;
  };
} {
  const usedLedgerIds = new Set<string>();
  const reconciledImportIds = new Set<string>();

  existingMappings.forEach((m) => {
    usedLedgerIds.add(m.ledgerId);
    reconciledImportIds.add(m.importedId);
  });

  const results: ReconciliationComparisonResult[] = [];
  const summary = {
    totalImported: importedRows.length,
    matched: 0,
    partiallyMatched: 0,
    amountMismatch: 0,
    dateMismatch: 0,
    accountMismatch: 0,
    duplicate: 0,
    unmatched: 0,
    requiresManualReview: 0,
  };

  for (const row of importedRows) {
    const res = classifyImportedTransaction(row, ledgerEntries, usedLedgerIds, reconciledImportIds);
    results.push(res);

    if (res.ledger && res.status === 'Matched') {
      usedLedgerIds.add(res.ledger.id);
    }

    switch (res.status) {
      case 'Matched':
        summary.matched++;
        break;
      case 'Partially Matched':
        summary.partiallyMatched++;
        break;
      case 'Amount Mismatch':
        summary.amountMismatch++;
        break;
      case 'Date Mismatch':
        summary.dateMismatch++;
        break;
      case 'Account Mismatch':
        summary.accountMismatch++;
        break;
      case 'Duplicate':
        summary.duplicate++;
        break;
      case 'Unmatched':
        summary.unmatched++;
        break;
      case 'Requires Manual Review':
        summary.requiresManualReview++;
        break;
    }
  }

  return { results, summary };
}
