/**
 * SGPC Ledger — Accounting Management 2.0 (Phase P3)
 * Three-Way Reconciliation Engine (ERP Posted Journals ⇄ Tally Staging ⇄ Bank Statement)
 *
 * Enforces strict 1-to-1 matching by exact integer-paise amount + UTR or exact date.
 * Ambiguous multi-candidate matches are never auto-paired; they remain unmatched
 * exceptions for accountant review.
 */

import { toPaise, fromPaise } from './finance-integrity-v5';
import type { PostedJournalInput } from './trial-balance-engine';

export interface TallyStagingRow {
  id: string;
  branchId: string;
  voucherDate: string;
  voucherNumber: string;
  voucherType: string;
  amount: number;
  utrNumber?: string;
}

export interface BankStatementRow {
  id: string;
  branchId: string;
  bankAccountId?: string;
  transactionDate: string;
  utrNumber?: string;
  description?: string;
  creditAmount: number;
  debitAmount: number;
  closingBalance?: number | null;
}

export interface ThreeWaySummary {
  erpCount: number;
  tallyCount: number;
  bankCount: number;
  erpTallyMatchedCount: number;
  erpBankMatchedCount: number;
  fullThreeWayMatchedCount: number;
  unmatchedErpCount: number;
  unmatchedTallyCount: number;
  unmatchedBankCount: number;
  ambiguousCandidateCount: number;
  statementBankBalance: number | null;
}

export interface ThreeWayReconciliationResult {
  summary: ThreeWaySummary;
  matchedTriplets: Array<{
    erpJournalId: string;
    tallyVoucherId: string | null;
    bankRowId: string | null;
    amount: number;
    date: string;
    matchBasis: 'utr' | 'date_amount';
  }>;
  ambiguousExceptions: Array<{
    source: 'tally' | 'bank';
    recordId: string;
    reason: string;
  }>;
}

export function runThreeWayReconciliation(params: {
  journals: PostedJournalInput[];
  tallyRows: TallyStagingRow[];
  bankRows: BankStatementRow[];
}): ThreeWayReconciliationResult {
  const posted = params.journals.filter((j) => j.status === 'posted' && j.isDemo !== true);
  const tallyRows = params.tallyRows || [];
  const bankRows = params.bankRows || [];

  const usedTally = new Set<string>();
  const usedBank = new Set<string>();
  const matchedErp = new Set<string>();
  const ambiguousExceptions: ThreeWayReconciliationResult['ambiguousExceptions'] = [];
  const matchedTriplets: ThreeWayReconciliationResult['matchedTriplets'] = [];

  let erpTallyMatchedCount = 0;
  let erpBankMatchedCount = 0;
  let fullThreeWayMatchedCount = 0;

  for (const j of posted) {
    const jPaise = toPaise(j.totalDebit);
    if (jPaise <= 0) continue;

    // 1. Strict 1-to-1 ERP <-> Tally match on branch + (date, amount)
    const tallyCandidates = tallyRows.filter(
      (t) =>
        !usedTally.has(t.id) &&
        (!j.branchId || (t.branchId && t.branchId === j.branchId)) &&
        t.voucherDate === j.accountingDate &&
        toPaise(t.amount) === jPaise
    );

    let matchedTallyId: string | null = null;
    if (tallyCandidates.length === 1) {
      matchedTallyId = tallyCandidates[0].id;
      usedTally.add(matchedTallyId);
      erpTallyMatchedCount += 1;
    } else if (tallyCandidates.length > 1) {
      ambiguousExceptions.push({
        source: 'tally',
        recordId: tallyCandidates[0].id,
        reason: `Ambiguous Tally match (${tallyCandidates.length} candidates) for ERP journal ${j.id}.`,
      });
    }

    // 2. Strict 1-to-1 ERP <-> Bank match on branch + bankAccountId (when present) + UTR or (date, amount)
    const journalBankAccountId = (j as PostedJournalInput & { bankAccountId?: string }).bankAccountId;
    const bankCandidates = bankRows.filter((b) => {
      if (usedBank.has(b.id)) return false;
      if (j.branchId && (!b.branchId || b.branchId !== j.branchId)) return false;
      if (journalBankAccountId && b.bankAccountId && b.bankAccountId !== journalBankAccountId) return false;
      const bankPaise = Math.max(toPaise(b.creditAmount), toPaise(b.debitAmount));
      if (bankPaise !== jPaise) return false;
      if (b.utrNumber && j.sourceRecordId && b.utrNumber === j.sourceRecordId) return true;
      return b.transactionDate === j.accountingDate;
    });

    let matchedBankId: string | null = null;
    let matchBasis: 'utr' | 'date_amount' = 'date_amount';
    if (bankCandidates.length === 1) {
      matchedBankId = bankCandidates[0].id;
      if (bankCandidates[0].utrNumber && bankCandidates[0].utrNumber === j.sourceRecordId) {
        matchBasis = 'utr';
        usedBank.add(matchedBankId);
        erpBankMatchedCount += 1;
      } else {
        // Date+amount-only candidates require explicit reviewer confirmation rather than silent BRS clearance
        ambiguousExceptions.push({
          source: 'bank',
          recordId: matchedBankId,
          reason: `Date/amount candidate match for ERP journal ${j.id} requires UTR or reviewer confirmation.`,
        });
        matchedBankId = null;
      }
    } else if (bankCandidates.length > 1) {
      ambiguousExceptions.push({
        source: 'bank',
        recordId: bankCandidates[0].id,
        reason: `Ambiguous Bank match (${bankCandidates.length} candidates) for ERP journal ${j.id}.`,
      });
    }

    if (matchedTallyId || matchedBankId) {
      matchedErp.add(j.id);
      if (matchedTallyId && matchedBankId) {
        fullThreeWayMatchedCount += 1;
      }
      matchedTriplets.push({
        erpJournalId: j.id,
        tallyVoucherId: matchedTallyId,
        bankRowId: matchedBankId,
        amount: fromPaise(jPaise),
        date: j.accountingDate,
        matchBasis,
      });
    }
  }

  // Derive per-bank-account latest imported statement closing balance and sum across distinct bank accounts
  const latestByBankKey = new Map<string, { closingBalance: number; transactionDate: string }>();
  for (const b of bankRows) {
    if (b.closingBalance === undefined || b.closingBalance === null || !Number.isFinite(Number(b.closingBalance))) continue;
    const bankKey = `${b.branchId || 'global'}::${b.bankAccountId || 'default'}`;
    const dt = String(b.transactionDate || '');
    const prev = latestByBankKey.get(bankKey);
    if (!prev || dt.localeCompare(prev.transactionDate) >= 0) {
      latestByBankKey.set(bankKey, { closingBalance: Number(b.closingBalance), transactionDate: dt });
    }
  }
  const statementBankBalance =
    latestByBankKey.size > 0
      ? Math.round(Array.from(latestByBankKey.values()).reduce((s, r) => s + r.closingBalance, 0) * 100) / 100
      : null;

  return {
    summary: {
      erpCount: posted.length,
      tallyCount: tallyRows.length,
      bankCount: bankRows.length,
      erpTallyMatchedCount,
      erpBankMatchedCount,
      fullThreeWayMatchedCount,
      unmatchedErpCount: posted.length - matchedErp.size,
      unmatchedTallyCount: tallyRows.length - usedTally.size,
      unmatchedBankCount: bankRows.length - usedBank.size,
      ambiguousCandidateCount: ambiguousExceptions.length,
      statementBankBalance,
    },
    matchedTriplets: matchedTriplets.slice(0, 100),
    ambiguousExceptions: ambiguousExceptions.slice(0, 50),
  };
}
