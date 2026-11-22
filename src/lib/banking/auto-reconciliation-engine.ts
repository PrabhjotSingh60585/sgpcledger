/**
 * SGPC Ledger — Enterprise Automated Bank Reconciliation Engine
 *
 * Grounded in SGPC Institutional Operations:
 * 1. Multi-source ERP candidate extraction (Fees, Salaries, Bills, Advances, Cheques, Cashbook)
 * 2. Institutional pattern recognition (CMS fees, Punjab State Power Corp, staff payroll NEFT, Bank charges, Interest)
 * 3. Multi-factor confidence scoring (0 - 100%)
 * 4. High-confidence (>=90%) 1-click batch reconciliation
 */

import { BankStatementTransaction, CashBookEntry, StudentReceipt, Salary, Bill, Advance, Cheque } from '@/lib/types';

export type ErpModuleType =
  | 'fee_receipt'
  | 'salary_disbursement'
  | 'vendor_bill'
  | 'staff_advance'
  | 'cheque_entry'
  | 'cashbook_entry'
  | 'bank_charge'
  | 'bank_interest';

export interface ErpReconciliationCandidate {
  id: string;
  module: ErpModuleType;
  recordId: string;
  referenceNo: string;
  date: string;
  amount: number;
  direction: 'Deposit' | 'Withdrawal';
  partyOrStudentOrEmployee: string;
  description: string;
  accountHeadCode?: string;
  accountHeadName?: string;
  branchId?: string;
  isAlreadyReconciled?: boolean;
}

export interface BankReconciliationMatch {
  bankTransaction: BankStatementTransaction;
  matchedCandidate?: ErpReconciliationCandidate;
  confidenceScore: number; // 0 to 100
  matchStatus: 'EXACT_MATCH' | 'HIGH_CONFIDENCE' | 'PROBABLE_MATCH' | 'PARTIAL_MISMATCH' | 'UNMATCHED_BANK';
  matchedRuleName?: string;
  reasons: string[];
  discrepancies?: {
    amountDifference?: number;
    daysDifference?: number;
    referenceDifference?: string;
  };
  suggestedAction: 'AUTO_RECONCILE' | 'CONFIRM_MANUALLY' | 'CREATE_EXPENSE' | 'CREATE_INCOME' | 'INVESTIGATE';
}

export interface ReconciliationRuleConfig {
  id: string;
  name: string;
  description: string;
  module: ErpModuleType;
  direction: 'Deposit' | 'Withdrawal';
  keywordPatterns: string[];
  dateToleranceDays: number;
  amountTolerance: number;
  defaultAccountHeadCode?: string;
  isEnabled: boolean;
}

export const DEFAULT_SGPC_RECONCILIATION_RULES: ReconciliationRuleConfig[] = [
  {
    id: 'rule_student_fees',
    name: 'Student Fee Collections & Online Gateways',
    description: 'Matches student fees via CMS, UPI, PG gateways, tuition fee transfers, and student roll/admission tokens.',
    module: 'fee_receipt',
    direction: 'Deposit',
    keywordPatterns: ['fee', 'student', 'adm', 'tuition', 'cms', 'pos', 'pg', 'razorpay', 'phonepe', 'billdesk', 'qr', 'upi'],
    dateToleranceDays: 5,
    amountTolerance: 0.01,
    defaultAccountHeadCode: '3010',
    isEnabled: true,
  },
  {
    id: 'rule_staff_salary',
    name: 'Staff Payroll Disbursals & NEFT Batches',
    description: 'Matches monthly approved staff salary NEFT batches and individual employee direct salary deposits.',
    module: 'salary_disbursement',
    direction: 'Withdrawal',
    keywordPatterns: ['salary', 'payroll', 'neft.*sal', 'staff', 'wages', 'manpower', 'remuneration', 'honorarium'],
    dateToleranceDays: 4,
    amountTolerance: 0.01,
    defaultAccountHeadCode: '4010',
    isEnabled: true,
  },
  {
    id: 'rule_vendor_utility',
    name: 'Vendor Invoices & Utility Bills',
    description: 'Matches approved vendor bills, contractor payments, PSPCL electricity bills, telecom and store supplies.',
    module: 'vendor_bill',
    direction: 'Withdrawal',
    keywordPatterns: ['pspcl', 'power', 'electric', 'bijli', 'water', 'airtel', 'bsnl', 'vendor', 'stationery', 'cement', 'hardware', 'transport', 'supplier'],
    dateToleranceDays: 7,
    amountTolerance: 0.01,
    defaultAccountHeadCode: '4030',
    isEnabled: true,
  },
  {
    id: 'rule_staff_advances',
    name: 'Staff & Institutional Advances',
    description: 'Matches temporary official advances, festival advances, and petty cash imprest issued to staff.',
    module: 'staff_advance',
    direction: 'Withdrawal',
    keywordPatterns: ['advance', 'imprest', 'petty'],
    dateToleranceDays: 5,
    amountTolerance: 0.01,
    defaultAccountHeadCode: '1050',
    isEnabled: true,
  },
  {
    id: 'rule_bank_charges',
    name: 'Bank Service Charges, SMS Alerts & Folio Fees',
    description: 'Recognizes statutory bank charges, GST on banking services, and folio maintenance debited by the bank.',
    module: 'bank_charge',
    direction: 'Withdrawal',
    keywordPatterns: ['chg', 'charge', 'sms.*alert', 'folio', 'gst.*bank', 'maintenance.*chg', 'annual.*card', 'min.*bal', 'consolidated.*charges'],
    dateToleranceDays: 31,
    amountTolerance: 0.01,
    defaultAccountHeadCode: '4060',
    isEnabled: true,
  },
  {
    id: 'rule_bank_interest',
    name: 'Savings & Term Deposit Bank Interest',
    description: 'Recognizes quarterly or half-yearly bank interest credits.',
    module: 'bank_interest',
    direction: 'Deposit',
    keywordPatterns: ['int.*pd', 'interest.*cr', 'sb.*int', 'int.*coll', 'interest.*earned'],
    dateToleranceDays: 31,
    amountTolerance: 0.01,
    defaultAccountHeadCode: '3030',
    isEnabled: true,
  },
  {
    id: 'rule_cheque_clearance',
    name: 'Institutional Cheque Clearance',
    description: 'Extracts 6-digit cheque numbers from narration and matches against uncleared cheque books.',
    module: 'cheque_entry',
    direction: 'Withdrawal',
    keywordPatterns: ['chq', 'cheque', 'clg', 'clearing'],
    dateToleranceDays: 14,
    amountTolerance: 0.01,
    defaultAccountHeadCode: '1020',
    isEnabled: true,
  },
];

function normalizeToken(val?: string): string {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function parseDateMs(dateStr?: string): number {
  if (!dateStr) return 0;
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

/**
 * Extracts candidate ERP transactions from all canonical collections
 */
export function extractErpCandidates(contextData: {
  studentReceipts?: StudentReceipt[];
  salaries?: Salary[];
  bills?: Bill[];
  advances?: Advance[];
  cheques?: Cheque[];
  cashBookEntries?: CashBookEntry[];
  branchId?: string | null;
}): ErpReconciliationCandidate[] {
  const candidates: ErpReconciliationCandidate[] = [];
  const targetBranch = contextData.branchId;

  // 1. Fee Receipts
  (contextData.studentReceipts || []).forEach((r) => {
    if (targetBranch && r.branchId && r.branchId !== targetBranch) return;
    const amt = Math.abs(Number(r.amount || r.amountPaid) || 0);
    if (amt <= 0) return;

    const receiptAny = r as any;
    candidates.push({
      id: `cand_fee_${r.id}`,
      module: 'fee_receipt',
      recordId: r.id,
      referenceNo: r.receiptNo || r.receiptNumber || r.referenceNo || receiptAny.utrNo || r.transactionId || r.chequeNo || '',
      date: r.transactionDate || r.receiptDate || r.receivedOn || receiptAny.createdAt || '',
      amount: amt,
      direction: 'Deposit',
      partyOrStudentOrEmployee: receiptAny.studentName || 'Student Fee',
      description: `Student Fee: ${receiptAny.studentName || 'Student'} (${receiptAny.className || 'General'}) - Rec: ${r.receiptNo || r.receiptNumber || 'N/A'}`,
      accountHeadCode: '3010',
      accountHeadName: 'Fee Collection',
      branchId: r.branchId,
      isAlreadyReconciled: Boolean(receiptAny.isBankReconciled),
    });
  });

  // 2. Salaries
  (contextData.salaries || []).forEach((s) => {
    if (targetBranch && s.branchId && s.branchId !== targetBranch) return;
    const salaryAny = s as any;
    const totalEarn = s.totalEarnings ?? (Number(s.basicSalary || 0) + Number(s.hra || 0) + Number(s.da || 0) + Number(s.medicalAllowance || 0) + Number(s.otherAllowances || 0));
    const totalDed = s.totalDeductions ?? (Number(s.advance || 0) + Number(s.advanceDeduction || 0));
    const computedNet = totalEarn - totalDed > 0 ? (totalEarn - totalDed) : (s.baseAmount || s.basicSalary || 0);
    const amt = Math.abs(Number(salaryAny.netAmount || computedNet) || 0);
    if (amt <= 0) return;

    candidates.push({
      id: `cand_sal_${s.id}`,
      module: 'salary_disbursement',
      recordId: s.id,
      referenceNo: salaryAny.transactionRef || salaryAny.chequeNo || `SAL-${s.month}-${s.year}`,
      date: salaryAny.paymentDate || salaryAny.disbursementDate || s.attendanceSavedAt || salaryAny.createdAt || '',
      amount: amt,
      direction: 'Withdrawal',
      partyOrStudentOrEmployee: salaryAny.employeeName || s.employeeId || 'Staff Member',
      description: `Salary: ${salaryAny.employeeName || 'Staff'} for ${s.month}/${s.year} - Ref: ${s.employeeId || 'EMP'}`,
      accountHeadCode: '4010',
      accountHeadName: 'Staff Salaries & Allowances',
      branchId: s.branchId,
      isAlreadyReconciled: Boolean(salaryAny.isPaid && salaryAny.isBankReconciled),
    });
  });

  // 3. Vendor Bills
  (contextData.bills || []).forEach((b) => {
    if (targetBranch && b.branchId && b.branchId !== targetBranch) return;
    const billAny = b as any;
    const amt = Math.abs(Number(b.amount || b.totalAmount) || 0);
    if (amt <= 0) return;

    candidates.push({
      id: `cand_bill_${b.id}`,
      module: 'vendor_bill',
      recordId: b.id,
      referenceNo: b.billNumber || billAny.invoiceNo || billAny.chequeNo || billAny.paymentReference || billAny.poNumber || '',
      date: b.billDate || b.uploadDate || billAny.paymentDate || billAny.createdAt || '',
      amount: amt,
      direction: 'Withdrawal',
      partyOrStudentOrEmployee: b.vendorName || billAny.partyName || 'Vendor',
      description: `Vendor Bill: ${b.vendorName || 'Vendor'} - Ref: ${b.billNumber || billAny.invoiceNo || 'N/A'}`,
      accountHeadCode: '4030',
      accountHeadName: 'Institutional Purchases & Utilities',
      branchId: b.branchId,
      isAlreadyReconciled: Boolean((b.status === 'Paid' || b.status === 'Passed') && billAny.isBankReconciled),
    });
  });

  // 4. Advances
  (contextData.advances || []).forEach((a) => {
    if (targetBranch && a.branchId && a.branchId !== targetBranch) return;
    const advAny = a as any;
    const amt = Math.abs(Number(a.approvedAmount || a.amount) || 0);
    if (amt <= 0) return;

    candidates.push({
      id: `cand_adv_${a.id}`,
      module: 'staff_advance',
      recordId: a.id,
      referenceNo: a.requestId || a.id?.slice(0, 8) || '',
      date: a.date || advAny.createdAt || '',
      amount: amt,
      direction: 'Withdrawal',
      partyOrStudentOrEmployee: advAny.partyName || advAny.beneficiaryName || a.partyId || 'Staff/Party',
      description: `Advance Issued: ${advAny.partyName || a.partyId || 'Staff'} - Purpose: ${a.description || 'Institutional'}`,
      accountHeadCode: '1050',
      accountHeadName: 'Staff & Party Advances',
      branchId: a.branchId,
      isAlreadyReconciled: Boolean((a.status === 'Approved' || (a.status as string) === 'Disbursed') && advAny.isBankReconciled),
    });
  });

  // 5. Cheques
  (contextData.cheques || []).forEach((c) => {
    if (targetBranch && c.branchId && c.branchId !== targetBranch) return;
    const chqAny = c as any;
    const amt = Math.abs(Number(c.amount) || 0);
    if (amt <= 0) return;

    candidates.push({
      id: `cand_chq_${c.id}`,
      module: 'cheque_entry',
      recordId: c.id,
      referenceNo: c.chequeNo || chqAny.chequeNumber || '',
      date: c.date || c.createdAt || chqAny.issueDate || '',
      amount: amt,
      direction: c.type === 'Inbound' ? 'Deposit' : 'Withdrawal',
      partyOrStudentOrEmployee: c.payeeOrPayerName || chqAny.payeeName || chqAny.partyName || 'Cheque Party',
      description: `Cheque #${c.chequeNo || chqAny.chequeNumber}: ${c.payeeOrPayerName || chqAny.payeeName || 'Party'}`,
      accountHeadCode: '1020',
      accountHeadName: 'Bank Cheques in Transit',
      branchId: c.branchId,
      isAlreadyReconciled: Boolean(c.status === 'Cleared'),
    });
  });

  // 6. Cash Book Entries
  (contextData.cashBookEntries || []).forEach((cb) => {
    if (targetBranch && cb.branchId && cb.branchId !== targetBranch) return;
    const amt = Math.abs(Number(cb.amount) || 0);
    if (amt <= 0) return;

    candidates.push({
      id: `cand_cb_${cb.id}`,
      module: 'cashbook_entry',
      recordId: cb.id,
      referenceNo: cb.internalReference || '',
      date: cb.entryDate || '',
      amount: amt,
      direction: cb.entryType === 'Receipt' ? 'Deposit' : 'Withdrawal',
      partyOrStudentOrEmployee: cb.description || 'Internal Entry',
      description: cb.description,
      accountHeadCode: '1010',
      accountHeadName: 'Cash Book Entry',
      branchId: cb.branchId,
      isAlreadyReconciled: Boolean(cb.isMatched),
    });
  });

  return candidates;
}

/**
 * Evaluates a single BankStatementTransaction against ERP candidates and rules
 */
export function matchBankTransaction(
  bankTx: BankStatementTransaction,
  candidates: ErpReconciliationCandidate[],
  rules: ReconciliationRuleConfig[] = DEFAULT_SGPC_RECONCILIATION_RULES,
  alreadyMatchedCandidateIds: Set<string> = new Set()
): BankReconciliationMatch {
  const bankAmount = Math.abs(Number(bankTx.amount) || 0);
  const bankDirection: 'Deposit' | 'Withdrawal' =
    bankTx.type === 'Withdrawal' || Number(bankTx.amount) < 0 ? 'Withdrawal' : 'Deposit';
  const narrative = (bankTx.description || '').toLowerCase();
  const bankRef = normalizeToken(bankTx.bankReferenceNumber || bankTx.description);
  const bankDateMs = parseDateMs(bankTx.transactionDate);

  // Check built-in standalone rules: Bank Charges or Bank Interest
  const isBankCharge =
    bankDirection === 'Withdrawal' &&
    /chg|charge|sms.*alert|folio|gst.*bank|maintenance.*chg|min.*bal/.test(narrative);
  if (isBankCharge && bankAmount < 2500) {
    return {
      bankTransaction: bankTx,
      confidenceScore: 98,
      matchStatus: 'HIGH_CONFIDENCE',
      matchedRuleName: 'Statutory Bank Charges & Fees',
      reasons: ['Statutory bank charge recognized from statement narrative.'],
      suggestedAction: 'AUTO_RECONCILE',
    };
  }

  const isBankInterest =
    bankDirection === 'Deposit' &&
    /int.*pd|interest.*cr|sb.*int|int.*coll|interest.*earned/.test(narrative);
  if (isBankInterest) {
    return {
      bankTransaction: bankTx,
      confidenceScore: 98,
      matchStatus: 'HIGH_CONFIDENCE',
      matchedRuleName: 'Bank Interest Credit',
      reasons: ['Savings/Term Deposit interest credit detected from bank statement narrative.'],
      suggestedAction: 'AUTO_RECONCILE',
    };
  }

  // Filter candidates matching direction
  const directionCandidates = candidates.filter(
    (c) => c.direction === bankDirection && !alreadyMatchedCandidateIds.has(c.id)
  );

  // Score each candidate
  const scored = directionCandidates.map((cand) => {
    let score = 0;
    const reasons: string[] = [];
    const candRef = normalizeToken(cand.referenceNo);
    const candAmount = Math.abs(cand.amount);
    const candDateMs = parseDateMs(cand.date);

    // 1. Exact or Substring Reference Match (UTR, Cheque No, Invoice No)
    let refMatched = false;
    if (candRef && candRef.length >= 4) {
      if (bankRef.includes(candRef) || candRef.includes(bankRef) || narrative.includes(candRef)) {
        score += 45;
        refMatched = true;
        reasons.push(`Reference token '${cand.referenceNo}' matched in statement narrative.`);
      }
    }

    // 2. Amount Proximity
    const amountDiff = Math.abs(bankAmount - candAmount);
    if (amountDiff < 0.01) {
      score += 35;
      reasons.push(`Exact amount match (₹${candAmount.toLocaleString('en-IN')}).`);
    } else if (amountDiff <= 1.0) {
      score += 15;
      reasons.push(`Minor rounding difference of ₹${amountDiff.toFixed(2)}.`);
    }

    // 3. Date Proximity
    const daysDiff = bankDateMs && candDateMs ? Math.abs(bankDateMs - candDateMs) / (1000 * 60 * 60 * 24) : 999;
    if (daysDiff <= 1) {
      score += 15;
      reasons.push('Transaction date matched within 24 hours.');
    } else if (daysDiff <= 3) {
      score += 10;
      reasons.push(`Transaction date within ${Math.round(daysDiff)} days.`);
    } else if (daysDiff <= 7) {
      score += 5;
      reasons.push(`Transaction date within 1 week (${Math.round(daysDiff)} days).`);
    }

    // 4. Party / Student / Vendor Name Token in Narration
    const partyTokens = (cand.partyOrStudentOrEmployee || '')
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 3);
    const nameMatch = partyTokens.some((token) => narrative.includes(token));
    if (nameMatch) {
      score += 10;
      reasons.push(`Party name token found in narrative.`);
    }

    return {
      candidate: cand,
      score: Math.min(100, score),
      reasons,
      amountDiff,
      daysDiff,
      refMatched,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];

  // Case 1: High Match (>= 90%)
  if (best && best.score >= 90 && best.amountDiff < 0.01) {
    return {
      bankTransaction: bankTx,
      matchedCandidate: best.candidate,
      confidenceScore: best.score,
      matchStatus: 'EXACT_MATCH',
      matchedRuleName: `Auto-Matched to ${best.candidate.module.replace('_', ' ').toUpperCase()}`,
      reasons: best.reasons,
      discrepancies: {
        amountDifference: best.amountDiff,
        daysDifference: best.daysDiff,
      },
      suggestedAction: 'AUTO_RECONCILE',
    };
  }

  // Case 2: High Confidence (80 - 89%)
  if (best && best.score >= 80 && best.amountDiff < 0.01) {
    return {
      bankTransaction: bankTx,
      matchedCandidate: best.candidate,
      confidenceScore: best.score,
      matchStatus: 'HIGH_CONFIDENCE',
      matchedRuleName: `Matched ${best.candidate.module}`,
      reasons: best.reasons,
      discrepancies: {
        amountDifference: best.amountDiff,
        daysDifference: best.daysDiff,
      },
      suggestedAction: 'AUTO_RECONCILE',
    };
  }

  // Case 3: Probable Match (50 - 79%)
  if (best && best.score >= 50) {
    return {
      bankTransaction: bankTx,
      matchedCandidate: best.candidate,
      confidenceScore: best.score,
      matchStatus: 'PROBABLE_MATCH',
      matchedRuleName: `Probable ${best.candidate.module}`,
      reasons: best.reasons,
      discrepancies: {
        amountDifference: best.amountDiff,
        daysDifference: best.daysDiff,
      },
      suggestedAction: 'CONFIRM_MANUALLY',
    };
  }

  // Case 4: Reference matches but amount differs
  if (best && best.refMatched && best.amountDiff >= 0.01) {
    return {
      bankTransaction: bankTx,
      matchedCandidate: best.candidate,
      confidenceScore: 40,
      matchStatus: 'PARTIAL_MISMATCH',
      matchedRuleName: 'Amount Discrepancy',
      reasons: [`Reference matched (${best.candidate.referenceNo}) but amount differs by ₹${best.amountDiff.toFixed(2)}.`],
      discrepancies: {
        amountDifference: best.amountDiff,
        daysDifference: best.daysDiff,
      },
      suggestedAction: 'INVESTIGATE',
    };
  }

  // Case 5: Unmatched in Bank Statement
  return {
    bankTransaction: bankTx,
    confidenceScore: 0,
    matchStatus: 'UNMATCHED_BANK',
    reasons: ['No matching ERP transaction or reference token identified in the ledger.'],
    suggestedAction: bankDirection === 'Deposit' ? 'CREATE_INCOME' : 'CREATE_EXPENSE',
  };
}

/**
 * Batch auto-reconciles all bank transactions against candidate ERP records
 */
export function runBatchAutoReconciliation(
  bankTransactions: BankStatementTransaction[],
  candidates: ErpReconciliationCandidate[],
  rules: ReconciliationRuleConfig[] = DEFAULT_SGPC_RECONCILIATION_RULES
): {
  matches: BankReconciliationMatch[];
  exactMatchesCount: number;
  highConfidenceCount: number;
  probableMatchesCount: number;
  unmatchedCount: number;
  autoReconcilablePairs: { bankTxId: string; candidateId?: string; module?: string; recordId?: string }[];
} {
  const matches: BankReconciliationMatch[] = [];
  const matchedCandidateIds = new Set<string>();
  const autoReconcilablePairs: { bankTxId: string; candidateId?: string; module?: string; recordId?: string }[] = [];

  let exactMatchesCount = 0;
  let highConfidenceCount = 0;
  let probableMatchesCount = 0;
  let unmatchedCount = 0;

  for (const bTx of bankTransactions) {
    if (bTx.isReconciled) continue; // Skip already closed records

    const match = matchBankTransaction(bTx, candidates, rules, matchedCandidateIds);
    matches.push(match);

    if (match.matchedCandidate) {
      matchedCandidateIds.add(match.matchedCandidate.id);
    }

    if (match.matchStatus === 'EXACT_MATCH') {
      exactMatchesCount++;
      autoReconcilablePairs.push({
        bankTxId: bTx.id,
        candidateId: match.matchedCandidate?.id,
        module: match.matchedCandidate?.module,
        recordId: match.matchedCandidate?.recordId,
      });
    } else if (match.matchStatus === 'HIGH_CONFIDENCE') {
      highConfidenceCount++;
      autoReconcilablePairs.push({
        bankTxId: bTx.id,
        candidateId: match.matchedCandidate?.id,
        module: match.matchedCandidate?.module,
        recordId: match.matchedCandidate?.recordId,
      });
    } else if (match.matchStatus === 'PROBABLE_MATCH') {
      probableMatchesCount++;
    } else {
      unmatchedCount++;
    }
  }

  return {
    matches,
    exactMatchesCount,
    highConfidenceCount,
    probableMatchesCount,
    unmatchedCount,
    autoReconcilablePairs,
  };
}
