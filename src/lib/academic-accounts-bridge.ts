/**
 * SGPC Ledger — Academic & Accounts Automated Integration Bridge
 *
 * Provides real-time synchronization between Academic workflows and Accounts:
 * 1. Automatically posts student fee receipts into Day Book, Cash Book & Bank balances.
 * 2. Connects Examination Admit Cards with Accounts fee clearance status.
 * 3. Bridges Year-End Student Promotion with new class fee demand generation.
 * 4. Bridges Transfer Certificate (TC) issuance with statutory no-dues clearance.
 */

import type { Student, StudentReceipt, FeeStructure, DayBookEntry, AccountHead } from '@/lib/types';
import { getStoredAccounts, saveStoredAccounts, getStoredDayBook, saveStoredDayBook } from '@/lib/accounts-store';

export type AcademicFeeClearance = {
  studentId: string;
  studentName: string;
  admissionNo: string;
  className: string;
  isCleared: boolean;
  totalDemand: number;
  totalPaid: number;
  pendingDues: number;
  clearanceCertificateNo: string;
  clearanceDate: string;
  admitStatus: 'cleared' | 'provisional' | 'blocked';
  admitLabel: string;
};

export function getFeeStructureAnnualTotal(structure?: FeeStructure | null): number {
  if (!structure || !Array.isArray(structure.heads)) return 0;
  return structure.heads.reduce((sum, h) => {
    const monthlySum = Object.values(h.monthlyAmounts || {}).reduce((s, val) => s + (Number(val) || 0), 0);
    return sum + monthlySum;
  }, 0);
}

/**
 * Automatically post a student fee collection receipt into the central Accounts Day Book & update Balances
 */
export function postStudentFeeReceiptToAccounts(
  receipt: StudentReceipt,
  options?: { bankAccountName?: string }
): { success: boolean; entryId?: string; isDuplicate?: boolean } {
  if (typeof window === 'undefined') return { success: false };
  if (!receipt || !receipt.amount || Number(receipt.amount) <= 0) {
    return { success: false };
  }

  try {
    const dayBook = getStoredDayBook();
    const existingEntry = dayBook.find(
      (e) => e.sourceId === receipt.id || e.voucherNumber === receipt.receiptNo || e.id === `DB-FEE-${receipt.id}`
    );

    if (existingEntry) {
      return { success: true, entryId: existingEntry.id, isDuplicate: true };
    }

    const isCash = String(receipt.mode || '').trim().toLowerCase() === 'cash';
    const amount = Number(receipt.amount);
    const dateStr = receipt.transactionDate?.split('T')[0] || receipt.receivedOn?.split('T')[0] || new Date().toISOString().split('T')[0];
    const voucherNo = receipt.receiptNo || receipt.receiptNumber || `RCPT-${receipt.id.slice(-6)}`;

    // Resolve Debit & Credit Master Accounts
    const masterAccounts = getStoredAccounts();
    const defaultCash = masterAccounts.find((a) => a.category === 'Asset' && /cash|counter/i.test(a.name)) || {
      id: 'acc-1010',
      name: 'Cash in Hand (General Golak & Counter)',
    };
    const defaultBank = masterAccounts.find((a) => a.category === 'Asset' && a.subCategory === 'Bank Accounts' && a.isActive) || {
      id: 'acc-1020',
      name: options?.bankAccountName || receipt.bankName || 'State Bank of India (Treasury A/c)',
    };

    const debitAccount = isCash ? defaultCash.name : (options?.bankAccountName || receipt.bankName || defaultBank.name);
    const creditAccount = 'School & Tuition Fee Income';

    const newDayBookEntry: DayBookEntry = {
      id: `DB-FEE-${receipt.id}`,
      date: dateStr,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      voucherNumber: voucherNo,
      voucherNo,
      voucherType: 'Receipt',
      type: 'Receipt',
      debitAccount,
      creditAccount,
      accountHead: creditAccount,
      particulars: `Fee Collection: ${receipt.studentName || 'Student'} (${receipt.admissionNo || receipt.studentId || ''}) - ${receipt.period || 'Tuition & Development Fee'}`,
      paymentMode: isCash ? 'Cash' : (receipt.mode as any) || 'Online',
      chequeOrRefNo: receipt.referenceNo || receipt.utrNumber || receipt.transactionId || voucherNo,
      amount,
      sourceType: 'fee',
      sourceId: receipt.id,
      branchId: receipt.branchId || 'main_branch',
    };

    // 1. Commit to Day Book
    saveStoredDayBook([newDayBookEntry, ...dayBook]);

    // 2. Adjust Receiving Account Balance in Chart of Accounts
    const targetAccountId = isCash ? defaultCash.id : defaultBank.id;
    const updatedAccounts = masterAccounts.map((acc) => {
      if (acc.id === targetAccountId || acc.name === debitAccount) {
        return {
          ...acc,
          currentBalance: Number(acc.currentBalance || 0) + amount,
        };
      }
      return acc;
    });
    saveStoredAccounts(updatedAccounts);

    // 3. Dispatch Live UI Update Event
    window.dispatchEvent(new CustomEvent('sgpc:accounts-updated', { detail: { source: 'fee_receipt', amount } }));

    return { success: true, entryId: newDayBookEntry.id };
  } catch (err) {
    console.warn('[Academic-Accounts Bridge Error]:', err);
    return { success: false };
  }
}

/**
 * Calculate official Student Fee Clearance for Academic Milestones (Admit Cards, TC, Promotions)
 */
export function getStudentAcademicFeeClearance(
  student: Student,
  studentReceipts: StudentReceipt[],
  feeStructures: FeeStructure[] = []
): AcademicFeeClearance {
  const studentId = String(student.id || (student as any).admissionNo || '');
  const admissionNo = String(student.admissionNo || (student as any).admissionNumber || studentId);
  const className = String(student.className || (student as any).currentClass || '');

  // 1. Calculate Total Verified Paid
  const studentReceiptRecords = (studentReceipts || []).filter(
    (r) =>
      (r.studentId === student.id || r.admissionNo === admissionNo) &&
      r.status !== 'Cancelled' &&
      r.onlinePaymentStatus !== 'rejected'
  );
  const totalPaid = studentReceiptRecords.reduce((sum, r) => sum + (Number(r.amount) || Number(r.amountPaid) || 0), 0);

  // 2. Calculate Total Annual/Term Fee Demand
  const matchingStructure = feeStructures.find(
    (f) => String(f.className || '').trim().toLowerCase() === className.trim().toLowerCase() || f.classId === student.classId
  );
  const grossDemand = getFeeStructureAnnualTotal(matchingStructure) || (student as any)?.totalAnnualFee || 0;
  const directPending = (student as any)?.pendingFees ?? (student as any)?.outstandingFees;
  const pendingDues = directPending !== undefined ? Number(directPending) : Math.max(0, grossDemand - totalPaid);

  const isCleared = pendingDues <= 0;
  const clearanceCertificateNo = `SGPC/FC/${new Date().getFullYear()}/${admissionNo.replace(/[^a-zA-Z0-9]/g, '')}`;

  return {
    studentId,
    studentName: student.name || (student as any).studentName || 'Student',
    admissionNo,
    className,
    isCleared,
    totalDemand: grossDemand,
    totalPaid,
    pendingDues,
    clearanceCertificateNo,
    clearanceDate: new Date().toISOString().split('T')[0],
    admitStatus: isCleared ? 'cleared' : pendingDues < 5000 ? 'provisional' : 'blocked',
    admitLabel: isCleared
      ? '🟢 Fee Cleared · Full Admit'
      : `⚠️ Dues Pending: ₹${pendingDues.toLocaleString('en-IN')} · Provisional Admit`,
  };
}

/**
 * Automate Academic Year-End Student Promotion & Connect with New Class Accounts Fee Demand
 */
export function autoSyncPromotedStudentsFeeAccounts(
  students: Student[],
  fromClass: string,
  toClass: string,
  academicYear: string,
  feeStructures: FeeStructure[] = []
): { promotedCount: number; newClassFeeHead: string; updatedStudents: Student[] } {
  const targetFeeStructure = feeStructures.find(
    (f) => String(f.className || '').trim().toLowerCase() === toClass.trim().toLowerCase()
  );
  const targetFeeTotal = getFeeStructureAnnualTotal(targetFeeStructure);

  const updatedStudents = students.map((s) => {
    const currentClass = String(s.className || (s as any).currentClass || '').trim();
    if (currentClass.toLowerCase() === fromClass.trim().toLowerCase()) {
      return {
        ...s,
        className: toClass,
        currentClass: toClass,
        academicYear,
        previousClass: fromClass,
        totalAnnualFee: targetFeeTotal || (s as any).totalAnnualFee,
        pendingFees: targetFeeTotal || (s as any).pendingFees,
        promotedAt: new Date().toISOString(),
      };
    }
    return s;
  });

  return {
    promotedCount: updatedStudents.filter((s) => s.className === toClass && (s as any).previousClass === fromClass).length,
    newClassFeeHead: targetFeeTotal > 0 ? `${toClass} Annual Fee Schedule (₹${targetFeeTotal})` : `${toClass} Standard Schedule`,
    updatedStudents,
  };
}
