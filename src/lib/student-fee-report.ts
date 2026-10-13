import type { Student, StudentReceipt, FeeStructure, FeeDiscount } from '@/lib/types';

/**
 * Pure helpers that build an individual student's fee report.
 *
 * These mirror the reconciliation logic used by the cash-desk fee ledger so the
 * number a parent sees in the student portal always agrees with the number the
 * accounts desk sees for the same student.
 */

/** SGPC fiscal months, April → March. */
export const FISCAL_MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December', 'January', 'February', 'March',
] as const;

export type FeeReportHead = {
  headId: string;
  headName: string;
  dueAmount: number;
  paidAmount: number;
  balanceAmount: number;
};

export type StudentFeeReport = {
  heads: FeeReportHead[];
  totalDue: number;
  totalPaid: number;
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
  if (!student || !feeStructures?.length) return undefined;
  if (student.feeStructureId) {
    const assigned = feeStructures.find((fs) => fs.id === student.feeStructureId);
    if (assigned) return assigned;
  }
  return (
    feeStructures.find(
      (fs) =>
        fs.classId === student.classId &&
        (fs.section === student.section || fs.section === 'All' || !fs.section),
    ) || feeStructures.find((fs) => fs.classId === student.classId)
  );
}

/** Cancelled receipts never count toward money paid. */
const isActiveReceipt = (receipt: StudentReceipt) => receipt.status !== 'Cancelled';

/** Sum the paid amount of a receipt, preferring the per-head breakdown. */
function receiptPaidTotal(receipt: StudentReceipt): number {
  const itemSum = (receipt.items || []).reduce(
    (sum, item) => sum + (Number(item.paidAmount) || 0),
    0,
  );
  return itemSum > 0 ? itemSum : Number(receipt.amount) || 0;
}

/** Index a receipt's payments by lower-cased head name for reconciliation. */
function receiptPaymentsByHead(receipt: StudentReceipt): Map<string, number> {
  const map = new Map<string, number>();
  (receipt.items || []).forEach((item) => {
    const paid = Number(item.paidAmount) || 0;
    if (!paid) return;
    const key = (item.headName || '').trim().toLowerCase();
    map.set(key, (map.get(key) || 0) + paid);
  });
  return map;
}
/**
 * Build the full fee report for one student.
 *
 * @param student         the student record
 * @param studentReceipts every receipt in scope (filtered internally by studentId)
 * @param feeStructures   fee structures in scope
 * @param feeDiscounts    discounts in scope, used only for the descriptive label
 * @param monthsElapsed   how many fiscal months to bill; defaults to every month
 *                        up to and including the current one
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
      totalDue: 0,
      totalPaid: 0,
      totalBalance: 0,
      receipts: [],
      pendingReceipts: [],
      hasFeeStructure: false,
    };
  }

  const myReceipts = (studentReceipts || [])
    .filter((receipt) => receipt.studentId === student.id)
    .sort(
      (a, b) =>
        new Date(b.receivedOn || b.transactionDate || 0).getTime() -
        new Date(a.receivedOn || a.transactionDate || 0).getTime(),
    );

  const activeReceipts = myReceipts.filter(isActiveReceipt);
  const pendingReceipts = activeReceipts.filter(
    (receipt) =>
      receipt.onlinePaymentStatus === 'pending_verification' ||
      receipt.source === 'online_upi' ||
      receipt.source === 'parent_portal',
  );

  const structure = resolveFeeStructure(student, feeStructures);
  if (!structure) {
    // No structure configured: still report what has actually been paid so the
    // portal shows a truthful payment history rather than an empty screen.
    return {
      heads: [],
      totalDue: 0,
      totalPaid: activeReceipts.reduce((sum, receipt) => sum + receiptPaidTotal(receipt), 0),
      totalBalance: 0,
      receipts: activeReceipts,
      pendingReceipts,
      hasFeeStructure: false,
    };
  }

  const currentMonthName = new Date().toLocaleString('en-US', { month: 'long' });
  const currentMonthIndex = FISCAL_MONTHS.indexOf(currentMonthName as (typeof FISCAL_MONTHS)[number]);
  const billableMonths =
    typeof monthsElapsed === 'number'
      ? Math.max(0, Math.min(FISCAL_MONTHS.length, monthsElapsed))
      : currentMonthIndex === -1
        ? FISCAL_MONTHS.length
        : currentMonthIndex + 1;
  const billedMonthNames = FISCAL_MONTHS.slice(0, billableMonths);

  // Aggregate what has been paid, per head, across every active receipt.
  const paidByHead = new Map<string, number>();
  activeReceipts.forEach((receipt) => {
    receiptPaymentsByHead(receipt).forEach((amount, headName) => {
      paidByHead.set(headName, (paidByHead.get(headName) || 0) + amount);
    });
  });

  const heads: FeeReportHead[] = structure.heads.map((head) => {
    const dueAmount = billedMonthNames.reduce(
      (sum, month) => sum + (Number(head.monthlyAmounts?.[month]) || 0),
      0,
    );
    const paidAmount = paidByHead.get(head.name.trim().toLowerCase()) || 0;
    return {
      headId: head.id,
      headName: head.name,
      dueAmount,
      paidAmount,
      balanceAmount: Math.max(0, dueAmount - paidAmount),
    };
  });

  // Honour any custom heads attached directly to the student record.
  (student.customFeeHeads || []).forEach((head) => {
    const paidAmount = paidByHead.get((head.headName || '').trim().toLowerCase()) || 0;
    const dueAmount = Number(head.amount) || 0;
    heads.push({
      headId: head.headId,
      headName: head.headName,
      dueAmount,
      paidAmount,
      balanceAmount: Math.max(0, dueAmount - paidAmount),
    });
  });

  let discountLabel: string | undefined;
  if (student.discountName) {
    discountLabel = student.discountName;
  } else if (student.discountId) {
    discountLabel = feeDiscounts.find((discount) => discount.id === student.discountId)?.name;
  }

  const totalDue = heads.reduce((sum, head) => sum + head.dueAmount, 0);
  const totalPaid = heads.reduce((sum, head) => sum + head.paidAmount, 0);

  return {
    heads,
    totalDue,
    totalPaid,
    totalBalance: Math.max(0, totalDue - totalPaid),
    receipts: activeReceipts,
    pendingReceipts,
    hasFeeStructure: true,
    discountLabel,
  };
}

