/**
 * SGPC Ledger — Salary Desk 3.0 Payroll Automation Engine
 * 
 * Inspired by Zoho Payroll India enterprise standards:
 * - Guided Payroll Run Wizard (Attendance -> Validation -> Calculation -> Audit -> Payment)
 * - Pre-Payroll Validation Engine (Missing punches, LWP, bank detail audits, budget overruns)
 * - Pay Groups (Teaching, Non-Teaching, Contractual, Support Staff)
 * - Salary Revision History & Arrears Calculation
 * - Staff Reimbursement Claims & Loan/Advance Recovery
 * - Salary Hold & Partial Release
 * - Full & Final Settlement (F&F)
 * - Double-Entry Payroll-to-Accounting Journal Generator
 */

import { AccountingJournalLine } from '../accounting-integration';

export type PayGroup = 'all' | 'teaching' | 'non_teaching' | 'contractual' | 'support_staff';

export type PayrollRunStatus = 
  | 'DRAFT'
  | 'ATTENDANCE_SYNCED'
  | 'CALCULATED'
  | 'AUDIT_PENDING'
  | 'APPROVED'
  | 'POSTED'
  | 'DISBURSED';

export type PayrollRunType = 
  | 'REGULAR_MONTHLY'
  | 'OFF_CYCLE_ARREARS'
  | 'OFF_CYCLE_BONUS'
  | 'FINAL_SETTLEMENT';

export interface PrePayrollValidationItem {
  id: string;
  employeeId: string;
  employeeName: string;
  category: 'ATTENDANCE' | 'SALARY_STRUCTURE' | 'BANK_DETAILS' | 'LOAN_ADVANCE' | 'BUDGET_OVERRUN' | 'PENDING_LEAVE' | 'DUPLICATE_SALARY' | 'NEGATIVE_NET';
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  message: string;
  suggestedFix: string;
}

export interface PayrollRunRecord {
  id: string;
  branchId: string;
  month: number;
  year: number;
  monthName: string;
  payGroup: PayGroup;
  runType: PayrollRunType;
  status: PayrollRunStatus;
  employeeCount: number;
  grossTotal: number;
  totalDeductions: number;
  netPayable: number;
  holdCount: number;
  holdAmount: number;
  validations: PrePayrollValidationItem[];
  budgetComparison: {
    allocatedMonthlyBudget: number;
    actualSalaryBill: number;
    variance: number;
    isOverBudget: boolean;
  };
  accountingJournalId?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface SalaryRevisionRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  payGroup: PayGroup;
  effectiveDate: string;
  previousGross: number;
  revisedGross: number;
  incrementPercentage: number;
  arrearsAmount: number;
  reason: string;
  approvedBy: string;
  createdAt: string;
}

export interface StaffReimbursementClaim {
  id: string;
  employeeId: string;
  employeeName: string;
  category: 'TRAVEL' | 'STATIONERY' | 'MEDICAL' | 'EXAM_EXPENSE' | 'OTHER';
  amount: number;
  claimDate: string;
  billRef: string;
  description: string;
  status: 'PENDING' | 'APPROVED' | 'INCLUDED_IN_PAYROLL' | 'REJECTED';
  approvedBy?: string;
  payrollCycle?: string;
}

export interface SalaryHoldRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  month: number;
  year: number;
  holdAmount: number;
  reason: string;
  authorizedBy: string;
  isReleased: boolean;
  releasedAt?: string;
  releasedBy?: string;
  releaseRemarks?: string;
}

export interface FinalSettlementRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  resignationDate: string;
  lastWorkingDay: string;
  gratuityAmount: number;
  leaveEncashmentDays: number;
  leaveEncashmentAmount: number;
  unsettledAdvances: number;
  noticePeriodPay: number;
  netSettlementPayable: number;
  status: 'DRAFT' | 'APPROVED' | 'DISBURSED';
  settledAt?: string;
}

// Storage keys
const STORAGE_PAYROLL_RUNS = 'sgpc_payroll_runs_v3';
const STORAGE_REVISIONS = 'sgpc_salary_revisions_v3';
const STORAGE_CLAIMS = 'sgpc_staff_reimbursements_v3';
const STORAGE_HOLDS = 'sgpc_salary_holds_v3';
const STORAGE_SETTLEMENTS = 'sgpc_final_settlements_v3';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Pre-Payroll Validation Engine
 * Scans employee records for missing punches, LWP anomalies, bank detail gaps,
 * advance recovery installments, and budget thresholds.
 */
export function runPrePayrollValidation(params: {
  month: number;
  year: number;
  employees: any[];
  attendanceLogs?: any[];
  salaries?: any[];
  advances?: any[];
  approvedBudgetMonthly?: number;
  /** Per-employee attendance verification derived from salary drafts. */
  attendanceStatuses?: Array<{ employeeId: string; employeeName?: string; verified: boolean; missing: boolean }>;
  /** Employees with leave requests still awaiting approval. */
  pendingLeaveEmployees?: Array<{ employeeId: string; employeeName?: string }>;
  /** Employees whose draft diverges from the approved salary structure. */
  structureMismatches?: Array<{ employeeId: string; employeeName?: string; message?: string }>;
  /** Employees with more than one salary record for the same period. */
  duplicateSalaryEmployeeIds?: string[];
  /** Employees whose computed net payable is below zero. */
  negativeNetEmployeeIds?: string[];
}): PrePayrollValidationItem[] {
  const {
    employees = [],
    salaries = [],
    advances = [],
    approvedBudgetMonthly = 450000,
    attendanceStatuses = [],
    pendingLeaveEmployees = [],
    structureMismatches = [],
    duplicateSalaryEmployeeIds = [],
    negativeNetEmployeeIds = [],
  } = params;

  const issues: PrePayrollValidationItem[] = [];

  // 0. Attendance must be verified and locked before payroll preparation.
  attendanceStatuses.forEach((row) => {
    if (row.missing) {
      issues.push({
        id: `VAL-ATT-MISSING-${row.employeeId}`,
        employeeId: row.employeeId,
        employeeName: row.employeeName || 'Staff Member',
        category: 'ATTENDANCE',
        severity: 'CRITICAL',
        message: 'Attendance has not been saved for this salary period.',
        suggestedFix: 'Save and verify the attendance matrix before preparing salary.',
      });
    } else if (!row.verified) {
      issues.push({
        id: `VAL-ATT-UNVERIFIED-${row.employeeId}`,
        employeeId: row.employeeId,
        employeeName: row.employeeName || 'Staff Member',
        category: 'ATTENDANCE',
        severity: 'CRITICAL',
        message: 'Attendance is saved but not verified and locked.',
        suggestedFix: 'Verify attendance in the matrix, then send it to the salary calculator.',
      });
    }
  });

  // 0b. One salary record per employee and period.
  duplicateSalaryEmployeeIds.forEach((employeeId) => {
    issues.push({
      id: `VAL-DUP-SALARY-${employeeId}`,
      employeeId,
      employeeName: employees.find((emp) => (emp.id || emp.uid) === employeeId)?.name || 'Staff Member',
      category: 'DUPLICATE_SALARY',
      severity: 'CRITICAL',
      message: 'More than one salary record exists for this employee and period.',
      suggestedFix: 'Remove the duplicate draft before processing payroll.',
    });
  });

  // 0c. Negative net salary must never reach approval.
  negativeNetEmployeeIds.forEach((employeeId) => {
    issues.push({
      id: `VAL-NEG-NET-${employeeId}`,
      employeeId,
      employeeName: employees.find((emp) => (emp.id || emp.uid) === employeeId)?.name || 'Staff Member',
      category: 'NEGATIVE_NET',
      severity: 'CRITICAL',
      message: 'Net payable salary is below zero.',
      suggestedFix: 'Review recoveries, deductions and attendance before approval.',
    });
  });

  // 0d. Salary must not diverge from the approved structure.
  structureMismatches.forEach((row) => {
    issues.push({
      id: `VAL-STRUCT-${row.employeeId}`,
      employeeId: row.employeeId,
      employeeName: row.employeeName || 'Staff Member',
      category: 'SALARY_STRUCTURE',
      severity: 'CRITICAL',
      message: row.message || 'Draft salary does not match the approved salary structure.',
      suggestedFix: 'Reapply the approved structure or record an authorized revision.',
    });
  });

  // 0e. Unapproved leave holds the affected salary.
  pendingLeaveEmployees.forEach((row) => {
    issues.push({
      id: `VAL-LEAVE-${row.employeeId}`,
      employeeId: row.employeeId,
      employeeName: row.employeeName || 'Staff Member',
      category: 'PENDING_LEAVE',
      severity: 'WARNING',
      message: 'Leave request is still awaiting approval. Salary is held for review.',
      suggestedFix: 'Approve or reject the leave request before finalizing payroll.',
    });
  });

  // 1. Missing Bank Details Check
  employees.forEach((emp: any) => {
    const hasAccount = emp.bankAccountNumber || emp.bankAccount || emp.accountNumber;
    const hasIfsc = emp.ifscCode || emp.bankIfsc;

    if (!hasAccount || !hasIfsc) {
      issues.push({
        id: `VAL-BANK-${emp.id || emp.uid}`,
        employeeId: emp.id || emp.uid,
        employeeName: emp.name || emp.displayName || 'Staff Member',
        category: 'BANK_DETAILS',
        severity: 'CRITICAL',
        message: `Missing Bank Account or IFSC code. Direct bank NEFT will fail.`,
        suggestedFix: 'Update bank particulars in Staff Dossier before payroll disbursement.',
      });
    }
  });

  // 2. Unsettled Advance & Recovery Audit
  const staffWithAdvances = advances.filter((adv: any) => {
    const isSettled = adv.status === 'SETTLED' || adv.status === 'RECOVERED';
    return !isSettled && (Number(adv.balanceAmount || adv.amount) > 0);
  });

  staffWithAdvances.forEach((adv: any) => {
    issues.push({
      id: `VAL-ADV-${adv.id}`,
      employeeId: adv.staffId || adv.employeeId || 'STAFF',
      employeeName: adv.staffName || adv.employeeName || 'Staff Member',
      category: 'LOAN_ADVANCE',
      severity: 'WARNING',
      message: `Active advance balance of ₹${Number(adv.balanceAmount || adv.amount).toLocaleString('en-IN')}. Verify monthly recovery deduction.`,
      suggestedFix: 'Ensure monthly EMI deduction is included in salary deduction schedule.',
    });
  });

  // 3. Salary vs Budget Overrun Audit
  const totalSalariesGross = salaries.reduce((s: number, sal: any) => s + (Number(sal.grossSalary || sal.totalEarnings || sal.amount) || 0), 0);
  if (approvedBudgetMonthly > 0 && totalSalariesGross > approvedBudgetMonthly) {
    const variance = totalSalariesGross - approvedBudgetMonthly;
    issues.push({
      id: `VAL-BUDGET-OVERRUN`,
      employeeId: 'ALL',
      employeeName: 'Consolidated Staff',
      category: 'BUDGET_OVERRUN',
      severity: 'WARNING',
      message: `Total salary bill of ₹${totalSalariesGross.toLocaleString('en-IN')} exceeds monthly approved budget of ₹${approvedBudgetMonthly.toLocaleString('en-IN')} by ₹${variance.toLocaleString('en-IN')}.`,
      suggestedFix: 'Requires Secretary Education / Head Office budget reallocation approval.',
    });
  }

  return issues;
}

/**
 * Generate Double-Entry Accounting Journal for Approved Payroll
 * Debits Salary Expense, Credits Statutory Payables & Net Salary Payable.
 */
export function generateSalaryJournalLines(summary: {
  grossTotal: number;
  netPayable: number;
  pfEmployee?: number;
  pfEmployer?: number;
  esiEmployee?: number;
  esiEmployer?: number;
  tds?: number;
  advanceRecovered?: number;
}): AccountingJournalLine[] {
  const gross = Number(summary.grossTotal) || 0;
  const net = Number(summary.netPayable) || 0;
  const pfEmp = Number(summary.pfEmployee) || 0;
  const esiEmp = Number(summary.esiEmployee) || 0;
  const tdsAmt = Number(summary.tds) || 0;
  const advRec = Number(summary.advanceRecovered) || 0;

  const lines: AccountingJournalLine[] = [
    // 1. Debit: Staff Salary & Allowances Expense
    {
      accountId: 'ACC-EXP-SALARY',
      debit: gross,
      credit: 0,
      narration: 'Gross staff salary and institutional allowances accrued',
    },
    // 2. Credit: Net Salary Payable (Bank Disbursable)
    {
      accountId: 'ACC-PAYABLE-SALARY',
      debit: 0,
      credit: net,
      narration: 'Net salary payable to staff bank accounts',
    },
  ];

  // 3. Credit: PF Employee Contribution Payable
  if (pfEmp > 0) {
    lines.push({
      accountId: 'ACC-PAYABLE-EPF',
      debit: 0,
      credit: pfEmp,
      narration: 'Statutory EPF employee deduction payable to EPFO',
    });
  }

  // 4. Credit: ESI Employee Contribution Payable
  if (esiEmp > 0) {
    lines.push({
      accountId: 'ACC-PAYABLE-ESI',
      debit: 0,
      credit: esiEmp,
      narration: 'Statutory ESI employee deduction payable to ESIC',
    });
  }

  // 5. Credit: TDS Deducted at Source Payable
  if (tdsAmt > 0) {
    lines.push({
      accountId: 'ACC-PAYABLE-TDS',
      debit: 0,
      credit: tdsAmt,
      narration: 'TDS income tax deduction payable to Central Govt',
    });
  }

  // 6. Credit: Staff Advances Recovered
  if (advRec > 0) {
    lines.push({
      accountId: 'ACC-ASSET-ADVANCES',
      debit: 0,
      credit: advRec,
      narration: 'Recovery of outstanding staff festival / emergency advances',
    });
  }

  return lines;
}

/**
 * Remove only unequivocally flagged demo/fixture rows from older browser data.
 * Genuine institutional records are never inferred to be demos from names,
 * amounts, dates or ordinary REV-/CLM- identifiers.
 */
function isExplicitPayrollDemoRecord(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  const origin = String(row.source ?? row.dataSource ?? row.provenance ?? '').trim().toLowerCase();
  const id = String(row.id ?? '').trim();
  return (
    row.isDemo === true ||
    row.demo === true ||
    row.isSample === true ||
    row.isTestData === true ||
    ['demo', 'sample', 'mock', 'fixture'].includes(origin) ||
    /^(?:demo|sample|mock|fixture)[-_]/i.test(id) ||
    /^(?:rev|clm)[-_](?:demo|sample|mock|fixture)(?:[-_]|$)/i.test(id)
  );
}

function getStoredPayrollRecordsWithoutDemos<T>(storageKey: string): T[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  const genuineRecords = parsed.filter(row => !isExplicitPayrollDemoRecord(row)) as T[];
  if (genuineRecords.length !== parsed.length) {
    localStorage.setItem(storageKey, JSON.stringify(genuineRecords));
  }
  return genuineRecords;
}

/**
 * Storage Helpers — Only Genuine Institutional Records (No Demo Data)
 */
export function getStoredPayrollRuns(): PayrollRunRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_PAYROLL_RUNS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredPayrollRuns(runs: PayrollRunRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PAYROLL_RUNS, JSON.stringify(runs));
    window.dispatchEvent(new CustomEvent('sgpc:payroll-runs-updated', { detail: runs }));
  } catch (err) {
    console.error('Failed to save payroll runs:', err);
  }
}

export function getStoredSalaryRevisions(): SalaryRevisionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    return getStoredPayrollRecordsWithoutDemos<SalaryRevisionRecord>(STORAGE_REVISIONS);
  } catch {
    return [];
  }
}

export function saveStoredSalaryRevisions(revisions: SalaryRevisionRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_REVISIONS, JSON.stringify(revisions));
    window.dispatchEvent(new CustomEvent('sgpc:salary-revisions-updated', { detail: revisions }));
  } catch (err) {
    console.error('Failed to save salary revisions:', err);
  }
}

export function getStoredStaffClaims(): StaffReimbursementClaim[] {
  if (typeof window === 'undefined') return [];
  try {
    return getStoredPayrollRecordsWithoutDemos<StaffReimbursementClaim>(STORAGE_CLAIMS);
  } catch {
    return [];
  }
}

export function saveStoredStaffClaims(claims: StaffReimbursementClaim[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_CLAIMS, JSON.stringify(claims));
    window.dispatchEvent(new CustomEvent('sgpc:staff-claims-updated', { detail: claims }));
  } catch (err) {
    console.error('Failed to save claims:', err);
  }
}

export function getStoredSalaryHolds(): SalaryHoldRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_HOLDS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveStoredSalaryHolds(holds: SalaryHoldRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_HOLDS, JSON.stringify(holds));
    window.dispatchEvent(new CustomEvent('sgpc:salary-holds-updated', { detail: holds }));
  } catch (err) {
    console.error('Failed to save salary holds:', err);
  }
}

export function getStoredFinalSettlements(): FinalSettlementRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_SETTLEMENTS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveStoredFinalSettlements(settlements: FinalSettlementRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_SETTLEMENTS, JSON.stringify(settlements));
    window.dispatchEvent(new CustomEvent('sgpc:final-settlements-updated', { detail: settlements }));
  } catch (err) {
    console.error('Failed to save final settlements:', err);
  }
}
