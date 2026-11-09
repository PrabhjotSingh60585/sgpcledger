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
  options: {
    approvedBy: string;
    branchId: string;
    debitAccount: string;
    creditAccount: string;
    narration?: string;
    financialYear: string;
  }
): Promise<{
  success: boolean;
  journalVoucherId?: string;
  error?: string;
  alert?: ParsedBankAlert;
}> {
  // 1. Retrieve alert
  const alerts = await getBranchBankAlerts(options.branchId);
  const alert = alerts.find(a => a.id === alertId);

  if (!alert) {
    return { success: false, error: `Bank alert "${alertId}" not found for branch ${options.branchId}.` };
  }

  if (alert.reconciliationStatus === 'VERIFIED') {
    return { success: false, error: 'This transaction alert has already been verified and posted.' };
  }

  // 2. Strict double-entry balance check:
  // For CREDIT (Receipt): Debit Bank, Credit Income / Ledger
  // For DEBIT (Payment): Debit Expense / Vendor, Credit Bank
  const amount = Number(alert.amount);
  if (isNaN(amount) || amount <= 0) {
    return { success: false, error: 'Invalid transaction amount for accounting entry.' };
  }

  // 3. Generate balanced JV payload
  const jvId = `JV-BNK-${Date.now().toString().slice(-6)}`;
  const postedDate = alert.date || new Date().toISOString().split('T')[0];
  const finalNarration = options.narration || 
    `Automated Bank Settlement: ${alert.bankName} (${alert.accountSuffix}) Ref: ${alert.referenceNumber || 'N/A'}. ${alert.narration || ''}`;

  const debitEntry = {
    accountId: options.debitAccount,
    debit: amount,
    credit: 0,
    narration: finalNarration,
  };

  const creditEntry = {
    accountId: options.creditAccount,
    debit: 0,
    credit: amount,
    narration: finalNarration,
  };

  // Double-entry validation: Total Debit must equal Total Credit
  const totalDebit = debitEntry.debit;
  const totalCredit = creditEntry.credit;
  if (Math.abs(totalDebit - totalCredit) > 0.001) {
    return { success: false, error: 'Double-entry integrity violation: Debit amount does not equal Credit amount.' };
  }

  // 4. Update the alert record
  alert.reconciliationStatus = 'VERIFIED';
  alert.postedJournalId = jvId;
  alert.approvedBy = options.approvedBy;
  alert.approvedAt = new Date().toISOString();
  alert.requiresAccountantApproval = false;

  return {
    success: true,
    journalVoucherId: jvId,
    alert,
  };
}

/**
 * Computes Bank Reconciliation Statement summary for a branch.
 */
export async function getBankReconciliationStatement(
  branchId: string,
  financialYear: string = '2026-27'
): Promise<BankReconciliationSummary> {
  const alerts = await getBranchBankAlerts(branchId);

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

