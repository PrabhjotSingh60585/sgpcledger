/**
 * SGPC Ledger — Unified Fee & Concession Accounting Engine
 *
 * Implements strict accounting fee calculations across:
 * - Student / Parent Portal
 * - Cash-Desk Fee Receipts & Ledgers
 * - S.G.P.C. 16-Column Session Reports
 * - General Ledger Posting
 *
 * Formula:
 * Net Outstanding = Gross Dues - Approved Discounts + Effective Fines - Verified Paid
 */

import type { Student, StudentReceipt, FeeStructure, FeeDiscount, ClassFee } from '@/lib/types';

export const FISCAL_MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December', 'January', 'February', 'March',
] as const;

export type FiscalMonth = (typeof FISCAL_MONTHS)[number];

export type AdmissionMonthBillingWindow = {
  startMonthIndex: number;
  adjustmentMonthIndex: number | null;
};

export function getStudentFeeStructureStartMonthIndex(student: Pick<Student, 'feeStructureStartMonth'>): number {
  const index = FISCAL_MONTHS.indexOf(student.feeStructureStartMonth as FiscalMonth);
  return index >= 0 ? index : 0;
}

export function getAdmissionMonthBillingWindow(
  admissionDate: string | undefined,
  asOfDate: Date = new Date(),
): AdmissionMonthBillingWindow {
  if (!admissionDate) return { startMonthIndex: 0, adjustmentMonthIndex: null };
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(admissionDate);
  if (!parsed) return { startMonthIndex: 0, adjustmentMonthIndex: null };

  const admissionYear = Number(parsed[1]);
  const admissionMonth = Number(parsed[2]);
  const admissionDay = Number(parsed[3]);
  const date = new Date(admissionYear, admissionMonth - 1, admissionDay);
  if (
    !Number.isFinite(date.getTime()) ||
    date.getFullYear() !== admissionYear ||
    date.getMonth() !== admissionMonth - 1 ||
    date.getDate() !== admissionDay
  ) {
    return { startMonthIndex: 0, adjustmentMonthIndex: null };
  }

  const admissionFiscalYear = admissionMonth >= 4 ? admissionYear : admissionYear - 1;
  const currentFiscalYear = asOfDate.getMonth() >= 3 ? asOfDate.getFullYear() : asOfDate.getFullYear() - 1;
  if (admissionFiscalYear < currentFiscalYear) return { startMonthIndex: 0, adjustmentMonthIndex: null };
  if (admissionFiscalYear > currentFiscalYear) return { startMonthIndex: FISCAL_MONTHS.length, adjustmentMonthIndex: null };

  const monthIndex = admissionMonth >= 4 ? admissionMonth - 4 : admissionMonth + 8;
  return { startMonthIndex: monthIndex, adjustmentMonthIndex: monthIndex };
}

export function getAdmissionMonthFeePercent(student: Student): number {
  const value = Number(student.admissionMonthFeePercent);
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 100;
}

export function getAdmissionAdjustedMonthlyFee(
  amount: number,
  monthIndex: number,
  adjustmentMonthIndex: number | null,
  admissionMonthFeePercent: number,
): number {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (adjustmentMonthIndex !== null && monthIndex === adjustmentMonthIndex) {
    return Math.round(safeAmount * Math.min(100, Math.max(0, admissionMonthFeePercent)) / 100);
  }
  return safeAmount;
}

export type FeeHeadSummary = {
  headId: string;
  headName: string;
  dueAmount: number;
  paidAmount: number;
  balanceAmount: number;
  isTransport?: boolean;
};

export type StudentFeeAccountingSummary = {
  studentId: string;
  studentName: string;
  classId: string;
  section?: string;
  admissionNo?: string;
  heads: FeeHeadSummary[];
  grossDues: number;
  tuitionDiscount: number;
  transportDiscount: number;
  approvedDiscount: number;
  fineAmount: number;
  fineWaived: boolean;
  fineWaiverReason?: string;
  effectiveFine: number;
  paidAmount: number;
  netOutstanding: number;
  discountLabel?: string;
  hasFeeStructure: boolean;
  receipts: StudentReceipt[];
  pendingReceipts: StudentReceipt[];
};

export type ClassFeeAccountingSummary = {
  classId: string;
  className: string;
  section: string;
  studentCount: number;
  grossDues: number;
  approvedDiscounts: number;
  finesApplied: number;
  feeCollected: number;
  netOutstanding: number;
  perStudentAverageRate: number;
  collectionRatePercent: number;
};

/**
 * Filter receipts that count toward official paid totals.
 * Only realized collections reduce dues; pending instruments remain in receipt history.
 */
export function isCountableReceipt(receipt: StudentReceipt): boolean {
  if (!receipt) return false;
  const status = String(receipt.status || '').trim().toLowerCase();
  const onlineStatus = String(receipt.onlinePaymentStatus || '').trim().toLowerCase();
  return !['cancelled', 'rejected'].includes(status) && !['cancelled', 'rejected'].includes(onlineStatus);
}

/** A verified receipt's recorded paid amount is authoritative; a head split is not a second receipt. */
export function getFeeReceiptAmount(receipt: Pick<StudentReceipt, 'amount' | 'amountPaid'>): number {
  const raw = receipt.amountPaid ?? receipt.amount;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return raw;
}

/** Financial realization is distinct from retaining a record in audit registers. */
export function isRealizedFeeReceipt(receipt: StudentReceipt): boolean {
  if (!receipt) return false;
  const statusStr = String(receipt.status || '').trim().toLowerCase();
  if (['pending', 'cancelled', 'rejected', 'failed', 'expired', 'deleted', 'void', 'reversed', 'refunded'].includes(statusStr)) return false;
  const onlineStatusStr = String(receipt.onlinePaymentStatus || '').trim().toLowerCase();
  if (onlineStatusStr && onlineStatusStr !== 'verified') return false;
  if (['online_upi', 'parent_portal'].includes(String(receipt.source || '').toLowerCase()) && onlineStatusStr !== 'verified') return false;
  if (/cheque|\bdd\b|draft/i.test(String(receipt.mode || receipt.paymentMode || '')) && String(receipt.chequeStatus || '').trim().toLowerCase() !== 'cleared') return false;
  if (getFeeReceiptAmount(receipt) <= 0) return false;
  return true;
}

/**
 * Resolve the applicable FeeStructure for a student.
 */
export function resolveStudentFeeStructure(
  student: Student,
  feeStructures: FeeStructure[] = []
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
        (fs.section === student.section || fs.section === 'All' || !fs.section)
    ) || feeStructures.find((fs) => fs.classId === student.classId)
  );
}

/**
 * Calculate the complete, mathematically reconciled fee accounting summary
 * for an individual student.
 */
export function calculateStudentFeeSummary({
  student,
  studentReceipts = [],
  feeStructures = [],
  feeDiscounts = [],
  monthsElapsed,
  asOfDate,
}: {
  student: Student;
  studentReceipts?: StudentReceipt[];
  feeStructures?: FeeStructure[];
  feeDiscounts?: FeeDiscount[];
  monthsElapsed?: number;
  asOfDate?: Date;
}): StudentFeeAccountingSummary {
  if (!student) {
    return {
      studentId: '',
      studentName: '',
      classId: '',
      heads: [],
      grossDues: 0,
      tuitionDiscount: 0,
      transportDiscount: 0,
      approvedDiscount: 0,
      fineAmount: 0,
      fineWaived: false,
      effectiveFine: 0,
      paidAmount: 0,
      netOutstanding: 0,
      hasFeeStructure: false,
      receipts: [],
      pendingReceipts: [],
    };
  }

  // 1. Gather all countable receipts for this student
  const myReceipts = (studentReceipts || [])
    .filter((r) => r.studentId === student.id)
    .sort(
      (a, b) =>
        new Date(b.receivedOn || b.transactionDate || 0).getTime() -
        new Date(a.receivedOn || a.transactionDate || 0).getTime()
    );

  const activeReceipts = myReceipts.filter(isRealizedFeeReceipt);
  const pendingReceipts = myReceipts.filter(
    (r) =>
      r.onlinePaymentStatus === 'pending_verification' ||
      (String(r.mode || '').toLowerCase() === 'cheque' && String(r.chequeStatus || '').toLowerCase() === 'pending clearance')
  );

  // 2. Index payments by fee head name
  const paidByHead = new Map<string, number>();
  activeReceipts.forEach((receipt) => {
    (receipt.items || []).forEach((item) => {
      const paid = Number(item.paidAmount) || 0;
      if (paid > 0) {
        const key = (item.headName || '').trim().toLowerCase();
        paidByHead.set(key, (paidByHead.get(key) || 0) + paid);
      }
    });
  });

  const structure = resolveStudentFeeStructure(student, feeStructures);

  // 3. Determine billable fiscal months
  const referenceDate = asOfDate || new Date();
  const calendarMonthIndex = referenceDate.getMonth();
  const currentMonthIndex = calendarMonthIndex >= 3 ? calendarMonthIndex - 3 : calendarMonthIndex + 9;
  const billableMonthsCount =
    typeof monthsElapsed === 'number'
      ? Math.max(0, Math.min(FISCAL_MONTHS.length, monthsElapsed))
      : currentMonthIndex + 1;
  const admissionWindow = getAdmissionMonthBillingWindow(student.admissionDate, asOfDate);
  const feeStartMonthIndex = Math.max(admissionWindow.startMonthIndex, getStudentFeeStructureStartMonthIndex(student));
  const admissionMonthFeePercent = getAdmissionMonthFeePercent(student);
  const billedMonthNames = FISCAL_MONTHS.slice(feeStartMonthIndex, billableMonthsCount);

  const heads: FeeHeadSummary[] = [];

  // 4. Calculate dues from structured fee heads
  if (structure?.heads?.length) {
    structure.heads.forEach((head) => {
      const dueAmount = billedMonthNames.reduce((sum, month) => {
        const monthIndex = FISCAL_MONTHS.indexOf(month);
        const monthlyAmounts = structure.heads.map(item => ({
          head: item,
          amount: getAdmissionAdjustedMonthlyFee(
            Number(item.monthlyAmounts?.[month]) || 0,
            monthIndex,
            admissionWindow.adjustmentMonthIndex,
            admissionMonthFeePercent,
          ),
        }));
        const defaultTotal = monthlyAmounts.reduce((total, item) => total + item.amount, 0);
        const override = student.monthlyFeeOverrides?.[month];
        if (override === undefined || defaultTotal <= 0) {
          return sum + (monthlyAmounts.find(item => item.head.id === head.id)?.amount || 0);
        }
        const target = Math.max(0, Number(override) || 0);
        let allocated = 0;
        const allocations = monthlyAmounts.map((item, index) => {
          const amount = index === monthlyAmounts.length - 1
            ? target - allocated
            : Math.round(target * item.amount / defaultTotal);
          allocated += amount;
          return { id: item.head.id, amount };
        });
        return sum + (allocations.find(item => item.id === head.id)?.amount || 0);
      }, 0);
      const paidAmount = paidByHead.get(head.name.trim().toLowerCase()) || 0;
      heads.push({
        headId: head.id,
        headName: head.name,
        dueAmount,
        paidAmount,
        balanceAmount: Math.max(0, dueAmount - paidAmount),
        isTransport: false,
      });
    });
  }

  // 5. Add custom fee heads attached to student record
  (billableMonthsCount > feeStartMonthIndex ? student.customFeeHeads || [] : []).forEach((customHead) => {
    const dueAmount = Number(customHead.amount) || 0;
    const paidAmount = paidByHead.get((customHead.headName || '').trim().toLowerCase()) || 0;
    heads.push({
      headId: customHead.headId,
      headName: customHead.headName,
      dueAmount,
      paidAmount,
      balanceAmount: Math.max(0, dueAmount - paidAmount),
      isTransport: false,
    });
  });

  // 6. Add transport fare if student is enrolled in transport
  if (student.transportEnrolled && Number(student.transportFare || 0) > 0) {
    const transportMonthlyRate = Number(student.transportFare) || 0;
    const transportDue = billedMonthNames.reduce(
      (sum, month) => sum + getAdmissionAdjustedMonthlyFee(
        student.monthlyTransportFareOverrides?.[month] !== undefined
          ? Math.max(0, Number(student.monthlyTransportFareOverrides[month]) || 0)
          : transportMonthlyRate,
        FISCAL_MONTHS.indexOf(month),
        admissionWindow.adjustmentMonthIndex,
        admissionMonthFeePercent,
      ),
      0,
    );
    const transportPaid = paidByHead.get('transport') || paidByHead.get('bus fee') || 0;
    heads.push({
      headId: 'head-transport',
      headName: 'Transport Fee',
      dueAmount: transportDue,
      paidAmount: transportPaid,
      balanceAmount: Math.max(0, transportDue - transportPaid),
      isTransport: true,
    });
  }

  // 7. Calculate gross dues
  const grossDues = heads.reduce((sum, h) => sum + h.dueAmount, 0);

  // 8. Calculate Tuition-Only Discount
  // Rule: Discounts / Concessions apply ONLY on Tuition Fee head
  let tuitionDiscount = 0;
  let discountLabel: string | undefined;

  // Resolve discount definition
  let resolvedDiscount: FeeDiscount | undefined;
  if (student.discountId) {
    resolvedDiscount = feeDiscounts.find((d) => d.id === student.discountId && d.isActive !== false);
  }

  // Find pure tuition head dues (matching tuition fee)
  // If no head explicitly matches 'tuition', fallback to general non-transport fee base
  const tuitionHead = heads.find(
    (h) => !h.isTransport && /tuition/i.test(h.headName || '')
  );
  const tuitionBaseGross = tuitionHead
    ? tuitionHead.dueAmount
    : heads.filter((h) => !h.isTransport).reduce((sum, h) => sum + h.dueAmount, 0);

  if (resolvedDiscount) {
    discountLabel = resolvedDiscount.name;
    if (resolvedDiscount.discountType === 'Percentage') {
      tuitionDiscount = Math.round(tuitionBaseGross * (Number(resolvedDiscount.value) / 100));
    } else {
      tuitionDiscount = Math.min(tuitionBaseGross, Number(resolvedDiscount.value) || 0);
    }
  } else if (student.discountValue && Number(student.discountValue) > 0) {
    discountLabel = student.discountName || 'Special Concession';
    if (student.discountType === 'Percentage') {
      tuitionDiscount = Math.round(tuitionBaseGross * (Number(student.discountValue) / 100));
    } else {
      tuitionDiscount = Math.min(tuitionBaseGross, Number(student.discountValue) || 0);
    }
  }

  // 9. Calculate Transport Concession
  let transportDiscount = 0;
  const transportHead = heads.find((h) => h.isTransport);
  if (transportHead && transportHead.dueAmount > 0) {
    if (student.transportDiscountType === 'Percentage' && Number(student.transportDiscountValue) > 0) {
      transportDiscount = Math.round(transportHead.dueAmount * (Number(student.transportDiscountValue) / 100));
    } else if (student.transportDiscountType === 'Fixed' && Number(student.transportDiscountValue) > 0) {
      transportDiscount = Math.min(transportHead.dueAmount, Number(student.transportDiscountValue) || 0);
    }
  }

  const approvedDiscount = tuitionDiscount + transportDiscount;

  // 10. Calculate Applied Fines
  const rawFine = Number((student as any).fineAmount || (student as any).lateFine || 0);
  const fineWaived = Boolean((student as any).fineWaived);
  const fineWaiverReason = (student as any).fineWaiverReason || '';
  const effectiveFine = fineWaived ? 0 : Math.max(0, rawFine);

  // 11. Calculate Total Paid
  const paidAmount = activeReceipts.reduce((sum, receipt) => sum + getFeeReceiptAmount(receipt), 0);

  // 12. Net Outstanding calculation:
  // Net Outstanding = Gross Dues - Approved Discount + Effective Fine - Paid Amount
  const netOutstanding = Math.max(0, grossDues - approvedDiscount + effectiveFine - paidAmount);

  return {
    studentId: student.id,
    studentName: student.name || 'Unnamed Student',
    classId: student.classId,
    section: student.section,
    admissionNo: student.admissionNo,
    heads,
    grossDues,
    tuitionDiscount,
    transportDiscount,
    approvedDiscount,
    fineAmount: rawFine,
    fineWaived,
    fineWaiverReason,
    effectiveFine,
    paidAmount,
    netOutstanding,
    discountLabel,
    hasFeeStructure: Boolean(structure || heads.length > 0),
    receipts: activeReceipts,
    pendingReceipts,
  };
}

/**
 * Calculate aggregate class fee statistics incorporating real student concessions,
 * fines, and receipts.
 */
export function calculateClassFeeSummary({
  classId,
  className,
  section,
  students = [],
  studentReceipts = [],
  feeStructures = [],
  feeDiscounts = [],
  monthsElapsed,
}: {
  classId: string;
  className: string;
  section: string;
  students: Student[];
  studentReceipts: StudentReceipt[];
  feeStructures: FeeStructure[];
  feeDiscounts: FeeDiscount[];
  monthsElapsed?: number;
}): ClassFeeAccountingSummary {
  const classStudents = students.filter(
    (s) => s.classId === classId && (!section || s.section === section || section === 'All')
  );

  let grossDues = 0;
  let approvedDiscounts = 0;
  let finesApplied = 0;
  let feeCollected = 0;
  let netOutstanding = 0;

  classStudents.forEach((student) => {
    const summary = calculateStudentFeeSummary({
      student,
      studentReceipts,
      feeStructures,
      feeDiscounts,
      monthsElapsed,
    });
    grossDues += summary.grossDues;
    approvedDiscounts += summary.approvedDiscount;
    finesApplied += summary.effectiveFine;
    feeCollected += summary.paidAmount;
    netOutstanding += summary.netOutstanding;
  });

  const studentCount = classStudents.length;
  const perStudentAverageRate = studentCount > 0 ? Math.round(grossDues / studentCount) : 0;
  const collectibleTarget = grossDues - approvedDiscounts + finesApplied;
  const collectionRatePercent =
    collectibleTarget > 0 ? Math.round((feeCollected / collectibleTarget) * 100) : 0;

  return {
    classId,
    className,
    section,
    studentCount,
    grossDues,
    approvedDiscounts,
    finesApplied,
    feeCollected,
    netOutstanding,
    perStudentAverageRate,
    collectionRatePercent,
  };
}

/**
 * Resolved money position for one student, used by the reports, the dashboard
 * and the analytics layer so all three can never disagree.
 *
 * Demand = gross dues − approved concession + effective fine.
 * Students without an assigned fee structure keep their class-fee schedule as
 * the tuition base; transport and custom heads are added on top of it.
 */
export type StudentFeePosition = {
  summary: StudentFeeAccountingSummary;
  grossDues: number;
  concession: number;
  demand: number;
  paid: number;
  outstanding: number;
};

export function resolveStudentFeePosition({
  student,
  studentReceipts = [],
  classFees = [],
  feeStructures = [],
  feeDiscounts = [],
  monthsElapsed,
  asOfDate,
}: {
  student: Student;
  studentReceipts?: StudentReceipt[];
  classFees?: ClassFee[];
  feeStructures?: FeeStructure[];
  feeDiscounts?: FeeDiscount[];
  monthsElapsed?: number;
  asOfDate?: Date;
}): StudentFeePosition {
  const summary = calculateStudentFeeSummary({
    student,
    studentReceipts,
    feeStructures,
    feeDiscounts,
    monthsElapsed,
    asOfDate,
  });

  const structure = resolveStudentFeeStructure(student, feeStructures);
  const classFee = (classFees || []).find((entry) => entry.id === student.classId);
  const legacyGross = (classFee?.fees || []).reduce(
    (sum, fee) => sum + (Number(fee.amount) || 0),
    0,
  );
  const discountValue = Number(student.discountValue) || 0;
  let legacyConcession = 0;
  if (student.discountType === 'Percentage' && discountValue > 0) {
    legacyConcession = Math.round(legacyGross * (discountValue / 100));
  } else if (student.discountType === 'Fixed' && discountValue > 0) {
    legacyConcession = Math.min(legacyGross, discountValue);
  }

  const extraHeads = summary.heads.reduce((sum, head) => sum + (Number(head.dueAmount) || 0), 0);
  const grossDues = structure ? summary.grossDues : legacyGross + extraHeads;
  const concession = structure ? summary.approvedDiscount : legacyConcession;
  const demand = Math.max(0, grossDues - concession + summary.effectiveFine);
  const paid = summary.paidAmount;

  return {
    summary,
    grossDues,
    concession,
    demand,
    paid,
    outstanding: Math.max(0, demand - paid),
  };
}
