/**
 * SGPC Ledger – Central Verified Payment Settlement Engine
 * 
 * Phase 2 Implementation of Financial Posting & Bank Settlement Control Plan.
 * 
 * Core Accounting Mandate:
 * 1. Accrual ≠ Movement: An approved salary, bill, or purchase creates an obligation/liability.
 *    Money only moves when a verified settlement is recorded with confirmed bank/cash evidence.
 * 2. No Duplicate Expenses: Settling a payable debits the liability (e.g. Salaries Payable, Sundry Creditors)
 *    and credits Bank/Cash. It NEVER records a second expense.
 * 3. Advances Are Not Expenses: Advance disbursement debits Staff Advance Receivable (Asset) and credits Bank.
 *    Return/refund of unused advance debits Bank and credits Staff Advance Receivable.
 * 4. Idempotency & Over-Settlement Protection:
 *    Every settlement has a deterministic idempotency key.
 *    Settled amount cannot exceed the remaining outstanding balance.
 */

import { createHash } from 'crypto';
import {
  UnifiedFinancialTransaction,
  JournalVoucher,
  JournalVoucherEntry,
  AccountHead,
} from './types';
import {
  getMasterAccountById,
  validateAccountTransactionEligibility,
  recordUnifiedTransaction,
  getMasterSalaryPayableLedgers,
  getMasterCreditorsLedgers,
  getMasterAdvanceControlLedgers,
  getStoredUnifiedTransactions,
} from './financial-master-service';
import {
  getStoredJournalVouchers,
  saveStoredJournalVouchers,
} from './accounts-store';

export const SETTLEMENT_REGISTRY_STORAGE_KEY = 'sgpc_verified_settlement_registry_v1';

export type SettlementSourceModule =
  | 'salary'
  | 'advance'
  | 'vendor_bill'
  | 'purchase'
  | 'grant';

export type SettlementEvidenceType =
  | 'bank_statement'
  | 'cheque_cleared'
  | 'utr_confirmed'
  | 'cash_custody';

export interface VerifiedSettlementRequest {
  sourceId: string;
  sourceModule: SettlementSourceModule;
  branchId: string;
  authorizedAmount: number; // Total approved/sanctioned amount
  settledAmount: number;    // Amount being settled now (> 0)
  paymentMode: 'BANK' | 'CHEQUE' | 'CASH';
  bankAccountId: string;    // Liquid Asset ledger (Bank or Cash)
  paymentReference: string; // UTR, Cheque number, Bank transfer reference
  evidenceType: SettlementEvidenceType;
  evidenceRef?: string;     // Statement line ID or proof attachment reference
  transactionDate?: string; // YYYY-MM-DD (defaults to today)
  narration?: string;
  tallyVoucherReference?: string;
  idempotencyKey?: string;  // If omitted, computed deterministically
  actorUid?: string;
  actorName?: string;
  isRefundOrReturn?: boolean; // True for unused advance return/refund to institution
  payableAccountId?: string;  // Optional explicit ledger override (e.g., custom payable account)
}

export interface VerifiedSettlementRecord {
  settlementId: string;
  idempotencyKey: string;
  sourceId: string;
  sourceModule: SettlementSourceModule;
  branchId: string;
  authorizedAmount: number;
  settledAmount: number;
  totalSettledAfter: number;
  outstandingBalanceAfter: number;
  isFullySettled: boolean;
  paymentMode: 'BANK' | 'CHEQUE' | 'CASH';
  bankAccountId: string;
  bankAccountName: string;
  payableAccountId: string;
  payableAccountName: string;
  paymentReference: string;
  evidenceType: SettlementEvidenceType;
  evidenceRef?: string;
  transactionDate: string;
  narration: string;
  tallyVoucherReference?: string;
  unifiedTransactionId: string;
  journalVoucherId?: string;
  actorUid?: string;
  actorName?: string;
  createdAt: string;
  isRefundOrReturn?: boolean;
}

export interface VerifiedSettlementResult {
  success: boolean;
  settlementId: string;
  idempotencyKey: string;
  status: 'settled' | 'partially_settled' | 'already_settled' | 'rejected';
  voucherNumber?: string;
  transactionId?: string;
  sourceId: string;
  sourceModule: SettlementSourceModule;
  authorizedAmount: number;
  settledAmount: number;
  totalSettledAmount: number;
  outstandingBalance: number;
  isFullySettled: boolean;
  message: string;
  error?: string;
  journalVoucher?: JournalVoucher;
  unifiedTransaction?: UnifiedFinancialTransaction;
}

/**
 * Retrieve all verified settlement records from persistent storage.
 */
export function getStoredSettlementRecords(): VerifiedSettlementRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SETTLEMENT_REGISTRY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to read settlement registry:', err);
    return [];
  }
}

/**
 * Persist verified settlement records to persistent storage.
 */
export function saveStoredSettlementRecords(records: VerifiedSettlementRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SETTLEMENT_REGISTRY_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent('sgpc:settlement-recorded'));
  } catch (err) {
    console.error('Failed to save settlement registry:', err);
  }
}

/**
 * Computes a deterministic idempotency key for a settlement event.
 */
export function computeSettlementIdempotencyKey(
  sourceModule: SettlementSourceModule,
  sourceId: string,
  paymentReference: string,
  isRefundOrReturn?: boolean
): string {
  const normRef = (paymentReference || '').trim().toLowerCase();
  const raw = `${sourceModule}:${sourceId}:${normRef}:${isRefundOrReturn ? 'return' : 'settle'}`;
  const hash = createHash('sha256').update(raw).digest('hex').slice(0, 24);
  return `settle_${sourceModule}_${hash}`;
}

/**
 * Retrieve all historical settlements for a specific source record.
 */
export function getSettlementHistoryForSource(
  sourceModule: SettlementSourceModule,
  sourceId: string
): VerifiedSettlementRecord[] {
  const all = getStoredSettlementRecords();
  return all.filter((r) => r.sourceModule === sourceModule && r.sourceId === sourceId);
}

/**
 * Calculates current settled and outstanding figures for a source record.
 */
export function getSettlementSummary(
  sourceModule: SettlementSourceModule,
  sourceId: string,
  authorizedAmount: number
): {
  totalSettled: number;
  totalRefunded: number;
  netSettled: number;
  outstanding: number;
  isFullySettled: boolean;
  records: VerifiedSettlementRecord[];
} {
  const records = getSettlementHistoryForSource(sourceModule, sourceId);
  let totalSettled = 0;
  let totalRefunded = 0;

  for (const r of records) {
    if (r.isRefundOrReturn) {
      totalRefunded += Number(r.settledAmount) || 0;
    } else {
      totalSettled += Number(r.settledAmount) || 0;
    }
  }

  const netSettled = totalSettled - totalRefunded;
  const outstanding = Math.max(0, authorizedAmount - netSettled);
  const isFullySettled = authorizedAmount > 0 && outstanding <= 0.001;

  return {
    totalSettled: Number(totalSettled.toFixed(2)),
    totalRefunded: Number(totalRefunded.toFixed(2)),
    netSettled: Number(netSettled.toFixed(2)),
    outstanding: Number(outstanding.toFixed(2)),
    isFullySettled,
    records,
  };
}

/**
 * Resolves the appropriate default payable / control account head for a given module.
 */
export function resolveSettlementControlAccount(
  sourceModule: SettlementSourceModule,
  branchId: string,
  explicitAccountId?: string
): AccountHead | undefined {
  if (explicitAccountId) {
    const acc = getMasterAccountById(explicitAccountId);
    if (acc) return acc;
  }

  switch (sourceModule) {
    case 'salary': {
      const candidates = getMasterSalaryPayableLedgers(branchId);
      return candidates[0] || getMasterAccountById('acc-2050');
    }
    case 'vendor_bill':
    case 'purchase': {
      const candidates = getMasterCreditorsLedgers(branchId);
      return candidates[0] || getMasterAccountById('acc-2010');
    }
    case 'advance': {
      const candidates = getMasterAdvanceControlLedgers(branchId);
      return candidates[0] || getMasterAccountById('acc-1050');
    }
    case 'grant': {
      return getMasterAccountById('acc-3040') || getMasterAccountById('acc-2010');
    }
    default:
      return undefined;
  }
}

/**
 * Execute a verified payment settlement against an authorized financial obligation.
 * 
 * Enforces:
 * 1. Required bank evidence and payment reference.
 * 2. Idempotency against duplicate processing.
 * 3. Outstanding balance ceiling (no over-settlement).
 * 4. Proper double-entry debit/credit without duplicate expense creation.
 * 5. Master Account Liquidity Protection.
 */
export async function executeVerifiedSettlement(
  request: VerifiedSettlementRequest
): Promise<VerifiedSettlementResult> {
  const {
    sourceId,
    sourceModule,
    branchId,
    authorizedAmount,
    settledAmount,
    paymentMode,
    bankAccountId,
    paymentReference,
    evidenceType,
    evidenceRef,
    transactionDate = new Date().toISOString().slice(0, 10),
    narration: customNarration,
    tallyVoucherReference,
    actorUid,
    actorName = 'Finance Officer',
    isRefundOrReturn = false,
    payableAccountId: explicitPayableId,
  } = request;

  // 1. Mandatory Parameter Validation
  if (!sourceId || sourceId.trim().length === 0) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: 0,
      settledAmount: 0,
      totalSettledAmount: 0,
      outstandingBalance: 0,
      isFullySettled: false,
      message: 'Settlement rejected: Source ID is required.',
      error: 'SOURCE_ID_REQUIRED',
    };
  }

  if (!branchId || branchId.trim().length === 0) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: 0,
      settledAmount: 0,
      totalSettledAmount: 0,
      outstandingBalance: 0,
      isFullySettled: false,
      message: 'Settlement rejected: Branch ID is required.',
      error: 'BRANCH_ID_REQUIRED',
    };
  }

  if (!paymentReference || paymentReference.trim().length < 3) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount,
      settledAmount,
      totalSettledAmount: 0,
      outstandingBalance: authorizedAmount,
      isFullySettled: false,
      message: 'Settlement rejected: A valid bank payment reference (UTR, Cheque No, or Bank Ref >= 3 chars) is mandatory.',
      error: 'PAYMENT_REFERENCE_MANDATORY',
    };
  }

  const validEvidenceTypes: SettlementEvidenceType[] = [
    'bank_statement',
    'cheque_cleared',
    'utr_confirmed',
    'cash_custody',
  ];
  if (!evidenceType || !validEvidenceTypes.includes(evidenceType)) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount,
      settledAmount,
      totalSettledAmount: 0,
      outstandingBalance: authorizedAmount,
      isFullySettled: false,
      message: `Settlement rejected: Invalid evidence type '${evidenceType}'. Must be one of: ${validEvidenceTypes.join(', ')}.`,
      error: 'INVALID_EVIDENCE_TYPE',
    };
  }

  const numAuthorized = Number(authorizedAmount);
  const numSettled = Number(settledAmount);

  if (!Number.isFinite(numAuthorized) || numAuthorized <= 0) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: 0,
      settledAmount: 0,
      totalSettledAmount: 0,
      outstandingBalance: 0,
      isFullySettled: false,
      message: 'Settlement rejected: Authorized amount must be a positive number.',
      error: 'INVALID_AUTHORIZED_AMOUNT',
    };
  }

  if (!Number.isFinite(numSettled) || numSettled <= 0) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: numAuthorized,
      settledAmount: 0,
      totalSettledAmount: 0,
      outstandingBalance: numAuthorized,
      isFullySettled: false,
      message: 'Settlement rejected: Settled amount must be strictly greater than 0.',
      error: 'INVALID_SETTLED_AMOUNT',
    };
  }

  // 2. Validate Bank/Cash Account
  const bankAccount = getMasterAccountById(bankAccountId);
  if (!bankAccount) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: numAuthorized,
      settledAmount: numSettled,
      totalSettledAmount: 0,
      outstandingBalance: numAuthorized,
      isFullySettled: false,
      message: `Settlement rejected: Liquid Account '${bankAccountId}' was not found in Account Master.`,
      error: 'BANK_ACCOUNT_NOT_FOUND',
    };
  }

  const bankEligibility = validateAccountTransactionEligibility(bankAccountId, {
    action: isRefundOrReturn ? 'debit' : 'credit',
    amount: numSettled,
  });
  if (!bankEligibility.allowed) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: numAuthorized,
      settledAmount: numSettled,
      totalSettledAmount: 0,
      outstandingBalance: numAuthorized,
      isFullySettled: false,
      message: `Settlement rejected: Bank account ineligible (${bankEligibility.reason})`,
      error: bankEligibility.reason,
    };
  }

  // 3. Resolve Payable / Obligation Control Ledger
  const controlAccount = resolveSettlementControlAccount(sourceModule, branchId, explicitPayableId);
  if (!controlAccount) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey: '',
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: numAuthorized,
      settledAmount: numSettled,
      totalSettledAmount: 0,
      outstandingBalance: numAuthorized,
      isFullySettled: false,
      message: `Settlement rejected: No eligible liability/control ledger configured for module '${sourceModule}'.`,
      error: 'CONTROL_ACCOUNT_NOT_CONFIGURED',
    };
  }

  // 4. Deterministic Idempotency Check
  const idempotencyKey =
    request.idempotencyKey ||
    computeSettlementIdempotencyKey(sourceModule, sourceId, paymentReference, isRefundOrReturn);

  const existingSettlements = getStoredSettlementRecords();
  const duplicate = existingSettlements.find((s) => s.idempotencyKey === idempotencyKey);
  if (duplicate) {
    const summary = getSettlementSummary(sourceModule, sourceId, numAuthorized);
    return {
      success: true,
      settlementId: duplicate.settlementId,
      idempotencyKey,
      status: 'already_settled',
      voucherNumber: duplicate.paymentReference,
      transactionId: duplicate.unifiedTransactionId,
      sourceId,
      sourceModule,
      authorizedAmount: numAuthorized,
      settledAmount: duplicate.settledAmount,
      totalSettledAmount: summary.netSettled,
      outstandingBalance: summary.outstanding,
      isFullySettled: summary.isFullySettled,
      message: `Idempotent replay: Settlement already verified and posted under ID ${duplicate.settlementId} (Tx #${duplicate.unifiedTransactionId}).`,
    };
  }

  // 5. Enforce Balance Ceiling & Calculate Outstanding Balance
  const currentSummary = getSettlementSummary(sourceModule, sourceId, numAuthorized);

  if (isRefundOrReturn) {
    // Return of unused advance: cannot return more than net currently disbursed
    if (numSettled > currentSummary.netSettled + 0.001) {
      return {
        success: false,
        settlementId: '',
        idempotencyKey,
        status: 'rejected',
        sourceId,
        sourceModule,
        authorizedAmount: numAuthorized,
        settledAmount: numSettled,
        totalSettledAmount: currentSummary.netSettled,
        outstandingBalance: currentSummary.outstanding,
        isFullySettled: currentSummary.isFullySettled,
        message: `Settlement rejected: Refund amount (₹${numSettled}) exceeds net disbursed advance balance (₹${currentSummary.netSettled}).`,
        error: 'REFUND_EXCEEDS_DISBURSED',
      };
    }
  } else {
    // Normal disbursement / payable settlement: cannot exceed remaining outstanding
    if (numSettled > currentSummary.outstanding + 0.001) {
      return {
        success: false,
        settlementId: '',
        idempotencyKey,
        status: 'rejected',
        sourceId,
        sourceModule,
        authorizedAmount: numAuthorized,
        settledAmount: numSettled,
        totalSettledAmount: currentSummary.netSettled,
        outstandingBalance: currentSummary.outstanding,
        isFullySettled: currentSummary.isFullySettled,
        message: `Settlement rejected: Settled amount (₹${numSettled}) exceeds remaining outstanding balance (₹${currentSummary.outstanding}).`,
        error: 'AMOUNT_EXCEEDS_OUTSTANDING',
      };
    }
  }

  // 6. Double-Entry Posting Definitions
  // Mapping:
  // - Salary: Dr Salary Payable, Cr Bank
  // - Vendor Bill / Purchase: Dr Sundry Creditors, Cr Bank
  // - Advance: Dr Staff Advance Receivable, Cr Bank
  // - Advance Return: Dr Bank, Cr Staff Advance Receivable
  // - Grant: Dr Grant Allocation, Cr Bank
  let debitAccountId = '';
  let creditAccountId = '';
  let unifiedModule: UnifiedFinancialTransaction['sourceModule'] = 'bill_payment';

  if (isRefundOrReturn) {
    // Money comes into bank, reduces advance receivable
    debitAccountId = bankAccount.id;
    creditAccountId = controlAccount.id;
    unifiedModule = 'advance_settlement';
  } else {
    // Money leaves bank to discharge liability or disburse advance
    debitAccountId = controlAccount.id;
    creditAccountId = bankAccount.id;

    if (sourceModule === 'salary') {
      unifiedModule = 'payroll_disbursement';
    } else if (sourceModule === 'advance') {
      unifiedModule = 'advance_disbursement';
    } else if (sourceModule === 'purchase') {
      unifiedModule = 'purchase_payment';
    } else if (sourceModule === 'grant') {
      unifiedModule = 'grant_disbursement';
    } else {
      unifiedModule = 'bill_payment';
    }
  }

  const defaultNarration = isRefundOrReturn
    ? `Refund/Return of unused advance for #${sourceId} via ${paymentMode} (Ref: ${paymentReference}, Evidence: ${evidenceType})`
    : `Verified payment settlement for ${sourceModule} #${sourceId} via ${paymentMode} (Ref: ${paymentReference}, Evidence: ${evidenceType})`;
  const finalNarration = customNarration?.trim() || defaultNarration;

  const settlementId = `SETTLE-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // 7. Post through Common Accounting Engine (Master Accounts & Day Book)
  const engineResult = await recordUnifiedTransaction({
    branchId,
    transactionDate,
    amount: numSettled,
    sourceModule: unifiedModule,
    narration: finalNarration,
    debitAccountId,
    creditAccountId,
    referenceNumber: paymentReference,
    tallyVoucherReference,
    approvalStatus: 'Approved',
    paymentStatus: 'Paid', // Verified settlement moves liquid funds
    user: actorName,
    auditReason: `Verified settlement: ${evidenceType} confirmed with reference '${paymentReference}'`,
    metadata: {
      settlementId,
      idempotencyKey,
      evidenceType,
      evidenceRef,
      sourceId,
      sourceModule,
      authorizedAmount: numAuthorized,
      settledAmount: numSettled,
      isRefundOrReturn,
      actorUid,
      actorName,
    },
  });

  if (!engineResult.success || !engineResult.transaction) {
    return {
      success: false,
      settlementId: '',
      idempotencyKey,
      status: 'rejected',
      sourceId,
      sourceModule,
      authorizedAmount: numAuthorized,
      settledAmount: numSettled,
      totalSettledAmount: currentSummary.netSettled,
      outstandingBalance: currentSummary.outstanding,
      isFullySettled: currentSummary.isFullySettled,
      message: `Settlement rejected by accounting engine: ${engineResult.message}`,
      error: engineResult.error || engineResult.message,
    };
  }

  // 8. Generate Balanced Double-Entry Journal Voucher
  const jvNumber = `JV-SETTLE-${settlementId.slice(-8)}`;
  const jvEntries: JournalVoucherEntry[] = [
    {
      id: `jve-dr-${settlementId}`,
      accountId: debitAccountId,
      accountName: isRefundOrReturn ? bankAccount.name : controlAccount.name,
      accountCode: isRefundOrReturn ? bankAccount.code : controlAccount.code,
      debit: numSettled,
      credit: 0,
      particulars: isRefundOrReturn
        ? `Refund received in ${bankAccount.name}`
        : `Discharge of ${controlAccount.name} via ${paymentMode}`,
    },
    {
      id: `jve-cr-${settlementId}`,
      accountId: creditAccountId,
      accountName: isRefundOrReturn ? controlAccount.name : bankAccount.name,
      accountCode: isRefundOrReturn ? controlAccount.code : bankAccount.code,
      debit: 0,
      credit: numSettled,
      particulars: isRefundOrReturn
        ? `Credit to ${controlAccount.name}`
        : `Disbursed from ${bankAccount.name} (${paymentReference})`,
    },
  ];

  const journalVoucher: JournalVoucher = {
    id: `jv-${settlementId}`,
    voucherNumber: jvNumber,
    date: transactionDate,
    referenceNumber: paymentReference,
    narration: finalNarration,
    entries: jvEntries,
    totalDebit: numSettled,
    totalCredit: numSettled,
    status: 'Posted',
    voucherType: isRefundOrReturn ? 'Receipt' : 'Payment',
    branchId,
    preparedBy: actorName,
    approvedBy: actorName,
    approvedAt: new Date().toISOString(),
    postedBy: actorName,
    postedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  try {
    const jvs = getStoredJournalVouchers();
    jvs.unshift(journalVoucher);
    saveStoredJournalVouchers(jvs, branchId);
  } catch (err) {
    console.warn('Could not persist journal voucher for settlement:', err);
  }

  // 9. Update Figures and Persist to Settlement Registry
  const newNetSettled = isRefundOrReturn
    ? currentSummary.netSettled - numSettled
    : currentSummary.netSettled + numSettled;
  const newOutstanding = Math.max(0, numAuthorized - newNetSettled);
  const isFullySettled = newOutstanding <= 0.001;

  const record: VerifiedSettlementRecord = {
    settlementId,
    idempotencyKey,
    sourceId,
    sourceModule,
    branchId,
    authorizedAmount: numAuthorized,
    settledAmount: numSettled,
    totalSettledAfter: Number(newNetSettled.toFixed(2)),
    outstandingBalanceAfter: Number(newOutstanding.toFixed(2)),
    isFullySettled,
    paymentMode,
    bankAccountId: bankAccount.id,
    bankAccountName: bankAccount.name,
    payableAccountId: controlAccount.id,
    payableAccountName: controlAccount.name,
    paymentReference,
    evidenceType,
    evidenceRef,
    transactionDate,
    narration: finalNarration,
    tallyVoucherReference,
    unifiedTransactionId: engineResult.transaction.transactionId,
    journalVoucherId: journalVoucher.id,
    actorUid,
    actorName,
    createdAt: new Date().toISOString(),
    isRefundOrReturn,
  };

  existingSettlements.unshift(record);
  saveStoredSettlementRecords(existingSettlements);

  return {
    success: true,
    settlementId,
    idempotencyKey,
    status: isFullySettled ? 'settled' : 'partially_settled',
    voucherNumber: jvNumber,
    transactionId: engineResult.transaction.transactionId,
    sourceId,
    sourceModule,
    authorizedAmount: numAuthorized,
    settledAmount: numSettled,
    totalSettledAmount: Number(newNetSettled.toFixed(2)),
    outstandingBalance: Number(newOutstanding.toFixed(2)),
    isFullySettled,
    message: isFullySettled
      ? `Settlement complete. Full authorized amount ₹${numAuthorized} settled via ${paymentMode} (${paymentReference}).`
      : `Partial settlement of ₹${numSettled} recorded. Remaining outstanding balance: ₹${newOutstanding}.`,
    journalVoucher,
    unifiedTransaction: engineResult.transaction,
  };
}
