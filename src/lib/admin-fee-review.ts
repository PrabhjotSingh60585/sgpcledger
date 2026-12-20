import { isRealizedFeeReceipt, resolveStudentFeePosition, resolveStudentFeeStructure } from './fee-calculation';
import { sumExactPaise } from './budget-10-engine';
import type { ClassFee, FeeDiscount, FeeStructure, Student, StudentReceipt } from './types';

export type ReviewReceipt = StudentReceipt & { approvalStatus?: string; updatedAt?: string; approvedBy?: string };

export function receiptStatus(receipt: ReviewReceipt) {
  const states = [receipt.status, receipt.onlinePaymentStatus, receipt.approvalStatus, receipt.chequeStatus]
    .map(value => value?.trim().toLowerCase()).filter(Boolean);
  if (receipt.cancelledAt) return 'Cancelled';
  return states.find(value => /cancel|reject|revers|return|refund|void|fail|bounce/.test(value!))
    || states.find(value => /pending|review/.test(value!))
    || receipt.approvalStatus?.trim() || receipt.onlinePaymentStatus || receipt.status || 'Unknown';
}

export function reviewReceipts(receipts: ReviewReceipt[]) {
  const pending: ReviewReceipt[] = [];
  const approved: ReviewReceipt[] = [];
  const returnedOrRejected: ReviewReceipt[] = [];
  const realized: ReviewReceipt[] = [];
  for (const receipt of receipts) {
    const state = receiptStatus(receipt).toLowerCase();
    if (/cancel|reject|revers|return|refund|void|fail|bounce/.test(state)) returnedOrRejected.push(receipt);
    else if (/pending|review/.test(state)) pending.push(receipt);
    else if (isRealizedFeeReceipt(receipt)) {
      realized.push(receipt);
      if (state === 'approved' || state === 'verified') approved.push(receipt);
    }
  }
  function total(rows: ReviewReceipt[]) {
    if (!rows.length || rows.some(row => !Number.isFinite(row.amount))) return null;
    return sumExactPaise(rows.map((row) => row.amount));
  }
  return { pending, approved, returnedOrRejected, totalAmount: total(realized), pendingAmount: total(pending), approvedAmount: total(approved) };
}

function groupBy<T>(rows: T[], key: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const bucket = grouped.get(id);
    if (bucket) bucket.push(row);
    else grouped.set(id, [row]);
  }
  return grouped;
}

export function reviewFeePositions(data: {
  students: Student[];
  classFees: ClassFee[];
  feeStructures: FeeStructure[];
  feeDiscounts: FeeDiscount[];
}, receipts: StudentReceipt[], inScope: (branchId: string) => boolean) {
  const classes = groupBy(data.classFees, row => row.branchId);
  const structures = groupBy(data.feeStructures, row => row.branchId);
  const discounts = groupBy(data.feeDiscounts, row => row.branchId);
  const payments = groupBy(receipts, row => JSON.stringify([row.branchId, row.studentId]));
  return data.students.filter(student => inScope(student.branchId)).map(student => {
    const branch = student.branchId;
    const classFees = classes.get(branch) || [];
    const feeStructures = structures.get(branch) || [];
    const structure = resolveStudentFeeStructure(student, feeStructures);
    const hasDemandSource = structure ? structure.heads?.length : classFees.find(row => row.id === student.classId)?.fees?.length;
    const position = hasDemandSource ? resolveStudentFeePosition({
      student, classFees, feeStructures,
      feeDiscounts: discounts.get(branch),
      studentReceipts: payments.get(JSON.stringify([branch, student.id])),
    }) : null;
    return { student, position, inactive: ['inactive', 'withdrawn', 'left', 'tc'].includes(String(student.status).toLowerCase()) };
  });
}
