/**
 * SGPC Ledger — Shared Read-Only Fee Receipt, Deposit & Reconciliation Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure, branch-scoped aggregation engine connecting Fee Hub receipts,
 * Fee Counter / Cash in Hand custody, Bank Deposits, Online Payments, and
 * Accounting Journals without mutating any ledger or financial balance.
 */

import * as XLSX from 'xlsx';
import type {
  Student,
  StudentReceipt,
  ClassFee,
  FeeStructure,
  OnlineFeePayment,
  BankDetail,
  Branch,
} from '@/lib/types';
import { isCountableReceipt, isRealizedFeeReceipt, getFeeReceiptAmount } from '@/lib/fee-calculation';
import { normalizeReceiptDateKey } from '@/lib/fee-counter-receipt-summary';
import { downloadPdfReport, downloadExcelReport } from '@/lib/reporting';
import type { ReportColumn, ReportKpi, UniversalReportPayload } from '@/lib/reporting';
import { findReportDefinitionByTitle } from '@/lib/report-designer/report-registry';
import { getReportTemplate } from '@/lib/report-designer/template-store';
import { isFeeCountColumn, isFeeMoneyColumn, toFeeNumber, buildFeeTotalsById, computeFeeColumnTotals } from '@/lib/fee-report-totals';

export type EnhancedFeeReportId =
  | 'monthly-fee-receipt-register'
  | 'daily-fee-collection-register'
  | 'fee-headwise-collection-report'
  | 'cash-deposit-register'
  | 'receipt-sequence-audit'
  | 'cash-online-reconciliation'
  | 'cash-custody-report'
  | 'monthly-fee-collection-abstract'
  | 'fee-collection-reconciliation-exceptions';

export interface EnhancedFeeReportMeta {
  id: EnhancedFeeReportId;
  title: string;
  shortTitle: string;
  description: string;
  badge: string;
  punjabiTitle: string;
}

export const ENHANCED_FEE_REPORT_DEFINITIONS: EnhancedFeeReportMeta[] = [
  {
    id: 'monthly-fee-receipt-register',
    title: 'Monthly Fee Receipt Register',
    shortTitle: 'Monthly Receipt Register',
    punjabiTitle: 'ਮਾਸਿਕ ਫੀਸ ਰਸੀਦ ਰਜਿਸਟਰ',
    description:
      'Automated replacement of the manual monthly receipt Excel sheet with dynamic fee heads, Combined/Cash/Online view, daily totals, and cancellation audit.',
    badge: 'Excel Format Match',
  },
  {
    id: 'daily-fee-collection-register',
    title: 'Daily Fee Collection Register',
    shortTitle: 'Daily Collection Register',
    punjabiTitle: 'ਰੋਜ਼ਾਨਾ ਫੀਸ ਕੁਲੈਕਸ਼ਨ ਰਜਿਸਟਰ',
    description:
      'Date-wise Cash and Online collections across unique receipts, cancelled counts, split payments, and running monthly totals.',
    badge: 'Daily Audit',
  },
  {
    id: 'fee-headwise-collection-report',
    title: 'Fee Head-Wise Collection Report',
    shortTitle: 'Fee Head-Wise Register',
    punjabiTitle: 'ਫੀਸ ਮੱਦ-ਵਾਰ ਕੁਲੈਕਸ਼ਨ ਰਿਪੋਰਟ',
    description:
      'Dynamic fee head income breakdown separated by Cash vs Online modes derived directly from institutional Fee Structures and receipt items.',
    badge: 'Dynamic Heads',
  },
  {
    id: 'cash-deposit-register',
    title: 'Cash Deposit Register',
    shortTitle: 'Cash Deposit Register',
    punjabiTitle: 'ਨਕਦ ਜਮ੍ਹਾਂ ਰਜਿਸਟਰ',
    description:
      'Daily opening cash, cash received from fee counter, authorized refunds, total available cash, bank deposits, closing carried-forward balance, and reference evidence.',
    badge: 'Cash Carried Forward',
  },
  {
    id: 'receipt-sequence-audit',
    title: 'Receipt Sequence Audit',
    shortTitle: 'Receipt Sequence Audit',
    punjabiTitle: 'ਰਸੀਦ ਕ੍ਰਮ ਆਡਿਟ',
    description:
      'Scans each receipt number series for missing gaps, duplicate numbers, cancelled receipts, and unused/zero-amount entries with clickable transaction inspection.',
    badge: 'Sequence Integrity',
  },
  {
    id: 'cash-online-reconciliation',
    title: 'Cash & Online Reconciliation',
    shortTitle: 'Cash & Online Match',
    punjabiTitle: 'ਨਕਦ ਅਤੇ ਆਨਲਾਈਨ ਮਿਲਾਨ',
    description:
      'Date-wise comparison of Receipt Register Cash & Online figures against Cash Custody handovers, Bank Deposits, and Online Payment records.',
    badge: 'Cross-Module Match',
  },
  {
    id: 'cash-custody-report',
    title: 'Cash Custody Report',
    shortTitle: 'Cash Custody',
    punjabiTitle: 'ਨਕਦ ਹਿਰਾਸਤ ਅਤੇ ਸਪੁਰਦਗੀ',
    description:
      'Staff-wise cash handovers, custody transfers, deposited vs pending amounts, pending days, and deposit verification status without inflating institution cash totals.',
    badge: 'Staff Custody',
  },
  {
    id: 'monthly-fee-collection-abstract',
    title: 'Monthly Fee Collection Abstract',
    shortTitle: 'Monthly Abstract',
    punjabiTitle: 'ਮਾਸਿਕ ਫੀਸ ਕੁਲੈਕਸ਼ਨ ਸਾਰਾਂਸ਼',
    description:
      'Consolidated April–March fiscal abstract of valid receipts, cancelled count, Cash vs Online totals, bank deposits, and un-deposited differences.',
    badge: 'FY Abstract',
  },
  {
    id: 'fee-collection-reconciliation-exceptions',
    title: 'Fee Collection Reconciliation Exceptions',
    shortTitle: 'Reconciliation Exceptions',
    punjabiTitle: 'ਫੀਸ ਮਿਲਾਨ ਅਪਵਾਦ',
    description:
      'Highlights duplicate receipt numbers, cash/deposit register variances, unverified online credits, unposted deposits, and missing receipt dates for review.',
    badge: 'Exception Radar',
  },
];

export type FeeHandoverInput = {
  id: string;
  branchId?: string;
  cashDate?: string;
  handoverDate?: string;
  employeeId?: string;
  employeeName?: string;
  cashierEmployeeId?: string;
  cashierName?: string;
  amount?: number;
  deposited?: number;
  pending?: number;
  dueDate?: string;
  state?: string;
  status?: string;
  custodyStages?: Array<{
    round?: number;
    cashierEmployeeId?: string;
    cashierName?: string;
    receivingEmployeeId?: string;
    receivingName?: string;
    occurredAt?: string;
    remarks?: string;
  }>;
  allocations?: Array<{
    depositId?: string;
    amount?: number;
    verifiedDate?: string;
    bankRefNo?: string;
  }>;
};

export type FeeBankDepositInput = {
  id: string;
  branchId?: string;
  amount?: number;
  accountingDate?: string;
  bankAccountId?: string;
  bankAccountName?: string;
  bankRefNo?: string;
  bankStatementTxId?: string;
  slipUrl?: string;
  status?: string;
  createdBy?: string;
  createdByName?: string;
  remarks?: string;
  closingId?: string;
};

export type ReconciliationJournalInput = {
  id?: string;
  journalEntryId?: string;
  branchId?: string;
  sourceModule?: string;
  sourceRecordId?: string;
  accountingDate?: string;
  status?: string;
  amount?: number;
  lines?: Array<{ accountId?: string; debit?: number; credit?: number; narration?: string }>;
};

export type ReconciliationBankTxInput = {
  id: string;
  branchId?: string;
  date?: string;
  amount?: number;
  type?: string;
  referenceNo?: string;
  utrNumber?: string;
  description?: string;
  bankAccountId?: string;
  bankAccountName?: string;
  matchedRecordId?: string;
};

export type NormalizedReceiptRecord = {
  id: string;
  branchId: string;
  receiptNo: string;
  numericReceiptNo: number | null;
  receiptSeries: string;
  dateKey: string;
  dateSourceMissing: boolean;
  feeMonthLabel: string;
  periodText: string;
  studentId: string;
  admissionNo: string;
  studentName: string;
  className: string;
  section: string;
  classLabel: string;
  modeLabel: string;
  isCash: boolean;
  isOnline: boolean;
  isSplit: boolean;
  cashAmount: number;
  onlineAmount: number;
  totalAmount: number;
  refundAmount: number;
  statusLabel: 'Paid' | 'Cancelled' | 'Reversed' | 'Pending Verification' | 'Unused';
  isCancelledOrReversed: boolean;
  isPendingVerification: boolean;
  isUnusedZero: boolean;
  headSplits: Record<string, { cash: number; online: number; total: number }>;
  cashierName: string;
  bankAccountName: string;
  referenceNo: string;
  cancellationReason: string;
  journalEntryId: string;
  raw: StudentReceipt;
};

export type ReconciliationFilters = {
  branchId?: string;
  session?: string;
  periodMode?: 'monthly' | 'quarterly' | 'yearly' | 'custom';
  month?: string; // e.g. 'April' or 'ALL'
  quarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'ALL';
  startDate?: string;
  endDate?: string;
  dateBasis?: 'collection' | 'fee_month';
  viewMode?: 'combined' | 'cash' | 'online';
  classFilter?: string;
  sectionFilter?: string;
  studentSearch?: string;
  feeHeadFilter?: string;
  paymentModeFilter?: string;
  receiptNoStart?: string;
  receiptNoEnd?: string;
  cashierFilter?: string;
  custodianFilter?: string;
  bankAccountFilter?: string;
  depositStatusFilter?: string;
  receiptStatusFilter?: 'all' | 'valid' | 'cancelled' | 'pending';
  hideZeroColumns?: boolean;
  includeStudentName?: boolean;
  includeClassSection?: boolean;
};

export interface ReconciliationDatasetInput {
  students: Student[];
  studentReceipts: StudentReceipt[];
  classFees: ClassFee[];
  feeStructures: FeeStructure[];
  onlinePayments?: OnlineFeePayment[];
  handovers?: FeeHandoverInput[];
  deposits?: FeeBankDepositInput[];
  bankDetails?: BankDetail[];
  bankTransactions?: ReconciliationBankTxInput[];
  journals?: ReconciliationJournalInput[];
  branches?: Branch[];
  branchName?: string;
  branchId?: string;
  filters?: ReconciliationFilters;
}

export interface ReceiptDrilldownDetail {
  receipt: NormalizedReceiptRecord;
  student?: Student;
  linkedHandovers: FeeHandoverInput[];
  linkedDeposits: FeeBankDepositInput[];
  linkedJournal?: ReconciliationJournalInput;
}

export interface BuiltReconciliationReport {
  reportId: EnhancedFeeReportId;
  title: string;
  subtitle: string;
  branchName: string;
  session: string;
  generatedDate: string;
  feeHeads: string[];
  headers: string[];
  rows: (string | number)[][];
  rowReceiptIds?: Array<string | null>;
  kpis: Array<{ label: string; value: string | number; tone: 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo' }>;
  headSummary?: Array<{ head: string; cash: number; online: number; total: number }>;
  summaryBanner: {
    totalCollected: number;
    cashCollected: number;
    onlineCollected: number;
    cancelledCount: number;
    uniqueReceipts: number;
    cashInHandClosing: number;
    depositedTotal: number;
    reconciliationVariance: number;
    exceptionCount: number;
  };
  normalizedReceipts: NormalizedReceiptRecord[];
  drilldownMap: Record<string, ReceiptDrilldownDetail>;
}

const FISCAL_MONTH_NAMES = [
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
  'January',
  'February',
  'March',
] as const;

const FISCAL_MONTH_INDEX_BY_CALENDAR = [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8];

export function parseSessionBounds(session?: string): { start: string; end: string } | null {
  const raw = String(session || '').trim();
  if (!raw || raw.toUpperCase() === 'ALL') return null;
  const m = /^(\d{4})\s*-\s*(\d{2,4})$/.exec(raw);
  if (!m) return null;
  const startYear = Number(m[1]);
  const endYear = m[2].length === 2 ? Number(m[1].slice(0, 2) + m[2]) : Number(m[2]);
  if (!Number.isFinite(startYear) || !Number.isFinite(endYear)) return null;
  return {
    start: `${startYear}-04-01`,
    end: `${endYear}-03-31`,
  };
}

export function isOnlineLikeMode(modeValue?: unknown): boolean {
  const m = String(modeValue || '').trim().toLowerCase();
  return /online|upi|neft|rtgs|imps|bank|card|cheque|dd|draft|razorpay|phonepe|cashfree|gateway|transfer/.test(m);
}

export function isCashLikeMode(modeValue?: unknown): boolean {
  const m = String(modeValue || '').trim().toLowerCase();
  if (!m) return false;
  return m === 'cash' || m.includes('cash') || m.includes('counter');
}

function parseNumericReceiptInfo(rawNo?: unknown): { series: string; num: number | null; display: string } {
  const display = String(rawNo ?? '').trim();
  if (!display) return { series: 'DEFAULT', num: null, display: '—' };
  const pureDigits = /^\d+$/.exec(display);
  if (pureDigits) {
    return { series: 'NUMERIC', num: Number(display), display };
  }
  const trailing = /^(.*?)(\d+)$/.exec(display);
  if (trailing) {
    const prefix = trailing[1].replace(/[-_\s]+$/g, '') || 'SERIES';
    return { series: prefix.toUpperCase(), num: Number(trailing[2]), display };
  }
  return { series: display.toUpperCase(), num: null, display };
}

function monthNameFromDateKey(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return 'Unknown';
  const monthIdx = Number(dateKey.slice(5, 7)) - 1;
  if (monthIdx < 0 || monthIdx > 11) return 'Unknown';
  return FISCAL_MONTH_NAMES[FISCAL_MONTH_INDEX_BY_CALENDAR[monthIdx]] || 'Unknown';
}

function extractFeeMonthFromPeriod(periodText: string, fallbackDateKey: string): string {
  const p = String(periodText || '').toLowerCase();
  const matched = FISCAL_MONTH_NAMES.find((m) => p.includes(m.toLowerCase()));
  if (matched) return matched;
  return monthNameFromDateKey(fallbackDateKey);
}

function canonicalFeeHeadName(raw?: unknown): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return 'Tuition Fee';
  if (/^tution\s*fee$/i.test(trimmed)) return 'Tuition Fee';
  return trimmed;
}

/**
 * Dynamically collects fee head names from Fee Structures, Class Fees, and live receipt items
 * (and falls back cleanly only when actual receipts contain item names — never hardcodes heads).
 */
export function discoverDynamicFeeHeads(
  receipts: StudentReceipt[],
  feeStructures: FeeStructure[],
  classFees: ClassFee[],
  normalizedReceipts?: NormalizedReceiptRecord[]
): string[] {
  const seen = new Map<string, string>();
  const register = (name?: unknown) => {
    const label = canonicalFeeHeadName(name);
    if (!label) return;
    const key = label.toLowerCase();
    if (!seen.has(key)) seen.set(key, label);
  };

  (feeStructures || []).forEach((fs) => (fs.heads || []).forEach((h) => register(h.name)));
  (classFees || []).forEach((cf) => (cf.fees || []).forEach((f) => register(f.headName)));
  (receipts || []).forEach((r) => (r.items || []).forEach((it) => register(it.headName)));
  (normalizedReceipts || []).forEach((r) => Object.keys(r.headSplits).forEach((h) => register(h)));

  return Array.from(seen.values());
}

export function normalizeFeeReceipts(
  input: Pick<ReconciliationDatasetInput, 'students' | 'studentReceipts' | 'classFees' | 'journals' | 'filters'>
): NormalizedReceiptRecord[] {
  const { students = [], studentReceipts = [], classFees = [], journals = [], filters = {} } = input;
  const studentById = new Map<string, Student>();
  students.forEach((s) => studentById.set(s.id, s));

  const classById = new Map<string, ClassFee>();
  classFees.forEach((cf) => classById.set(cf.id, cf));

  const journalBySourceId = new Map<string, ReconciliationJournalInput>();
  journals.forEach((j) => {
    if (j.sourceRecordId) journalBySourceId.set(String(j.sourceRecordId), j);
  });

  const branchFilter = String(filters.branchId || '').trim();
  const useBranchFilter = Boolean(branchFilter && branchFilter.toUpperCase() !== 'ALL' && branchFilter !== 'central');

  const records: NormalizedReceiptRecord[] = [];
  for (const r of studentReceipts) {
    if (!r) continue;
    const recBranch = String(r.branchId || '').trim();
    if (useBranchFilter && recBranch && recBranch !== branchFilter) continue;

    const student = studentById.get(r.studentId);
    const cls = student ? classById.get(student.classId) : undefined;
    const className = cls?.name || student?.className || (student as any)?.class || r.className || 'N/A';
    const section = student?.section || cls?.section || r.section || '';
    const classLabel = `${className} ${section}`.trim() || '—';

    const rawDate = r.receiptDate || (r as any).date || r.transactionDate || r.receivedOn || r.createdAt;
    const dateKey = normalizeReceiptDateKey(rawDate);
    const dateSourceMissing = !dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey);

    const statusLower = String(r.status || 'Paid').trim().toLowerCase();
    const isCancelledOrReversed =
      !isCountableReceipt(r) ||
      statusLower.includes('cancel') ||
      statusLower.includes('reverse') ||
      statusLower.includes('refund');
    const isPendingVerification = !isCancelledOrReversed && !isRealizedFeeReceipt(r) && getFeeReceiptAmount(r) > 0;

    const modeRaw = String(r.mode || r.paymentMode || '').trim();
    const explicitCash = Number((r as any).cashAmount);
    const explicitOnline = Number((r as any).onlineAmount);
    const totalAmt = Math.max(0, getFeeReceiptAmount(r));
    const refundAmt = Math.max(0, Number((r as any).refundAmount || 0) || 0);

    let cashAmount = 0;
    let onlineAmount = 0;
    let isSplit = false;

    if (Number.isFinite(explicitCash) && explicitCash >= 0 && Number.isFinite(explicitOnline) && explicitOnline >= 0 && (explicitCash > 0 || explicitOnline > 0) && Math.abs(explicitCash + explicitOnline - totalAmt) < 0.01) {
      cashAmount = explicitCash;
      onlineAmount = explicitOnline;
      isSplit = cashAmount > 0 && onlineAmount > 0;
    } else if (/split/i.test(modeRaw)) {
      isSplit = true;
      const recordedCash = (r as any).splitCashAmount;
      if (typeof recordedCash === 'number' && Number.isFinite(recordedCash) && recordedCash >= 0 && recordedCash <= totalAmt) {
        cashAmount = recordedCash;
        onlineAmount = totalAmt - cashAmount;
      }
    } else if (isCashLikeMode(modeRaw) && !isOnlineLikeMode(modeRaw)) {
      cashAmount = totalAmt;
    } else if (isOnlineLikeMode(modeRaw)) {
      onlineAmount = totalAmt;
    }

    const headSplits: Record<string, { cash: number; online: number; total: number }> = {};
    const items = Array.isArray(r.items) ? r.items : [];
    const itemsSum = items.reduce((s, it) => s + Math.max(0, Number(it.paidAmount ?? (it as any).amount ?? 0) || 0), 0);
    const effectiveTotal = totalAmt;
    const cashRatio = effectiveTotal > 0 ? cashAmount / effectiveTotal : 0;

    if (items.length > 0 && itemsSum > 0) {
      items.forEach((it) => {
        const amt = Math.max(0, Number(it.paidAmount ?? (it as any).amount ?? 0) || 0);
        if (amt <= 0) return;
        const headName = canonicalFeeHeadName(it.headName);
        const existing = headSplits[headName] || { cash: 0, online: 0, total: 0 };
        const headCash = isSplit
          ? Math.round(amt * cashRatio * 100) / 100
          : cashAmount > 0 && onlineAmount === 0
            ? amt
            : 0;
        const headOnline = onlineAmount > 0 ? Math.round(amt * (onlineAmount / effectiveTotal) * 100) / 100 : 0;
        existing.cash += headCash;
        existing.online += headOnline;
        existing.total += amt;
        headSplits[headName] = existing;
      });
    } else if (effectiveTotal > 0) {
      const fallbackHead = canonicalFeeHeadName((r as any).feeType || 'Other / Unallocated Heads');
      headSplits[fallbackHead] = {
        cash: cashAmount,
        online: onlineAmount,
        total: effectiveTotal,
      };
    }

    const isUnusedZero = !isCancelledOrReversed && effectiveTotal === 0;
    const statusLabel: NormalizedReceiptRecord['statusLabel'] = isCancelledOrReversed
      ? statusLower.includes('reverse') || statusLower.includes('refund')
        ? 'Reversed'
        : 'Cancelled'
      : isPendingVerification
        ? 'Pending Verification'
        : isUnusedZero
          ? 'Unused'
          : 'Paid';

    const { series, num, display } = parseNumericReceiptInfo(r.receiptNo || r.receiptNumber || r.id);
    const feeMonthLabel = extractFeeMonthFromPeriod(r.period || '', dateKey);

    records.push({
      id: r.id,
      branchId: recBranch,
      receiptNo: display,
      numericReceiptNo: num,
      receiptSeries: series,
      dateKey: dateSourceMissing ? '' : dateKey,
      dateSourceMissing,
      feeMonthLabel,
      periodText: String(r.period || '—').trim() || '—',
      studentId: r.studentId || '',
      admissionNo: String(student?.admissionNo || (student as any)?.enrollmentNo || r.admissionNo || '—').trim() || '—',
      studentName: String(student?.name || r.studentName || '—').trim() || '—',
      className,
      section,
      classLabel,
      modeLabel: isSplit ? 'Split (Cash + Online)' : modeRaw || 'Unspecified',
      isCash: cashAmount > 0,
      isOnline: onlineAmount > 0,
      isSplit,
      cashAmount,
      onlineAmount,
      totalAmount: effectiveTotal,
      refundAmount: refundAmt,
      statusLabel,
      isCancelledOrReversed,
      isPendingVerification,
      isUnusedZero,
      headSplits,
      cashierName: String((r as any).cashierName || r.authorizedBy || (r as any).collectedBy || 'Fee Counter').trim(),
      bankAccountName: String(r.bankName || r.sourceBank || '—').trim() || '—',
      referenceNo: String(r.utrNumber || r.chequeNo || r.referenceNo || r.transactionId || '—').trim() || '—',
      cancellationReason: String((r as any).cancellationReason || (r as any).reverseReason || '').trim(),
      journalEntryId: String(journalBySourceId.get(r.id)?.journalEntryId || journalBySourceId.get(r.id)?.id || ''),
      raw: r,
    });
  }

  return records.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    if (a.numericReceiptNo !== null && b.numericReceiptNo !== null) return a.numericReceiptNo - b.numericReceiptNo;
    return a.receiptNo.localeCompare(b.receiptNo, undefined, { numeric: true });
  });
}

function quarterForMonth(monthName: string): 'Q1' | 'Q2' | 'Q3' | 'Q4' | null {
  if (['April', 'May', 'June'].includes(monthName)) return 'Q1';
  if (['July', 'August', 'September'].includes(monthName)) return 'Q2';
  if (['October', 'November', 'December'].includes(monthName)) return 'Q3';
  if (['January', 'February', 'March'].includes(monthName)) return 'Q4';
  return null;
}

export function receiptMatchesFilters(rec: NormalizedReceiptRecord, filters: ReconciliationFilters): boolean {
  const sessionBounds = parseSessionBounds(filters.session);
  if (sessionBounds && rec.dateKey && filters.dateBasis !== 'fee_month') {
    if (rec.dateKey < sessionBounds.start || rec.dateKey > sessionBounds.end) return false;
  }

  const periodMode = filters.periodMode || 'monthly';
  const monthFilter = filters.month && filters.month !== 'ALL' ? filters.month : null;
  const activeMonth = filters.dateBasis === 'fee_month' ? rec.feeMonthLabel : monthNameFromDateKey(rec.dateKey);

  if (periodMode === 'monthly' && monthFilter) {
    if (activeMonth.toLowerCase() !== monthFilter.toLowerCase()) return false;
  } else if (periodMode === 'quarterly' && filters.quarter && filters.quarter !== 'ALL') {
    if (quarterForMonth(activeMonth) !== filters.quarter) return false;
  } else if (periodMode === 'custom' || filters.startDate || filters.endDate) {
    if (filters.startDate && (!rec.dateKey || rec.dateKey < filters.startDate)) return false;
    if (filters.endDate && (!rec.dateKey || rec.dateKey > filters.endDate)) return false;
  }

  if (filters.classFilter && filters.classFilter !== 'all') {
    if (rec.className.toLowerCase() !== filters.classFilter.toLowerCase()) return false;
  }
  if (filters.sectionFilter && filters.sectionFilter !== 'all') {
    if (rec.section.toLowerCase() !== filters.sectionFilter.toLowerCase()) return false;
  }
  if (filters.studentSearch && filters.studentSearch.trim()) {
    const q = filters.studentSearch.trim().toLowerCase();
    const hit =
      rec.studentName.toLowerCase().includes(q) ||
      rec.admissionNo.toLowerCase().includes(q) ||
      rec.receiptNo.toLowerCase().includes(q) ||
      rec.referenceNo.toLowerCase().includes(q);
    if (!hit) return false;
  }
  if (filters.feeHeadFilter && filters.feeHeadFilter !== 'all') {
    const targetHead = filters.feeHeadFilter.toLowerCase();
    const hasHead = Object.keys(rec.headSplits).some((h) => h.toLowerCase() === targetHead && rec.headSplits[h].total > 0);
    if (!hasHead) return false;
  }
  if (filters.paymentModeFilter && filters.paymentModeFilter !== 'all') {
    const q = filters.paymentModeFilter.toLowerCase();
    if (q === 'cash' && rec.cashAmount <= 0) return false;
    else if (q === 'online' && rec.onlineAmount <= 0) return false;
    else if (q === 'split' && !rec.isSplit) return false;
    else if (!['cash', 'online', 'split'].includes(q) && !rec.modeLabel.toLowerCase().includes(q)) return false;
  }
  if (filters.viewMode === 'cash' && rec.cashAmount <= 0 && !rec.isCancelledOrReversed) return false;
  if (filters.viewMode === 'online' && rec.onlineAmount <= 0 && !rec.isCancelledOrReversed) return false;

  if (filters.receiptNoStart && rec.numericReceiptNo !== null) {
    const startNum = Number(filters.receiptNoStart);
    if (Number.isFinite(startNum) && rec.numericReceiptNo < startNum) return false;
  }
  if (filters.receiptNoEnd && rec.numericReceiptNo !== null) {
    const endNum = Number(filters.receiptNoEnd);
    if (Number.isFinite(endNum) && rec.numericReceiptNo > endNum) return false;
  }
  if (filters.cashierFilter && filters.cashierFilter !== 'all') {
    if (rec.cashierName.toLowerCase() !== filters.cashierFilter.toLowerCase()) return false;
  }
  if (filters.bankAccountFilter && filters.bankAccountFilter !== 'all') {
    if (!rec.bankAccountName.toLowerCase().includes(filters.bankAccountFilter.toLowerCase())) return false;
  }
  if (filters.receiptStatusFilter && filters.receiptStatusFilter !== 'all') {
    if (filters.receiptStatusFilter === 'valid' && (rec.isCancelledOrReversed || rec.isPendingVerification)) return false;
    if (filters.receiptStatusFilter === 'cancelled' && !rec.isCancelledOrReversed) return false;
    if (filters.receiptStatusFilter === 'pending' && !rec.isPendingVerification) return false;
  }
  return true;
}

export type CashDepositDayRow = {
  dateKey: string;
  receiptRangeRef: string;
  openingCash: number;
  cashReceived: number;
  refunds: number;
  availableCash: number;
  depositedAmount: number;
  closingCash: number;
  depositRefNo: string;
  bankAccount: string;
  verificationStatus: string;
  cashier: string;
  custodian: string;
  evidenceUrl: string;
  pendingDays: number;
};

/**
 * Connects Fee Counter Cash Receipts, Cash Handovers, and Bank Deposits chronologically
 * using the exact institutional carried-forward formula:
 *   Available Cash = Opening Cash + Cash Received - Authorized Refunds
 *   Closing Cash   = Available Cash - Deposited Cash
 */
export function buildCashDepositSchedule(params: {
  validCashReceipts: NormalizedReceiptRecord[];
  handovers?: FeeHandoverInput[];
  deposits?: FeeBankDepositInput[];
  branchId?: string;
  startDate?: string;
  endDate?: string;
  bankAccountFilter?: string;
  depositStatusFilter?: string;
  cashierFilter?: string;
  custodianFilter?: string;
  asOfDate?: string;
}): {
  rows: CashDepositDayRow[];
  receiptCashTotal: number;
  handoverCashTotal: number;
  depositedTotal: number;
  closingCash: number;
} {
  const {
    validCashReceipts,
    handovers = [],
    deposits = [],
    branchId,
    startDate,
    endDate,
    bankAccountFilter,
    depositStatusFilter,
    cashierFilter,
    custodianFilter,
    asOfDate = new Date().toISOString().slice(0, 10),
  } = params;

  const branchOk = (bId?: string) => {
    if (!branchId || branchId.toUpperCase() === 'ALL' || branchId === 'central') return true;
    return !bId || bId === branchId;
  };

  const dayMap = new Map<
    string,
    {
      receiptNos: string[];
      receiptCash: number;
      refunds: number;
      handoverCash: number;
      deposited: number;
      refs: Set<string>;
      banks: Set<string>;
      statuses: Set<string>;
      cashiers: Set<string>;
      custodians: Set<string>;
      evidences: Set<string>;
    }
  >();

  const ensureDay = (d: string) => {
    const existing = dayMap.get(d);
    if (existing) return existing;
    const init = {
      receiptNos: [] as string[],
      receiptCash: 0,
      refunds: 0,
      handoverCash: 0,
      deposited: 0,
      refs: new Set<string>(),
      banks: new Set<string>(),
      statuses: new Set<string>(),
      cashiers: new Set<string>(),
      custodians: new Set<string>(),
      evidences: new Set<string>(),
    };
    dayMap.set(d, init);
    return init;
  };

  let receiptCashTotal = 0;
  let handoverCashTotal = 0;
  let depositedTotal = 0;

  validCashReceipts.forEach((r) => {
    if (!r.dateKey) return;
    if (r.cashAmount <= 0 && r.refundAmount <= 0) return;
    const entry = ensureDay(r.dateKey);
    if (r.receiptNo !== '—') entry.receiptNos.push(r.receiptNo);
    entry.receiptCash += r.cashAmount;
    entry.refunds += r.refundAmount;
    if (r.cashierName) entry.cashiers.add(r.cashierName);
    receiptCashTotal += r.cashAmount;
  });

  handovers
    .filter((h) => branchOk(h.branchId))
    .forEach((h) => {
      const d = normalizeReceiptDateKey(h.cashDate || h.handoverDate);
      if (!d) return;
      const entry = ensureDay(d);
      const amt = Math.max(0, Number(h.amount || 0));
      entry.handoverCash += amt;
      handoverCashTotal += amt;
      if (h.cashierName) entry.cashiers.add(h.cashierName);
      if (h.employeeName) entry.custodians.add(h.employeeName);
      if (h.custodyStages?.length) {
        const lastStage = h.custodyStages[h.custodyStages.length - 1];
        if (lastStage?.receivingName) entry.custodians.add(lastStage.receivingName);
      }
      // Include bank deposit allocations attached to handovers if no separate deposit doc was counted
      (h.allocations || []).forEach((alloc) => {
        if (alloc.bankRefNo) entry.refs.add(alloc.bankRefNo);
      });
    });

  deposits
    .filter((dep) => branchOk(dep.branchId))
    .forEach((dep) => {
      const d = normalizeReceiptDateKey(dep.accountingDate);
      if (!d) return;
      const entry = ensureDay(d);
      const amt = Math.max(0, Number(dep.amount || 0));
      const status = String(dep.status || 'PENDING_BANK_CONFIRMATION');
      const isCountableDeposit =
        status === 'TRANSFER_POSTED' ||
        status === 'VERIFIED' ||
        status === 'SLIP_UPLOADED' ||
        Boolean(dep.bankRefNo) ||
        Boolean(dep.bankStatementTxId);
      if (isCountableDeposit) {
        entry.deposited += amt;
        depositedTotal += amt;
      }
      if (dep.bankRefNo) entry.refs.add(dep.bankRefNo);
      if (dep.bankAccountName) entry.banks.add(dep.bankAccountName);
      if (dep.slipUrl) entry.evidences.add(dep.slipUrl);
      entry.statuses.add(
        status === 'TRANSFER_POSTED' || status === 'VERIFIED'
          ? 'Verified'
          : status === 'SLIP_UPLOADED'
            ? 'Slip Uploaded'
            : 'Pending Verification'
      );
    });

  const sortedDates = Array.from(dayMap.keys()).sort();
  let runningCash = 0;
  const rows: CashDepositDayRow[] = [];

  for (const dateKey of sortedDates) {
    const entry = dayMap.get(dateKey)!;
    const openingCash = runningCash;
    const cashReceived = entry.receiptCash > 0 ? entry.receiptCash : entry.handoverCash;
    const availableCash = Math.max(0, openingCash + cashReceived - entry.refunds);
    const closingCash = Math.max(0, availableCash - entry.deposited);
    runningCash = closingCash;

    if (startDate && dateKey < startDate) continue;
    if (endDate && dateKey > endDate) continue;

    const bankLabel = Array.from(entry.banks).join(', ') || '—';
    const cashierLabel = Array.from(entry.cashiers).join(', ') || 'Counter Cashier';
    const custodianLabel = Array.from(entry.custodians).join(', ') || cashierLabel;
    const statusLabel =
      entry.deposited === 0 && closingCash > 0
        ? 'Un-deposited'
        : entry.statuses.size > 0
          ? Array.from(entry.statuses).join(', ')
          : closingCash === 0
            ? 'Settled'
            : 'In Custody';

    if (bankAccountFilter && bankAccountFilter !== 'all' && !bankLabel.toLowerCase().includes(bankAccountFilter.toLowerCase())) {
      continue;
    }
    if (depositStatusFilter && depositStatusFilter !== 'all' && statusLabel.toLowerCase() !== depositStatusFilter.toLowerCase()) {
      continue;
    }
    if (cashierFilter && cashierFilter !== 'all' && !cashierLabel.toLowerCase().includes(cashierFilter.toLowerCase())) {
      continue;
    }
    if (custodianFilter && custodianFilter !== 'all' && !custodianLabel.toLowerCase().includes(custodianFilter.toLowerCase())) {
      continue;
    }

    const rNos = entry.receiptNos;
    const receiptRangeRef =
      rNos.length === 0 ? 'Deposit Only' : rNos.length === 1 ? rNos[0] : `${rNos[0]}–${rNos[rNos.length - 1]}`;
    const pendingDays =
      closingCash > 0 && dateKey <= asOfDate
        ? Math.max(0, Math.floor((new Date(asOfDate + 'T00:00:00Z').getTime() - new Date(dateKey + 'T00:00:00Z').getTime()) / 86_400_000))
        : 0;

    rows.push({
      dateKey,
      receiptRangeRef,
      openingCash,
      cashReceived,
      refunds: entry.refunds,
      availableCash,
      depositedAmount: entry.deposited,
      closingCash,
      depositRefNo: Array.from(entry.refs).join(', ') || '—',
      bankAccount: bankLabel,
      verificationStatus: statusLabel,
      cashier: cashierLabel,
      custodian: custodianLabel,
      evidenceUrl: Array.from(entry.evidences)[0] || '',
      pendingDays,
    });
  }

  return {
    rows,
    receiptCashTotal,
    handoverCashTotal,
    depositedTotal,
    closingCash: runningCash,
  };
}

export type SequenceAuditFinding = {
  series: string;
  receiptNo: string;
  dateKey: string;
  studentName: string;
  admissionNo: string;
  amount: number;
  status: string;
  findingType: 'Valid' | 'Cancelled' | 'Unused / Zero' | 'Missing Gap' | 'Duplicate Receipt';
  receiptId: string | null;
};

export function runReceiptSequenceAudit(receipts: NormalizedReceiptRecord[]): {
  startingReceipt: string;
  endingReceipt: string;
  totalRangeSpan: number;
  validCollectionCount: number;
  cancelledCount: number;
  unusedZeroCount: number;
  duplicateCount: number;
  missingNumbers: string[];
  findings: SequenceAuditFinding[];
} {
  const bySeries = new Map<string, NormalizedReceiptRecord[]>();
  receipts.forEach((r) => {
    if (r.numericReceiptNo === null) return;
    const arr = bySeries.get(r.receiptSeries) || [];
    arr.push(r);
    bySeries.set(r.receiptSeries, arr);
  });

  let minStart = Infinity;
  let maxEnd = -Infinity;
  let startingReceipt = '—';
  let endingReceipt = '—';
  let totalRangeSpan = 0;
  let duplicateCount = 0;
  const missingNumbers: string[] = [];
  const findings: SequenceAuditFinding[] = [];

  // Duplicate detection by receiptNo string
  const seenCounts = new Map<string, number>();
  receipts.forEach((r) => {
    if (!r.receiptNo || r.receiptNo === '—') return;
    seenCounts.set(r.receiptNo, (seenCounts.get(r.receiptNo) || 0) + 1);
  });

  bySeries.forEach((seriesRows, seriesName) => {
    const sorted = [...seriesRows].sort((a, b) => (a.numericReceiptNo || 0) - (b.numericReceiptNo || 0));
    const minN = sorted[0]?.numericReceiptNo ?? 0;
    const maxN = sorted[sorted.length - 1]?.numericReceiptNo ?? 0;
    if (minN < minStart) {
      minStart = minN;
      startingReceipt = sorted[0].receiptNo;
    }
    if (maxN > maxEnd) {
      maxEnd = maxN;
      endingReceipt = sorted[sorted.length - 1].receiptNo;
    }
    const span = maxN >= minN ? maxN - minN + 1 : 0;
    totalRangeSpan += span;

    const numSet = new Set(sorted.map((r) => r.numericReceiptNo!));
    // Guard against sparse/multi-year jumps (>5000 gap) while capturing real missing sequence numbers
    if (span <= 5000) {
      for (let n = minN; n <= maxN; n++) {
        if (!numSet.has(n)) {
          const formatted = seriesName === 'NUMERIC' ? String(n) : `${seriesName}-${n}`;
          missingNumbers.push(formatted);
          findings.push({
            series: seriesName,
            receiptNo: formatted,
            dateKey: '—',
            studentName: 'Unissued / Missing in Series',
            admissionNo: '—',
            amount: 0,
            status: 'Missing',
            findingType: 'Missing Gap',
            receiptId: null,
          });
        }
      }
    }
  });

  receipts.forEach((r) => {
    const count = seenCounts.get(r.receiptNo) || 1;
    const findingType: SequenceAuditFinding['findingType'] =
      count > 1
        ? 'Duplicate Receipt'
        : r.isCancelledOrReversed
          ? 'Cancelled'
          : r.isUnusedZero
            ? 'Unused / Zero'
            : 'Valid';
    if (count > 1) duplicateCount++;
    findings.push({
      series: r.receiptSeries,
      receiptNo: r.receiptNo,
      dateKey: r.dateKey || 'Missing Date',
      studentName: r.studentName,
      admissionNo: r.admissionNo,
      amount: r.totalAmount,
      status: r.statusLabel,
      findingType,
      receiptId: r.id,
    });
  });

  const validCollectionCount = receipts.filter((r) => !r.isCancelledOrReversed && r.totalAmount > 0).length;
  const cancelledCount = receipts.filter((r) => r.isCancelledOrReversed).length;
  const unusedZeroCount = receipts.filter((r) => r.isUnusedZero).length;

  return {
    startingReceipt,
    endingReceipt,
    totalRangeSpan,
    validCollectionCount,
    cancelledCount,
    unusedZeroCount,
    duplicateCount,
    missingNumbers,
    findings: findings.sort((a, b) => a.receiptNo.localeCompare(b.receiptNo, undefined, { numeric: true })),
  };
}

export function generateReconciliationReport(
  reportId: EnhancedFeeReportId,
  input: ReconciliationDatasetInput
): BuiltReconciliationReport {
  const filters: ReconciliationFilters = input.filters || {};
  const meta = ENHANCED_FEE_REPORT_DEFINITIONS.find((m) => m.id === reportId)!;
  const session = filters.session || '2026-2027';
  const branchName = input.branchName || 'SGPC Institution';
  const allNormalized = normalizeFeeReceipts({
    students: input.students,
    studentReceipts: input.studentReceipts,
    classFees: input.classFees,
    journals: input.journals,
    filters: { branchId: filters.branchId || input.branchId },
  });

  const filteredReceipts = allNormalized.filter((r) => receiptMatchesFilters(r, filters));
  const uniqueValidMap = new Map<string, NormalizedReceiptRecord>();
  const allUniqueReceiptsMap = new Map<string, NormalizedReceiptRecord>();
  filteredReceipts.forEach((r) => {
    const uniqKey = r.id || `${r.receiptNo}::${r.dateKey}`;
    if (!allUniqueReceiptsMap.has(uniqKey)) allUniqueReceiptsMap.set(uniqKey, r);
    if (!r.isCancelledOrReversed && !r.isPendingVerification && !uniqueValidMap.has(uniqKey)) {
      uniqueValidMap.set(uniqKey, r);
    }
  });
  const validReceipts = Array.from(uniqueValidMap.values());
  const cancelledCount = Array.from(allUniqueReceiptsMap.values()).filter((r) => r.isCancelledOrReversed).length;

  const allHeads = discoverDynamicFeeHeads(
    input.studentReceipts || [],
    input.feeStructures || [],
    input.classFees || [],
    filteredReceipts
  );

  // Filter out zero-balance dynamic fee head columns when requested
  const activeHeadTotals = new Map<string, { cash: number; online: number; total: number }>();
  allHeads.forEach((h) => activeHeadTotals.set(h, { cash: 0, online: 0, total: 0 }));
  validReceipts.forEach((r) => {
    Object.entries(r.headSplits).forEach(([head, split]) => {
      const agg = activeHeadTotals.get(head) || { cash: 0, online: 0, total: 0 };
      agg.cash += split.cash;
      agg.online += split.online;
      agg.total += split.total;
      activeHeadTotals.set(head, agg);
    });
  });

  const visibleHeads =
    filters.hideZeroColumns
      ? allHeads.filter((h) => (activeHeadTotals.get(h)?.total || 0) > 0)
      : allHeads;

  const cashCollected = validReceipts.reduce((s, r) => s + r.cashAmount, 0);
  const onlineCollected = validReceipts.reduce((s, r) => s + r.onlineAmount, 0);
  const totalCollected = validReceipts.reduce((s, r) => s + r.totalAmount, 0);

  const cashSchedule = buildCashDepositSchedule({
    validCashReceipts: validReceipts,
    handovers: input.handovers,
    deposits: input.deposits,
    branchId: filters.branchId || input.branchId,
    startDate: filters.startDate,
    endDate: filters.endDate,
    bankAccountFilter: filters.bankAccountFilter,
    depositStatusFilter: filters.depositStatusFilter,
    cashierFilter: filters.cashierFilter,
    custodianFilter: filters.custodianFilter,
  });

  const drilldownMap: Record<string, ReceiptDrilldownDetail> = {};
  const studentMap = new Map<string, Student>();
  (input.students || []).forEach((s) => studentMap.set(s.id, s));
  const journalMap = new Map<string, ReconciliationJournalInput>();
  (input.journals || []).forEach((j) => {
    if (j.sourceRecordId) journalMap.set(String(j.sourceRecordId), j);
  });
  filteredReceipts.forEach((rec) => {
    drilldownMap[rec.id] = {
      receipt: rec,
      student: studentMap.get(rec.studentId),
      linkedHandovers: (input.handovers || []).filter(
        (h) => normalizeReceiptDateKey(h.cashDate || h.handoverDate) === rec.dateKey
      ),
      linkedDeposits: (input.deposits || []).filter(
        (d) => normalizeReceiptDateKey(d.accountingDate) === rec.dateKey
      ),
      linkedJournal: journalMap.get(rec.id),
    };
  });

  const viewMode = filters.viewMode || 'combined';
  let headers: string[] = [];
  let rows: (string | number)[][] = [];
  let rowReceiptIds: Array<string | null> = [];

  const includeStudent = filters.includeStudentName !== false;
  const includeClass = filters.includeClassSection !== false;

  switch (reportId) {
    case 'monthly-fee-receipt-register': {
      headers = ['Receipt No.', 'Date', 'Admission No.'];
      if (includeStudent) headers.push('Student Name');
      if (includeClass) headers.push('Class & Section');
      headers.push('Mode', ...visibleHeads, 'Total (₹)', 'Day Total (₹)', 'Status');

      const dayTotalMap = new Map<string, number>();
      const dayLastIdx = new Map<string, number>();
      filteredReceipts.forEach((r, idx) => {
        const amt = viewMode === 'cash' ? r.cashAmount : viewMode === 'online' ? r.onlineAmount : r.totalAmount;
        if (!r.isCancelledOrReversed && !r.isPendingVerification && r.dateKey) {
          dayTotalMap.set(r.dateKey, (dayTotalMap.get(r.dateKey) || 0) + amt);
        }
        if (r.dateKey) dayLastIdx.set(r.dateKey, idx);
      });

      rows = filteredReceipts.map((r, idx) => {
        const rowAmt = r.isCancelledOrReversed
          ? 0
          : viewMode === 'cash'
            ? r.cashAmount
            : viewMode === 'online'
              ? r.onlineAmount
              : r.totalAmount;
        const headVals = visibleHeads.map((h) => {
          if (r.isCancelledOrReversed) return 0;
          const sp = r.headSplits[h];
          if (!sp) return 0;
          return viewMode === 'cash' ? sp.cash : viewMode === 'online' ? sp.online : sp.total;
        });
        const isLastOfDay = Boolean(r.dateKey && dayLastIdx.get(r.dateKey) === idx);
        const dayTotal = isLastOfDay ? dayTotalMap.get(r.dateKey) || 0 : '';
        const out: (string | number)[] = [r.receiptNo, r.dateKey || 'Missing Date', r.admissionNo];
        if (includeStudent) out.push(r.studentName);
        if (includeClass) out.push(r.classLabel);
        out.push(r.modeLabel, ...headVals, rowAmt, dayTotal, r.statusLabel);
        rowReceiptIds.push(r.id);
        return out;
      });
      break;
    }

    case 'daily-fee-collection-register': {
      headers = [
        'Date',
        'Receipts Count',
        'Cancelled',
        'Split Receipts',
        ...visibleHeads,
        'Cash Collection (₹)',
        'Online Collection (₹)',
        'Total Day Collection (₹)',
        'Cumulative Total (₹)',
      ];
      const byDay = new Map<
        string,
        {
          count: number;
          cancelled: number;
          split: number;
          cash: number;
          online: number;
          total: number;
          heads: Record<string, number>;
        }
      >();
      filteredReceipts.forEach((r) => {
        const key = r.dateKey || 'Missing Date';
        const d = byDay.get(key) || { count: 0, cancelled: 0, split: 0, cash: 0, online: 0, total: 0, heads: {} };
        if (r.isCancelledOrReversed) {
          d.cancelled += 1;
        } else if (!r.isPendingVerification) {
          d.count += 1;
          if (r.isSplit) d.split += 1;
          d.cash += r.cashAmount;
          d.online += r.onlineAmount;
          d.total += r.totalAmount;
          visibleHeads.forEach((h) => {
            const val = viewMode === 'cash' ? r.headSplits[h]?.cash || 0 : viewMode === 'online' ? r.headSplits[h]?.online || 0 : r.headSplits[h]?.total || 0;
            d.heads[h] = (d.heads[h] || 0) + val;
          });
        }
        byDay.set(key, d);
      });
      let cumulative = 0;
      rows = Array.from(byDay.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dateKey, d]) => {
          cumulative += d.total;
          rowReceiptIds.push(null);
          return [
            dateKey,
            d.count,
            d.cancelled,
            d.split,
            ...visibleHeads.map((h) => d.heads[h] || 0),
            d.cash,
            d.online,
            d.total,
            cumulative,
          ];
        });
      break;
    }

    case 'fee-headwise-collection-report': {
      headers = ['Sr. No.', 'Fee Head', 'Cash (₹)', 'Online (₹)', 'Combined Collection (₹)', 'Share (%)', 'Receipts Count'];
      rows = visibleHeads.map((h, idx) => {
        const totals = activeHeadTotals.get(h) || { cash: 0, online: 0, total: 0 };
        const recCount = validReceipts.filter((r) => (r.headSplits[h]?.total || 0) > 0).length;
        const pct = totalCollected > 0 ? Math.round((totals.total / totalCollected) * 1000) / 10 : 0;
        rowReceiptIds.push(null);
        return [idx + 1, h, totals.cash, totals.online, totals.total, `${pct}%`, recCount];
      });
      break;
    }

    case 'cash-deposit-register': {
      headers = [
        'Date',
        'R.No. / Series',
        'Opening Cash (₹)',
        'Cash Received (₹)',
        'Refunds / Adj (₹)',
        'Total Available Cash (₹)',
        'Deposited Amount (₹)',
        'Closing Cash Balance (₹)',
        'Deposit Ref No.',
        'Bank Account',
        'Verification Status',
        'Cashier',
        'Cash Custodian',
        'Bank Evidence',
        'Pending Days',
      ];
      rows = cashSchedule.rows.map((r) => {
        rowReceiptIds.push(null);
        return [
          r.dateKey,
          r.receiptRangeRef,
          r.openingCash,
          r.cashReceived,
          r.refunds,
          r.availableCash,
          r.depositedAmount,
          r.closingCash,
          r.depositRefNo,
          r.bankAccount,
          r.verificationStatus,
          r.cashier,
          r.custodian,
          r.evidenceUrl ? 'Slip Attached' : '—',
          r.pendingDays,
        ];
      });
      break;
    }

    case 'receipt-sequence-audit': {
      const seqAudit = runReceiptSequenceAudit(filteredReceipts);
      headers = ['Series', 'Receipt No.', 'Date', 'Admission No.', 'Student Name', 'Amount (₹)', 'Status', 'Sequence Finding'];
      rows = seqAudit.findings.map((f) => {
        rowReceiptIds.push(f.receiptId);
        return [f.series, f.receiptNo, f.dateKey, f.admissionNo, f.studentName, f.amount, f.status, f.findingType];
      });
      break;
    }

    case 'cash-online-reconciliation': {
      headers = [
        'Date',
        'Register Cash (₹)',
        'Custody Handover Cash (₹)',
        'Bank Cash Deposits (₹)',
        'Cash Variance (₹)',
        'Register Online (₹)',
        'Online/Bank Verified (₹)',
        'Online Variance (₹)',
        'Review Status',
      ];
      const onlineCreditsByDay = new Map<string, number>();
      (input.onlinePayments || []).forEach((p) => {
        if (String(p.status || '').toLowerCase() === 'verified' || String(p.status || '').toLowerCase() === 'paid') {
          const d = normalizeReceiptDateKey((p as any).verifiedAt || (p as any).createdAt);
          if (d) onlineCreditsByDay.set(d, (onlineCreditsByDay.get(d) || 0) + Number(p.amount || 0));
        }
      });
      (input.bankTransactions || []).forEach((tx) => {
        if (String(tx.type || '').toLowerCase() === 'credit') {
          const d = normalizeReceiptDateKey(tx.date);
          if (d) onlineCreditsByDay.set(d, (onlineCreditsByDay.get(d) || 0) + Number(tx.amount || 0));
        }
      });

      const allDates = new Set<string>();
      cashSchedule.rows.forEach((r) => allDates.add(r.dateKey));
      validReceipts.forEach((r) => r.dateKey && allDates.add(r.dateKey));

      rows = Array.from(allDates)
        .sort()
        .map((dateKey) => {
          const dayReceipts = validReceipts.filter((r) => r.dateKey === dateKey);
          const regCash = dayReceipts.reduce((s, r) => s + r.cashAmount, 0);
          const regOnline = dayReceipts.reduce((s, r) => s + r.onlineAmount, 0);
          const custCash = (input.handovers || [])
            .filter((h) => normalizeReceiptDateKey(h.cashDate || h.handoverDate) === dateKey)
            .reduce((s, h) => s + Number(h.amount || 0), 0);
          const bankDep = (input.deposits || [])
            .filter(
              (dep) =>
                normalizeReceiptDateKey(dep.accountingDate) === dateKey &&
                (dep.status === 'TRANSFER_POSTED' || dep.status === 'VERIFIED' || Boolean(dep.bankRefNo))
            )
            .reduce((s, dep) => s + Number(dep.amount || 0), 0);
          const cashVar = regCash - (custCash > 0 ? custCash : bankDep);
          const verifiedOnline = onlineCreditsByDay.get(dateKey) ?? regOnline;
          const onlineVar = regOnline - verifiedOnline;
          const status = Math.abs(cashVar) > 0 || Math.abs(onlineVar) > 0 ? 'Review Required' : 'Matched';
          rowReceiptIds.push(null);
          return [dateKey, regCash, custCash, bankDep, cashVar, regOnline, verifiedOnline, onlineVar, status];
        });
      break;
    }

    case 'cash-custody-report': {
      headers = [
        'Custodian Staff',
        'Cashier',
        'Cash Date',
        'Handover Date',
        'Due Date',
        'Handover Amount (₹)',
        'Deposited (₹)',
        'Pending Cash (₹)',
        'Custody State',
        'Handoff History',
      ];
      rows = (input.handovers || [])
        .filter((h) => {
          const bFilter = filters.branchId || input.branchId;
          if (bFilter && bFilter.toUpperCase() !== 'ALL' && bFilter !== 'central' && h.branchId && h.branchId !== bFilter) {
            return false;
          }
          if (filters.custodianFilter && filters.custodianFilter !== 'all') {
            if (!String(h.employeeName || '').toLowerCase().includes(filters.custodianFilter.toLowerCase())) return false;
          }
          if (filters.cashierFilter && filters.cashierFilter !== 'all') {
            if (!String(h.cashierName || '').toLowerCase().includes(filters.cashierFilter.toLowerCase())) return false;
          }
          return true;
        })
        .map((h) => {
          const amt = Number(h.amount || 0);
          const dep = Number(h.deposited || 0);
          const pend = h.pending !== undefined ? Number(h.pending) : Math.max(0, amt - dep);
          const stagesDesc = Array.isArray(h.custodyStages)
            ? h.custodyStages.map((st) => `R${st.round || 1}: ${st.cashierName || 'Cashier'} → ${st.receivingName || 'Custodian'}`).join(' | ')
            : 'Direct Custody';
          rowReceiptIds.push(null);
          return [
            h.employeeName || '—',
            h.cashierName || '—',
            h.cashDate || '—',
            h.handoverDate || '—',
            h.dueDate || 'Pending verification',
            amt,
            dep,
            pend,
            h.state || (pend <= 0 ? 'DEPOSITED' : 'IN_CUSTODY'),
            stagesDesc,
          ];
        });
      break;
    }

    case 'monthly-fee-collection-abstract': {
      headers = [
        'Fiscal Month',
        'Valid Receipts',
        'Cancelled Receipts',
        ...visibleHeads,
        'Cash Collected (₹)',
        'Online Collected (₹)',
        'Total Collection (₹)',
        'Deposited to Bank (₹)',
        'Un-deposited Difference (₹)',
        'Data Status',
      ];
      rows = FISCAL_MONTH_NAMES.map((mName) => {
        const mReceipts = allNormalized.filter((r) => {
          if (!receiptMatchesFilters(r, { ...filters, month: 'ALL', periodMode: 'yearly' })) return false;
          const m = filters.dateBasis === 'fee_month' ? r.feeMonthLabel : monthNameFromDateKey(r.dateKey);
          return m === mName;
        });
        const mValid = mReceipts.filter((r) => !r.isCancelledOrReversed && !r.isPendingVerification);
        const mCancelled = mReceipts.filter((r) => r.isCancelledOrReversed).length;
        const mCash = mValid.reduce((s, r) => s + r.cashAmount, 0);
        const mOnline = mValid.reduce((s, r) => s + r.onlineAmount, 0);
        const mTotal = mValid.reduce((s, r) => s + r.totalAmount, 0);
        const mDeposits = (input.deposits || [])
          .filter((d) => monthNameFromDateKey(normalizeReceiptDateKey(d.accountingDate)) === mName && (d.status === 'TRANSFER_POSTED' || d.status === 'VERIFIED' || Boolean(d.bankRefNo)))
          .reduce((s, d) => s + Number(d.amount || 0), 0);
        const diff = mCash - mDeposits;
        const status = mReceipts.length === 0 ? 'No Recorded Data' : mValid.length === 0 ? 'Cancelled / Unused Only' : 'Populated';
        rowReceiptIds.push(null);
        return [
          mName,
          mValid.length,
          mCancelled,
          ...visibleHeads.map((h) => mValid.reduce((s, r) => s + (r.headSplits[h]?.total || 0), 0)),
          mCash,
          mOnline,
          mTotal,
          mDeposits,
          diff,
          status,
        ];
      });
      break;
    }

    case 'fee-collection-reconciliation-exceptions': {
      headers = ['Exception Type', 'Severity', 'Date', 'Receipt / Ref #', 'Student / Account', 'Amount / Variance (₹)', 'Details & Review Action'];
      const seq = runReceiptSequenceAudit(filteredReceipts);
      // 1. Sequence gaps & duplicates
      seq.findings
        .filter((f) => f.findingType === 'Duplicate Receipt' || f.findingType === 'Missing Gap' || f.findingType === 'Unused / Zero')
        .forEach((f) => {
          rowReceiptIds.push(f.receiptId);
          rows.push([
            f.findingType,
            f.findingType === 'Duplicate Receipt' ? 'HIGH' : 'MEDIUM',
            f.dateKey,
            f.receiptNo,
            f.studentName,
            f.amount,
            f.findingType === 'Duplicate Receipt'
              ? 'Receipt number appears multiple times; verify split vs duplicate posting.'
              : f.findingType === 'Missing Gap'
                ? 'Receipt number absent from sequence series.'
                : 'Zero-amount / unused receipt row.',
          ]);
        });
      // 2. Date-less receipts
      filteredReceipts
        .filter((r) => r.dateSourceMissing)
        .forEach((r) => {
          rowReceiptIds.push(r.id);
          rows.push([
            'Missing Receipt Date',
            'HIGH',
            '—',
            r.receiptNo,
            r.studentName,
            r.totalAmount,
            'Transaction lacks a valid collection date; update source record via Fee Counter.',
          ]);
        });
      // 3. Pending online verifications
      filteredReceipts
        .filter((r) => r.isPendingVerification)
        .forEach((r) => {
          rowReceiptIds.push(r.id);
          rows.push([
            'Pending Online Verification',
            'MEDIUM',
            r.dateKey || '—',
            r.receiptNo,
            r.studentName,
            r.onlineAmount,
            `Online ref ${r.referenceNo} awaits bank credit verification.`,
          ]);
        });
      // 4. Cash variance between Receipt Register and Deposit / Custody
      const cashVar = cashSchedule.receiptCashTotal - cashSchedule.depositedTotal;
      if (Math.abs(cashVar) > 0 && cashSchedule.receiptCashTotal > 0) {
        rowReceiptIds.push(null);
        rows.push([
          'Cash vs Bank Deposit Difference',
          Math.abs(cashVar) > 10000 ? 'HIGH' : 'MEDIUM',
          filters.endDate || 'Active Period',
          'CASH-RECON',
          branchName,
          Math.abs(cashVar),
          `Receipt cash (${cashSchedule.receiptCashTotal.toLocaleString('en-IN')}) differs from verified bank deposits (${cashSchedule.depositedTotal.toLocaleString('en-IN')}). Review required (no automatic penalty imposed).`,
        ]);
      }
      // 5. Unposted deposits without accounting journal
      (input.deposits || [])
        .filter((dep) => dep.status !== 'TRANSFER_POSTED' && !journalMap.has(dep.id))
        .forEach((dep) => {
          rowReceiptIds.push(null);
          rows.push([
            'Unposted Bank Deposit',
            'MEDIUM',
            normalizeReceiptDateKey(dep.accountingDate) || '—',
            dep.bankRefNo || dep.id,
            dep.bankAccountName || 'Bank Account',
            Number(dep.amount || 0),
            `Deposit status "${dep.status || 'PENDING'}" not yet posted to accounting journal.`,
          ]);
        });
      break;
    }
  }

  const headSummary = visibleHeads.map((h) => ({
    head: h,
    cash: activeHeadTotals.get(h)?.cash || 0,
    online: activeHeadTotals.get(h)?.online || 0,
    total: activeHeadTotals.get(h)?.total || 0,
  }));

  const reconVariance = cashSchedule.receiptCashTotal - cashSchedule.depositedTotal;
  const kpis: BuiltReconciliationReport['kpis'] =
    reportId === 'receipt-sequence-audit'
      ? (() => {
          const seq = runReceiptSequenceAudit(filteredReceipts);
          return [
            { label: 'Starting Receipt', value: seq.startingReceipt, tone: 'blue' },
            { label: 'Ending Receipt', value: seq.endingReceipt, tone: 'blue' },
            { label: 'Receipts with Collections', value: seq.validCollectionCount, tone: 'emerald' },
            { label: 'Cancelled Receipts', value: seq.cancelledCount, tone: 'amber' },
            { label: 'Missing Numbers', value: seq.missingNumbers.length, tone: seq.missingNumbers.length > 0 ? 'rose' : 'emerald' },
          ];
        })()
      : reportId === 'cash-deposit-register' || reportId === 'cash-custody-report'
        ? [
            { label: 'Receipt Register Cash', value: cashSchedule.receiptCashTotal, tone: 'blue' },
            { label: 'Custody Handovers', value: cashSchedule.handoverCashTotal, tone: 'indigo' },
            { label: 'Verified Deposits', value: cashSchedule.depositedTotal, tone: 'emerald' },
            { label: 'Closing Carried Forward', value: cashSchedule.closingCash, tone: cashSchedule.closingCash > 0 ? 'amber' : 'emerald' },
            { label: 'Collection vs Deposit Diff', value: reconVariance, tone: reconVariance !== 0 ? 'rose' : 'emerald' },
          ]
        : [
            { label: 'Unique Receipts', value: validReceipts.length, tone: 'blue' },
            { label: 'Cash Collected', value: cashCollected, tone: 'amber' },
            { label: 'Online Collected', value: onlineCollected, tone: 'indigo' },
            { label: 'Total Realized', value: totalCollected, tone: 'emerald' },
            { label: 'Cancelled Receipts', value: cancelledCount, tone: cancelledCount > 0 ? 'rose' : 'emerald' },
          ];

  return {
    reportId,
    title: meta.title,
    subtitle: `${meta.description} · Mode: ${(viewMode || 'combined').toUpperCase()}`,
    branchName,
    session,
    generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    feeHeads: visibleHeads,
    headers,
    rows,
    rowReceiptIds,
    kpis,
    headSummary,
    summaryBanner: {
      totalCollected,
      cashCollected,
      onlineCollected,
      cancelledCount,
      uniqueReceipts: validReceipts.length,
      cashInHandClosing: cashSchedule.closingCash,
      depositedTotal: cashSchedule.depositedTotal,
      reconciliationVariance: reconVariance,
      exceptionCount: rows.length,
    },
    normalizedReceipts: filteredReceipts,
    drilldownMap,
  };
}

/**
 * Side-by-side Excel export preserving the exact Cash (left) & Online (right) workbook format
 * with working SUM formulas, daily subtotals, dynamic fee heads, and monthly grand totals,
 * PLUS structured Summary & Cash Deposit sheets.
 */
export function buildMonthlyReceiptRegisterWorkbook(report: BuiltReconciliationReport): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const heads = report.feeHeads;
  const colWidthPerSide = 2 + heads.length + 2; // Receipt No, Date, ...Heads, Total, Day Total

  const aoa: any[][] = [];
  aoa.push([`${report.branchName.toUpperCase()} — ${report.title.toUpperCase()} (${report.session})`]);
  aoa.push([
    'CASH',
    ...new Array(colWidthPerSide - 1).fill(''),
    'ONLINE',
    ...new Array(colWidthPerSide - 1).fill(''),
  ]);
  const sideHeaders = ['RECEIPT NO.', 'DATE', ...heads.map((h) => h.toUpperCase()), 'TOTAL', 'DAY TOTAL'];
  aoa.push([...sideHeaders, ...sideHeaders]);

  const dataStartExcelRow = 4; // 1-based row index of first receipt row
  const sorted = [...report.normalizedReceipts];

  // Track day boundaries to place Day Total formula on last row of each date
  const dayStartIdx = new Map<string, number>();
  const dayEndIdx = new Map<string, number>();
  sorted.forEach((r, idx) => {
    const dk = r.dateKey || 'NO_DATE';
    if (!dayStartIdx.has(dk)) dayStartIdx.set(dk, idx);
    dayEndIdx.set(dk, idx);
  });

  const colLetter = (zeroBasedCol: number): string => XLSX.utils.encode_col(zeroBasedCol);

  sorted.forEach((r, idx) => {
    const excelRow = dataStartExcelRow + idx;
    const dateLabel = r.isCancelledOrReversed ? 'CANCEL' : r.dateKey || '';

    const cashHeadStartCol = 2;
    const cashHeadEndCol = cashHeadStartCol + heads.length - 1;
    const cashTotalCol = cashHeadEndCol + 1;

    const onlineReceiptCol = colWidthPerSide;
    const onlineHeadStartCol = colWidthPerSide + 2;
    const onlineHeadEndCol = onlineHeadStartCol + heads.length - 1;
    const onlineTotalCol = onlineHeadEndCol + 1;

    const cashHeadCells = heads.map((h) => (r.isCancelledOrReversed ? 0 : r.headSplits[h]?.cash || 0));
    const onlineHeadCells = heads.map((h) => (r.isCancelledOrReversed ? 0 : r.headSplits[h]?.online || 0));

    const cashRowSumFormula =
      heads.length > 0 ? `SUM(${colLetter(cashHeadStartCol)}${excelRow}:${colLetter(cashHeadEndCol)}${excelRow})` : '0';
    const onlineRowSumFormula =
      heads.length > 0 ? `SUM(${colLetter(onlineHeadStartCol)}${excelRow}:${colLetter(onlineHeadEndCol)}${excelRow})` : '0';

    const dk = r.dateKey || 'NO_DATE';
    const isDayLast = dayEndIdx.get(dk) === idx && !r.isCancelledOrReversed;
    const firstExcelRowOfDay = dataStartExcelRow + (dayStartIdx.get(dk) ?? idx);

    const cashDayTotalCell = isDayLast
      ? { t: 'n', f: `SUM(${colLetter(cashTotalCol)}${firstExcelRowOfDay}:${colLetter(cashTotalCol)}${excelRow})`, v: 0 }
      : '';
    const onlineDayTotalCell = isDayLast
      ? { t: 'n', f: `SUM(${colLetter(onlineTotalCol)}${firstExcelRowOfDay}:${colLetter(onlineTotalCol)}${excelRow})`, v: 0 }
      : '';

    aoa.push([
      r.receiptNo,
      dateLabel,
      ...cashHeadCells,
      { t: 'n', f: cashRowSumFormula, v: r.isCancelledOrReversed ? 0 : r.cashAmount },
      cashDayTotalCell,
      r.receiptNo,
      dateLabel,
      ...onlineHeadCells,
      { t: 'n', f: onlineRowSumFormula, v: r.isCancelledOrReversed ? 0 : r.onlineAmount },
      onlineDayTotalCell,
    ]);
  });

  // Grand total row using SUM formulas over every head, total, and day total column
  const lastExcelRow = dataStartExcelRow + Math.max(0, sorted.length - 1);
  const grandTotalRow: any[] = ['', 'GRAND TOTAL'];
  for (let c = 2; c < colWidthPerSide; c++) {
    grandTotalRow.push(
      sorted.length > 0
        ? { t: 'n', f: `SUM(${colLetter(c)}${dataStartExcelRow}:${colLetter(c)}${lastExcelRow})`, v: 0 }
        : 0
    );
  }
  grandTotalRow.push('', 'GRAND TOTAL');
  for (let c = colWidthPerSide + 2; c < colWidthPerSide * 2; c++) {
    grandTotalRow.push(
      sorted.length > 0
        ? { t: 'n', f: `SUM(${colLetter(c)}${dataStartExcelRow}:${colLetter(c)}${lastExcelRow})`, v: 0 }
        : 0
    );
  }
  aoa.push(grandTotalRow);

  const registerWs = XLSX.utils.aoa_to_sheet(aoa);
  registerWs['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colWidthPerSide * 2 - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colWidthPerSide - 1 } },
    { s: { r: 1, c: colWidthPerSide }, e: { r: 1, c: colWidthPerSide * 2 - 1 } },
  ];
  registerWs['!cols'] = sideHeaders.concat(sideHeaders).map((h) => ({ wch: Math.max(12, h.length + 3) }));
  XLSX.utils.book_append_sheet(wb, registerWs, 'Receipt Register');

  // Sheet 2: Dynamic Fee Head Summary (Cash vs Online)
  const headRows = [
    ['FEE HEAD', 'CASH (INR)', 'ONLINE (INR)', 'COMBINED TOTAL (INR)'],
    ...(report.headSummary || []).map((hs, idx) => [
      hs.head,
      hs.cash,
      hs.online,
      { t: 'n', f: `B${idx + 2}+C${idx + 2}`, v: hs.total },
    ]),
  ];
  const lastHeadRow = Math.max(2, headRows.length);
  headRows.push([
    'TOTAL',
    { t: 'n', f: `SUM(B2:B${lastHeadRow})`, v: report.summaryBanner.cashCollected },
    { t: 'n', f: `SUM(C2:C${lastHeadRow})`, v: report.summaryBanner.onlineCollected },
    { t: 'n', f: `SUM(D2:D${lastHeadRow})`, v: report.summaryBanner.totalCollected },
  ]);
  const headWs = XLSX.utils.aoa_to_sheet(headRows);
  XLSX.utils.book_append_sheet(wb, headWs, 'Head Summary');

  return wb;
}

export function exportEnhancedFeeReportToExcel(report: BuiltReconciliationReport) {
  if (report.reportId === 'monthly-fee-receipt-register') {
    const wb = buildMonthlyReceiptRegisterWorkbook(report);
    const filename = `${report.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${report.session}.xlsx`;
    XLSX.writeFile(wb, filename);
    return;
  }

  const columns: ReportColumn[] = report.headers.map((header, idx) => {
    const lower = header.toLowerCase();
    const isCurrency = isFeeMoneyColumn(header);
    const isCount = isFeeCountColumn(header);
    return {
      id: `col_${idx}`,
      header,
      align: isCurrency || isCount ? 'right' : lower.includes('date') || lower.includes('status') ? 'center' : 'left',
      type: isCurrency ? 'currency' : isCount ? 'number' : 'text',
      aggregation: isCurrency && !/opening|closing|balance|cumulative|running/i.test(header) ? 'sum' : isCount && /^(?:receipt count|receipts|student count|students)$/i.test(header) ? 'count' : 'none',
    };
  });

  const completeness = computeFeeColumnTotals(columns, report.rows);
  const incomplete = !report.rows.length || completeness.invalidValueCount > 0;
  const totalsRow = incomplete ? undefined : buildFeeTotalsById(columns, report.rows);

  const payload: UniversalReportPayload = {
    metadata: {
      title: report.title,
      subtitle: incomplete ? `${report.subtitle} | Review required: no records or incomplete numeric values; totals withheld.` : report.subtitle,
      status: incomplete ? 'Incomplete report' : undefined,
      watermarkText: incomplete ? 'INCOMPLETE REPORT' : undefined,
      category: 'Fee Collection & Audit',
      branchName: report.branchName,
      sessionOrPeriod: report.session,
      generatedDate: report.generatedDate,
      includeQrCode: false,
      kpis: report.kpis.map((k) => ({
        label: k.label,
        value: k.value,
        color: k.tone === 'indigo' ? 'blue' : k.tone,
        rawNumber: typeof k.value === 'number' ? k.value : undefined,
      })),
      signatories: [
        { title: 'Bursar / Cashier', designation: 'Fee Counter' },
        { title: 'Superintendent / Accountant', designation: 'Audit Section' },
        { title: 'Principal / Director', designation: 'Head of Institution' },
      ],
    },
    tableData: { columns, rows: report.rows.map(row => Object.fromEntries(columns.map((col, idx) => [col.id, row[idx] ?? '']))), totalsRow },
    filename: `${report.title}_${report.session}`,
    orientation: 'landscape',
  };
  downloadExcelReport(payload);
}

export async function exportEnhancedFeeReportToPdf(report: BuiltReconciliationReport, branchId?: string) {
  const columns: ReportColumn[] = report.headers.map((header, idx) => {
    const isCurrency = isFeeMoneyColumn(header);
    const isCount = isFeeCountColumn(header);
    return {
      id: `col_${idx}`,
      header,
      align: isCurrency || isCount ? 'right' : 'left',
      type: isCurrency ? 'currency' : isCount ? 'number' : 'text',
      aggregation: isCurrency && !/opening|closing|balance|cumulative|running/i.test(header) ? 'sum' : isCount && /^(?:receipt count|receipts|student count|students)$/i.test(header) ? 'count' : 'none',
    };
  });
  const completeness = computeFeeColumnTotals(columns, report.rows);
  const incomplete = !report.rows.length || completeness.invalidValueCount > 0;
  const totalsRow = incomplete ? undefined : buildFeeTotalsById(columns, report.rows);

  const kpis: ReportKpi[] = report.kpis.map((k) => ({
    label: k.label,
    value: k.value,
    color: k.tone === 'indigo' ? 'blue' : k.tone,
    rawNumber: typeof k.value === 'number' ? k.value : undefined,
  }));

  const payload: UniversalReportPayload = {
    metadata: {
      title: report.title,
      subtitle: incomplete ? `${report.subtitle} | Review required: no records or incomplete numeric values; totals withheld.` : report.subtitle,
      status: incomplete ? 'Incomplete report' : undefined,
      watermarkText: incomplete ? 'INCOMPLETE REPORT' : undefined,
      category: 'Fee Collection & Audit',
      branchName: report.branchName,
      sessionOrPeriod: report.session,
      generatedDate: report.generatedDate,
      includeQrCode: false,
      kpis: incomplete ? [] : kpis,
      signatories: incomplete ? [] : [
        { title: 'Bursar / Cashier', designation: 'Fee Counter' },
        { title: 'Superintendent / Accountant', designation: 'Audit Section' },
        { title: 'Principal / Director', designation: 'Head of Institution' },
      ],
    },
    tableData: { columns, rows: report.rows, totalsRow },
    filename: `${report.title}_${report.session}`,
    orientation: 'landscape',
  };

  try {
    const def = findReportDefinitionByTitle(report.title);
    const templateId = def?.id || 'fee_receipts';
    const template = await getReportTemplate(templateId, branchId || 'global');
    if (template?.pdf) {
      payload.metadata.pdfCustomization = { ...template.pdf };
      if (!incomplete && template.pdf.watermarkText) payload.metadata.watermarkText = template.pdf.watermarkText;
    }
  } catch {
    // Use default institutional PDF template cleanly
  }
  await downloadPdfReport(payload);
}
