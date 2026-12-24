/**
 * SGPC Ledger – Central Evidence & Verification Infrastructure
 * 
 * Provides unified financial evidence registration, SHA-256 document fingerprinting,
 * multi-module reusability, and deterministic data matching across:
 * - Salary Desk (Bank-stamped letters, payroll execution reports)
 * - Fee Hub (Counter deposit slips, bank credits, Gmail notifications)
 * - Advance Management (Bank debits, UTR confirmations)
 * - Purchase & Bill Management (Invoices, payment evidence)
 * - Grant Management (Sanction orders, bank credits)
 */

import { createHash } from 'crypto';

export const EVIDENCE_STORAGE_KEY = 'sgpc_central_financial_evidence_v1';

export type FinancialEvidenceType =
  | 'bank_statement'
  | 'bank_stamped_letter'
  | 'deposit_receipt'
  | 'gmail_credit'
  | 'cheque_cleared'
  | 'payment_report'
  | 'internal_order';

export type FinancialEvidenceStatus =
  | 'Awaiting_Verification'
  | 'Partially_Verified'
  | 'Verified'
  | 'Mismatch'
  | 'Rejected';

export interface FinancialEvidenceRecord {
  id: string;
  sha256Fingerprint: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  branchId: string;
  financialYear: string;
  sourceModule: 'salary' | 'fee' | 'advance' | 'purchase' | 'grant' | 'banking';
  sourceRecordId?: string;
  evidenceType: FinancialEvidenceType;
  uploadedBy: string;
  uploadedAt: string;
  extractedData: Record<string, unknown>;
  verificationStatus: FinancialEvidenceStatus;
  matchSummary?: {
    totalItems: number;
    matchedItems: number;
    mismatchedItems: number;
    pendingItems: number;
    totalAmount: number;
    verifiedAmount: number;
  };
  linkedJournalVoucherId?: string;
  notes?: string;
}

export function computeFileSha256(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

export function getStoredEvidence(branchId?: string): FinancialEvidenceRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EVIDENCE_STORAGE_KEY);
    const records: FinancialEvidenceRecord[] = raw ? JSON.parse(raw) : [];
    if (!branchId || branchId === 'all' || branchId === 'central') return records;
    return records.filter((r) => r.branchId === branchId);
  } catch (err) {
    console.error('[CentralEvidenceService] Could not parse evidence records', err);
    return [];
  }
}

export function saveStoredEvidence(records: FinancialEvidenceRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(EVIDENCE_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent('sgpc:evidence-updated'));
  } catch (err) {
    console.error('[CentralEvidenceService] Could not save evidence records', err);
  }
}

/**
 * Registers new financial evidence. Enforces SHA-256 fingerprint deduplication
 * to prevent the exact same statement or receipt from being processed twice.
 */
export function registerFinancialEvidence(input: {
  fileName: string;
  fileSize: number;
  mimeType: string;
  branchId: string;
  financialYear: string;
  sourceModule: FinancialEvidenceRecord['sourceModule'];
  sourceRecordId?: string;
  evidenceType: FinancialEvidenceType;
  uploadedBy: string;
  contentForHash?: string | Buffer;
  extractedData?: Record<string, unknown>;
  notes?: string;
}): { success: boolean; evidence?: FinancialEvidenceRecord; message: string } {
  const existingRecords = getStoredEvidence();
  const hash = input.contentForHash
    ? computeFileSha256(input.contentForHash)
    : createHash('sha256')
        .update(`${input.fileName}:${input.fileSize}:${input.uploadedBy}:${input.branchId}`)
        .digest('hex');

  // Duplicate document fingerprint guard
  const duplicate = existingRecords.find(
    (r) => r.sha256Fingerprint === hash && r.branchId === input.branchId
  );
  if (duplicate) {
    return {
      success: false,
      evidence: duplicate,
      message: `Duplicate document detected (Evidence ID: ${duplicate.id}). This document has already been registered on ${duplicate.uploadedAt.slice(0, 10)}.`,
    };
  }

  const evidenceId = `EVD-${Date.now().toString(36).toUpperCase()}-${hash.slice(0, 6).toUpperCase()}`;
  const record: FinancialEvidenceRecord = {
    id: evidenceId,
    sha256Fingerprint: hash,
    fileName: input.fileName,
    fileSize: input.fileSize,
    mimeType: input.mimeType,
    branchId: input.branchId || 'main',
    financialYear: input.financialYear || '2026-2027',
    sourceModule: input.sourceModule,
    sourceRecordId: input.sourceRecordId,
    evidenceType: input.evidenceType,
    uploadedBy: input.uploadedBy,
    uploadedAt: new Date().toISOString(),
    extractedData: input.extractedData || {},
    verificationStatus: 'Awaiting_Verification',
    notes: input.notes,
  };

  saveStoredEvidence([record, ...existingRecords]);
  return {
    success: true,
    evidence: record,
    message: `Financial evidence registered successfully (${evidenceId}). Ready for verification.`,
  };
}

/**
 * Staff-Wise Verification Engine for Salary Disbursement:
 * Compares approved salary records with extracted bank disbursement data.
 * Exact match on masked account and net salary is required for automatic matching.
 */
export interface StaffDisbursementMatchResult {
  salaryId: string;
  staffName: string;
  employeeId: string;
  maskedAccount: string;
  approvedNetSalary: number;
  actualTransferredAmount: number;
  utrOrReference?: string;
  status: 'Matched' | 'Mismatch' | 'Pending';
  remarks?: string;
}

export function matchStaffSalaryEvidence(
  approvedSalaries: Array<{
    id: string;
    employeeId: string;
    netSalary: number;
    employeeName?: string;
    bankAccountNo?: string;
  }>,
  extractedTransfers: Array<{
    accountNo?: string;
    amount: number;
    utr?: string;
    beneficiaryName?: string;
  }>
): {
  results: StaffDisbursementMatchResult[];
  summary: {
    totalApprovedAmount: number;
    totalVerifiedAmount: number;
    pendingAmount: number;
    matchedCount: number;
    mismatchCount: number;
    pendingCount: number;
  };
} {
  let verifiedAmount = 0;
  let matchedCount = 0;
  let mismatchCount = 0;
  let pendingCount = 0;

  const results: StaffDisbursementMatchResult[] = approvedSalaries.map((sal) => {
    const rawAcc = String(sal.bankAccountNo || '').trim();
    const last4 = rawAcc.slice(-4) || 'XXXX';
    const maskedAccount = `••${last4}`;
    const approvedNet = Number(sal.netSalary || 0);

    // Look for matching transfer in extracted bank data
    const matchedTransfer = extractedTransfers.find((tx) => {
      const txAcc = String(tx.accountNo || '').trim();
      const accMatch = txAcc.endsWith(last4) || rawAcc.includes(txAcc);
      return accMatch;
    });

    if (!matchedTransfer) {
      pendingCount++;
      return {
        salaryId: sal.id,
        staffName: sal.employeeName || `Staff ${sal.employeeId}`,
        employeeId: sal.employeeId,
        maskedAccount,
        approvedNetSalary: approvedNet,
        actualTransferredAmount: 0,
        status: 'Pending',
        remarks: 'No bank transfer record found in uploaded statement',
      };
    }

    const transferredAmt = Number(matchedTransfer.amount || 0);
    const isExactAmountMatch = Math.abs(approvedNet - transferredAmt) < 0.01;

    if (isExactAmountMatch) {
      verifiedAmount += transferredAmt;
      matchedCount++;
      return {
        salaryId: sal.id,
        staffName: sal.employeeName || matchedTransfer.beneficiaryName || `Staff ${sal.employeeId}`,
        employeeId: sal.employeeId,
        maskedAccount,
        approvedNetSalary: approvedNet,
        actualTransferredAmount: transferredAmt,
        utrOrReference: matchedTransfer.utr,
        status: 'Matched',
        remarks: 'Exact account and net salary match confirmed',
      };
    }

    mismatchCount++;
    return {
      salaryId: sal.id,
      staffName: sal.employeeName || matchedTransfer.beneficiaryName || `Staff ${sal.employeeId}`,
      employeeId: sal.employeeId,
      maskedAccount,
      approvedNetSalary: approvedNet,
      actualTransferredAmount: transferredAmt,
      utrOrReference: matchedTransfer.utr,
      status: 'Mismatch',
      remarks: `Amount mismatch: Approved ₹${approvedNet} vs Transferred ₹${transferredAmt}`,
    };
  });

  const totalApprovedAmount = approvedSalaries.reduce((sum, s) => sum + Number(s.netSalary || 0), 0);
  const pendingAmount = Math.max(0, totalApprovedAmount - verifiedAmount);

  return {
    results,
    summary: {
      totalApprovedAmount,
      totalVerifiedAmount: verifiedAmount,
      pendingAmount,
      matchedCount,
      mismatchCount,
      pendingCount,
    },
  };
}
