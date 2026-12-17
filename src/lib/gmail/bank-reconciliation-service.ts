/**
 * SGPC Ledger — Bank Reconciliation Service
 * ─────────────────────────────────────────────────────────────────────────────
 * Powers the Bank Transaction Inbox & Reconciliation Desk:
 * - Compares incoming parsed email alerts with Day Book, JVs, and Fee Receipts.
 * - Computes match confidence scores (0 - 100%).
 * - Strictly enforces: Never automatically post unverified transactions.
 * - Requires accountant approval to generate balanced double-entry Journal Vouchers.
 * - Preserves Financial Year context, branch isolation, and full audit logs.
 */

import type { ParsedBankAlert } from './gmail-types';
import { getAdminDb } from '@/lib/firebase-admin';
import { validateAccountingSourceEvent } from '@/lib/accounting-integration';
import { hashTransactionKey } from './gmail-crypto';
import { getBranchBankAlerts } from './gmail-bank-transaction-service';

export interface BRSLineItem {
  alertId: string;
  transactionDate: string;
  bankName: string;
  accountSuffix: string;
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  referenceNumber?: string;
  narration?: string;
  postedJournalId?: string;
  clearedStatus: 'CLEARED' | 'UNRECONCILED' | 'PENDING_APPROVAL';
  reconciliationDifference: number;
}

export interface BankReconciliationSummary {
  branchId: string;
  financialYear: string;
  bankBalanceAsPerEmail: number;
  bankBalanceAsPerLedger: number;
  unreconciledInflow: number;
  unreconciledOutflow: number;
  netVariance: number;
  totalAlertsProcessed: number;
  verifiedCount: number;
  pendingApprovalCount: number;
}

/**
 * Reconciles an incoming bank alert against existing ledger candidates.
 */
export function reconcileBankAlertWithLedger(
  alert: ParsedBankAlert,
  candidates: {
    id: string;
    type: string;
    date: string;
    amount: number;
    referenceNo?: string;
    particulars?: string;
    ledgerHead?: string;
  }[]
): {
  status: ParsedBankAlert['reconciliationStatus'];
  confidenceScore: number;
  matchedCandidateId?: string;
  matchedCandidates: typeof candidates;
} {
  let highestScore = 0;
  let bestCandidate: (typeof candidates)[0] | null = null;
  const matchingCandidates: typeof candidates = [];

  const alertDate = new Date(alert.date).getTime();
  const alertRefClean = (alert.referenceNumber || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  for (const item of candidates) {
    let score = 0;

    // 1. Amount match (Exact match = +40 points)
    if (Math.abs(item.amount - alert.amount) < 0.01) {
      score += 40;
    } else if (Math.abs(item.amount - alert.amount) / alert.amount < 0.02) {
      // 2% variance
      score += 20;
    }

    // 2. Reference / UTR match (+40 points)
    const itemRefClean = (item.referenceNo || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (alertRefClean && itemRefClean) {
      if (alertRefClean === itemRefClean) {
        score += 40;
      } else if (alertRefClean.includes(itemRefClean) || itemRefClean.includes(alertRefClean)) {
        score += 30;
      }
    }

    // 3. Date proximity within 3 days (+15 points)
    if (item.date) {
      const itemDate = new Date(item.date).getTime();
      const diffDays = Math.abs(itemDate - alertDate) / (1000 * 60 * 60 * 24);
      if (diffDays <= 1) {
        score += 15;
      } else if (diffDays <= 3) {
        score += 10;
      }
    }

    // 4. Narration keyword matching (+5 points)
    const alertNarr = (alert.narration || '').toLowerCase();
    const itemNarr = (item.particulars || item.ledgerHead || '').toLowerCase();
    if (alertNarr && itemNarr) {
      if (alertNarr.includes('upi') && itemNarr.includes('upi')) score += 5;
      if (alertNarr.includes('fee') && itemNarr.includes('fee')) score += 5;
      if (alertNarr.includes('salary') && itemNarr.includes('salary')) score += 5;
    }

    if (score > 30) {
      matchingCandidates.push(item);
    }

    if (score > highestScore) {
      highestScore = score;
      bestCandidate = item;
    }
  }

  let finalStatus: ParsedBankAlert['reconciliationStatus'] = 'UNMATCHED';
  if (highestScore >= 80) {
    finalStatus = 'MATCHED';
  } else if (highestScore >= 45) {
    finalStatus = 'REQUIRES_VERIFICATION';
  } else {
    finalStatus = 'UNMATCHED';
  }

  return {
    status: finalStatus,
    confidenceScore: Math.min(100, highestScore),
    matchedCandidateId: bestCandidate?.id,
    matchedCandidates: matchingCandidates,
  };
}

/**
 * Approves a bank alert and creates a balanced double-entry Journal Voucher.
 * Strictly requires accountant verification.
 */
export async function approveAndPostBankAlertJV(
  alertId: string,
  options: { approvedBy: string; approvedRole?: string; branchId: string; debitAccount: string; creditAccount: string; narration?: string; financialYear: string }
): Promise<{ success: boolean; journalVoucherId?: string; error?: string; alert?: ParsedBankAlert }> {
  const db = getAdminDb();
  if (!db) return { success: false, error: 'Accounting database is unavailable. No journal was posted.' };
  const alerts = await getBranchBankAlerts(options.branchId);
  const alert = alerts.find(item => item.id === alertId);
  if (!alert) return { success: false, error: 'Bank alert not found for this institution.' };
  if (alert.isSimulated) return { success: false, error: 'Simulated bank alerts are for testing only and cannot be posted to the accounting ledger.' };
  if (alert.reconciliationStatus === 'VERIFIED') return { success: false, error: 'This bank transaction has already been reconciled.' };
  if (alert.matchedPaymentId || alert.paymentMatchStatus === 'AMBIGUOUS_MATCH') return { success: false, error: 'This credit may relate to an online fee payment. Resolve the fee-payment match before posting a separate journal.' };
  const amount = Number(alert.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { success: false, error: 'A positive bank transaction amount is required.' };
  if (!options.debitAccount || !options.creditAccount || options.debitAccount === options.creditAccount) return { success: false, error: 'Select two distinct valid ledger accounts.' };
  const accountingDate = String(alert.transactionDate || alert.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(accountingDate)) return { success: false, error: 'The bank transaction has no valid accounting date.' };
  const eventId = 'bankadj_' + hashTransactionKey([options.branchId, alert.id]);
  const sourceRef = db.collection('accounting_source_events').doc(eventId);
  const journalRef = db.collection('accounting_journal_entries').doc(eventId);
  const alertRef = db.collection('bank_email_transactions').doc(alert.id);
  const auditRef = db.collection('audit_logs').doc();
  const narration = String(options.narration || ('Bank reconciliation: ' + alert.bankName + ' Ref ' + (alert.referenceNumber || 'N/A'))).slice(0, 1000);
  const lines = [
    { lineNo: 1, accountId: options.debitAccount, debit: Number(amount.toFixed(2)), credit: 0, narration },
    { lineNo: 2, accountId: options.creditAccount, debit: 0, credit: Number(amount.toFixed(2)), narration },
  ];
  try {
    const result = await db.runTransaction(async (tx: any) => {
      const [currentAlertSnap, sourceSnap, journalSnap, periodsSnap] = await Promise.all([
        tx.get(alertRef), tx.get(sourceRef), tx.get(journalRef),
        tx.get(db.collection('accounting_periods').where('isLocked', '==', true)),
      ]);
      if (!currentAlertSnap.exists || currentAlertSnap.data()?.branchId !== options.branchId) throw new Error('Bank alert no longer exists for this institution.');
      if (journalSnap.exists) {
        const existingJournal = journalSnap.data() || {};
        if (String(existingJournal.branchId || '') !== options.branchId) throw new Error('Existing journal belongs to another institution.');
        tx.update(alertRef, { reconciliationStatus: 'VERIFIED', status: 'VERIFIED', postedJournalId: journalRef.id, matchedVoucherId: journalRef.id, matchedVoucherType: 'Bank Adjustment Journal', approvedBy: options.approvedBy, approvedAt: new Date().toISOString(), requiresAccountantApproval: false, updatedAt: new Date().toISOString() });
        return { alreadyPosted: true, journalId: journalRef.id };
      }
      if (sourceSnap.exists) throw new Error('An accounting source event exists without its journal. Audit reconciliation is required.');
      const currentAlert = currentAlertSnap.data() || {};
      if (currentAlert.reconciliationStatus === 'VERIFIED') throw new Error('Bank transaction was already reconciled.');
      if (currentAlert.matchedPaymentId) throw new Error('This credit is linked to a student fee payment and cannot be posted as a second journal.');
      const lockedPeriods = periodsSnap.docs.map((doc: any) => ({ id: doc.id, ...(doc.data() || {}) }))
        .filter((period: any) => !period.branchId || period.branchId === 'all' || period.branchId === options.branchId);
      const event = {
        id: eventId, eventId, sourceModule: 'bank_adjustment' as const, sourceRecordId: alert.id,
        branchId: options.branchId, accountingDate, currency: 'INR', narration, amount,
        status: 'approved', postingStatus: 'pending', requiredApprovals: [],
        completedApprovals: ['bank_reconciliation', 'accountant'], auditReason: 'Accountant-approved Gmail bank transaction reconciliation.',
        lines,
      };
      const validation = validateAccountingSourceEvent(event, { lockedPeriods });
      if (!validation.ok) throw new Error(validation.error);
      const now = new Date().toISOString();
      tx.create(sourceRef, { ...event, postingStatus: 'posted', journalEntryId: journalRef.id, postedAt: now, postedBy: options.approvedBy, createdAt: now, updatedAt: now });
      tx.create(journalRef, {
        id: journalRef.id, eventId, sourceModule: 'bank_adjustment', sourceRecordId: alert.id,
        branchId: options.branchId, accountingDate, currency: 'INR', narration, lines,
        totalDebit: validation.totalDebit, totalCredit: validation.totalCredit, status: 'posted',
        postedBy: options.approvedBy, postedRole: options.approvedRole || 'authorised_finance', postedAt: now, createdAt: now, idempotencyKey: eventId,
      });
      tx.update(alertRef, {
        reconciliationStatus: 'VERIFIED', status: 'VERIFIED', postedJournalId: journalRef.id,
        matchedVoucherId: journalRef.id, matchedVoucherType: 'Bank Adjustment Journal',
        approvedBy: options.approvedBy, approvedAt: now, requiresAccountantApproval: false, updatedAt: now,
      });
      tx.create(auditRef, {
        action: 'ACCOUNTING_EVENT_POSTED', module: 'bank_reconciliation', recordId: alert.id,
        accountingEventId: eventId, journalEntryId: journalRef.id, branchId: options.branchId,
        actor: options.approvedBy, actorRole: options.approvedRole || 'authorised_finance', createdAt: now, narration,
      });
      return { alreadyPosted: false, journalId: journalRef.id };
    });
    const persistedJournal = await journalRef.get();
    const persistedData = persistedJournal.data() || {};
    const debit = Number(persistedData.totalDebit || 0);
    const credit = Number(persistedData.totalCredit || 0);
    if (!persistedJournal.exists || persistedData.status !== 'posted' || String(persistedData.branchId || '') !== options.branchId || Math.abs(debit - credit) > 0.005) {
      await db.collection('accounting_posting_exceptions').doc(eventId).set({
        eventId, branchId: options.branchId, reason: 'BANK_JOURNAL_POSTING_VERIFICATION_FAILED',
        status: 'Quarantined', timestamp: new Date().toISOString(),
      }, { merge: true });
      return { success: false, error: 'Persisted journal verification failed. The transaction has been quarantined for audit.' };
    }
    const updatedAlerts = await getBranchBankAlerts(options.branchId);
    return { success: true, journalVoucherId: result.journalId, alert: updatedAlerts.find(item => item.id === alertId) || alert };
  } catch (error: unknown) {
    return { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Unable to post bank adjustment journal.' };
  }
}
/**
 * Computes Bank Reconciliation Statement summary for a branch.
 */
export async function getBankReconciliationStatement(
  branchId: string,
  financialYear: string = '2026-27'
): Promise<BankReconciliationSummary> {
  const requestedYear = Number(String(financialYear).split('-')[0]);
  const currentYear = new Date().getFullYear();
  const currentFinancialYearStart = new Date().getMonth() >= 3 ? currentYear : currentYear - 1;
  const startYear = Number.isFinite(requestedYear) && requestedYear >= 2000 && requestedYear <= 2100 ? requestedYear : currentFinancialYearStart;
  const alerts = await getBranchBankAlerts(branchId, undefined, { startDate: startYear + '-04-01', endDate: (startYear + 1) + '-03-31' });

  let verifiedInflow = 0;
  let verifiedOutflow = 0;
  let unreconciledInflow = 0;
  let unreconciledOutflow = 0;
  let verifiedCount = 0;
  let pendingApprovalCount = 0;

  for (const alert of alerts) {
    if (alert.reconciliationStatus === 'VERIFIED') {
      verifiedCount++;
      if (alert.type === 'CREDIT') verifiedInflow += alert.amount;
      else verifiedOutflow += alert.amount;
    } else {
      pendingApprovalCount++;
      if (alert.type === 'CREDIT') unreconciledInflow += alert.amount;
      else unreconciledOutflow += alert.amount;
    }
  }

  const bankBalanceAsPerEmail = (verifiedInflow + unreconciledInflow) - (verifiedOutflow + unreconciledOutflow);
  const bankBalanceAsPerLedger = verifiedInflow - verifiedOutflow;
  const netVariance = bankBalanceAsPerEmail - bankBalanceAsPerLedger;

  return {
    branchId,
    financialYear,
    bankBalanceAsPerEmail,
    bankBalanceAsPerLedger,
    unreconciledInflow,
    unreconciledOutflow,
    netVariance,
    totalAlertsProcessed: alerts.length,
    verifiedCount,
    pendingApprovalCount,
  };
}

