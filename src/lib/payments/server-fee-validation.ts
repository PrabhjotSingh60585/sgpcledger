import type { Firestore } from 'firebase-admin/firestore';
import { calculateStudentFeeSummary } from '@/lib/fee-calculation';
import type { FeeDiscount, FeeStructure, Student, StudentReceipt } from '@/lib/types';

export type ServerFeeValidationResult =
  | {
      ok: true;
      student: Student & { id: string };
      branchId: string;
      admissionNo: string;
      studentName: string;
      amountPaise: number;
      feeHeads: Array<{ headId: string; headName: string; dueAmount: number; paidAmount: number }>;
      outstandingPaise: number;
    }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Resolves a public payment request against server-owned student, fee structure,
 * discount, and receipt data. The client can choose a partial amount but cannot
 * choose the student branch or fee-head allocation used for official accounting.
 */
export async function validatePublicFeePayment(
  db: Firestore,
  input: { studentId: unknown; amount: unknown; branchId?: unknown },
): Promise<ServerFeeValidationResult> {
  const studentId = String(input.studentId || '').trim();
  const amount = Number(input.amount);
  if (!studentId || studentId.length > 160 || !Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
    return { ok: false, status: 400, error: 'Enter a valid student and payment amount.' };
  }
  const amountPaise = Math.round(amount * 100);
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    return { ok: false, status: 400, error: 'Payment amount must be a positive amount in paise.' };
  }

  const studentSnap = await db.collection('students').doc(studentId).get();
  if (!studentSnap.exists) return { ok: false, status: 404, error: 'Student record not found.' };

  const rawStudent = studentSnap.data() || {};
  const branchId = String(rawStudent.branchId || '').trim();
  if (!branchId) return { ok: false, status: 409, error: 'Student is not assigned to a branch; contact the school office.' };
  if (input.branchId && String(input.branchId).trim() !== branchId) {
    return { ok: false, status: 409, error: 'Student branch does not match the payment request.' };
  }

  const [structuresSnap, receiptsSnap, discountsSnap] = await Promise.all([
    db.collection('fee_structures').where('branchId', '==', branchId).get(),
    db.collection('student_receipts').where('studentId', '==', studentId).get(),
    db.collection('fee_discounts').where('branchId', '==', branchId).get(),
  ]);
  const student = { id: studentSnap.id, ...rawStudent } as Student & { id: string };
  const feeStructures = structuresSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as FeeStructure[];
  const receipts = receiptsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as StudentReceipt[];
  const feeDiscounts = discountsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as FeeDiscount[];

  const summary = calculateStudentFeeSummary({
    student,
    studentReceipts: receipts,
    feeStructures,
    feeDiscounts,
  });
  if (!summary.hasFeeStructure) {
    return { ok: false, status: 409, error: 'No applicable fee structure was found for this student. Contact the school office.' };
  }
  const outstandingPaise = Math.max(0, Math.round(Number(summary.netOutstanding || 0) * 100));
  if (!Number.isSafeInteger(outstandingPaise) || outstandingPaise <= 0) {
    return { ok: false, status: 409, error: 'No payable fee balance is currently outstanding.' };
  }
  if (amountPaise > outstandingPaise) {
    return {
      ok: false,
      status: 409,
      error: `Payment exceeds the current outstanding balance of ₹${(outstandingPaise / 100).toFixed(2)}.`,
    };
  }

  // Allocate a partial payment deterministically across server-calculated balances.
  let remainingPaise = amountPaise;
  const feeHeads: Array<{ headId: string; headName: string; dueAmount: number; paidAmount: number }> = [];
  for (const head of summary.heads) {
    if (remainingPaise <= 0) break;
    const headBalancePaise = Math.max(0, Math.round(Number(head.balanceAmount || 0) * 100));
    if (!head.headId || !head.headName || headBalancePaise <= 0) continue;
    const paidPaise = Math.min(remainingPaise, headBalancePaise);
    feeHeads.push({
      headId: String(head.headId),
      headName: String(head.headName),
      dueAmount: headBalancePaise / 100,
      paidAmount: paidPaise / 100,
    });
    remainingPaise -= paidPaise;
  }
  // Fines or other summary-level dues may not map to a regular fee head.
  // Never invent an account mapping: record the remainder as an explicit fine head
  // so the existing accounting mapping workflow can handle it transparently.
  if (remainingPaise > 0 && Number(summary.effectiveFine || 0) > 0) {
    const finePaise = Math.min(remainingPaise, Math.round(Number(summary.effectiveFine) * 100));
    feeHeads.push({ headId: 'fine', headName: 'Fine', dueAmount: finePaise / 100, paidAmount: finePaise / 100 });
    remainingPaise -= finePaise;
  }
  if (remainingPaise > 0 || feeHeads.length === 0) {
    return { ok: false, status: 409, error: 'The outstanding balance could not be allocated to fee heads safely. Please contact the school office.' };
  }

  return {
    ok: true,
    student,
    branchId,
    admissionNo: String(rawStudent.admissionNo || ''),
    studentName: String(rawStudent.name || rawStudent.studentName || 'Student'),
    amountPaise,
    feeHeads,
    outstandingPaise,
  };
}
