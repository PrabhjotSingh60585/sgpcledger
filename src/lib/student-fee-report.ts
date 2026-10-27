import type { Student, StudentReceipt, FeeStructure, FeeDiscount } from '@/lib/types';
import {
  FISCAL_MONTHS,
  calculateStudentFeeSummary,
  resolveStudentFeeStructure,
  type FeeHeadSummary,
} from '@/lib/fee-calculation';

export { FISCAL_MONTHS };

export type FeeReportHead = FeeHeadSummary;

export type StudentFeeReport = {
  heads: FeeReportHead[];
  grossDues: number;
  totalDue: number;
  approvedDiscount: number;
  tuitionDiscount?: number;
  transportDiscount?: number;
  fineAmount: number;
  fineWaived?: boolean;
  effectiveFine: number;
  paidAmount: number;
  totalPaid: number;
  netOutstanding: number;
  totalBalance: number;
  /** Receipts that count toward the paid total (cancelled ones excluded). */
  receipts: StudentReceipt[];
  /** Receipts not yet verified by the accounts desk. */
  pendingReceipts: StudentReceipt[];
  hasFeeStructure: boolean;
  discountLabel?: string;
};

/**
 * Resolve the fee structure that governs a student: their explicit assignment
 * first, then a section match, then a class-level match.
 */
export function resolveFeeStructure(
  student: Student,
  feeStructures: FeeStructure[] = [],
): FeeStructure | undefined {
  return resolveStudentFeeStructure(student, feeStructures);
}

/**
 * Build the full, reconciled fee report for one student.
 * Uses the canonical accounting calculation engine:
 * Net Outstanding = Gross Dues - Approved Discounts + Effective Fines - Paid Amount
 *
 * @param student         the student record
 * @param studentReceipts every receipt in scope (filtered internally by studentId)
 * @param feeStructures   fee structures in scope
 * @param feeDiscounts    discounts in scope
 * @param monthsElapsed   how many fiscal months to bill; defaults to current fiscal month
 */
export function buildStudentFeeReport({
  student,
  studentReceipts = [],
  feeStructures = [],
  feeDiscounts = [],
  monthsElapsed,
}: {
  student: Student;
  studentReceipts?: StudentReceipt[];
  feeStructures?: FeeStructure[];
  feeDiscounts?: FeeDiscount[];
  monthsElapsed?: number;
}): StudentFeeReport {
  if (!student) {
    return {
      heads: [],
      grossDues: 0,
      totalDue: 0,
      approvedDiscount: 0,
      fineAmount: 0,
      effectiveFine: 0,
      paidAmount: 0,
      totalPaid: 0,
      netOutstanding: 0,
      totalBalance: 0,
      receipts: [],
      pendingReceipts: [],
      hasFeeStructure: false,
    };
  }

  const summary = calculateStudentFeeSummary({
    student,
    studentReceipts,
    feeStructures,
    feeDiscounts,
    monthsElapsed,
  });

  return {
    heads: summary.heads,
    grossDues: summary.grossDues,
    totalDue: summary.grossDues,
    approvedDiscount: summary.approvedDiscount,
    tuitionDiscount: summary.tuitionDiscount,
    transportDiscount: summary.transportDiscount,
    fineAmount: summary.fineAmount,
    fineWaived: summary.fineWaived,
    effectiveFine: summary.effectiveFine,
    paidAmount: summary.paidAmount,
    totalPaid: summary.paidAmount,
    netOutstanding: summary.netOutstanding,
    totalBalance: summary.netOutstanding,
    receipts: summary.receipts,
    pendingReceipts: summary.pendingReceipts,
    hasFeeStructure: summary.hasFeeStructure,
    discountLabel: summary.discountLabel,
  };
}
