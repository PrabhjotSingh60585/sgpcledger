import * as XLSX from 'xlsx';
import type { Student, StudentReceipt, ClassFee, FeeStructure, FeeDiscount } from '@/lib/types';
import { downloadExcelReport } from '@/lib/reporting/excel-report-builder';
import type { ReportColumn, ReportKpi, UniversalReportPayload } from '@/lib/reporting/report-types';
import { findReportDefinitionByTitle } from '@/lib/report-designer/report-registry';
import { calculateStudentFeeSummary, isCountableReceipt, resolveStudentFeePosition, resolveStudentFeeStructure, type StudentFeeAccountingSummary } from '@/lib/fee-calculation';
import { buildFeeTotalsById, computeFeeColumnTotals, remapReportRowsToColumns, toFeeNumber } from '@/lib/fee-report-totals';
import { buildFeeReportColumnContracts, buildUploadedFeeColumnContracts } from '@/lib/fee-report-column-contracts';
import { formatInstitutionDate, getReportFinancialYearRange, parseReportRecordDate } from '@/lib/reporting/report-record-period';
import { openPdfDesignerWorkspace } from '@/lib/desktop-document-workspace';
import { buildPdfReportBytes, downloadPdfReport } from '@/lib/reporting/pdf-report-builder';

const FEE_REPORT_TEMPLATE_IDS: Partial<Record<FeeReportCategory, string>> = {
  'sgpc-session-2024-25': 'fee_collection',
  'classwise-summary': 'fee_class_collection',
  'student-register': 'fee_collection',
  'paid-unpaid': 'fee_outstanding',
  'headwise-collection': 'fee_head_summary',
  'discount-register': 'fee_discounts',
  'cheque-list': 'fee_receipts',
  'transport-audit': 'fee_collection',
  'receipt-report': 'fee_receipts',
  'monthly-collection': 'fee_monthly_collection',
  'fee-activity': 'fee_collection',
  'fee-due': 'fee_collection',
  'reverse-fee': 'fee_receipts',
  'monthly-pending': 'fee_outstanding',
  'daily-collection': 'fee_monthly_collection',
  'fee-collection-audit': 'fee_collection',
};

export type FeeReportCategory =
  | 'sgpc-session-2024-25'
  | 'classwise-summary'
  | 'student-register'
  | 'paid-unpaid'
  | 'headwise-collection'
  | 'discount-register'
  | 'cheque-list'
  | 'transport-audit'
  | 'fee-activity'
  | 'receipt-report'
  | 'monthly-collection'
  | 'fee-due'
  | 'reverse-fee'
  | 'monthly-pending'
  | 'daily-collection'
  | 'fee-collection-audit';

export interface FeeReportMetadata {
  id: FeeReportCategory;
  title: string;
  shortTitle: string;
  sourceFile: string;
  description: string;
  badge: string;
  accentColor: string;
}

export const FEE_REPORT_DEFINITIONS: FeeReportMetadata[] = [
  {
    id: 'classwise-summary',
    title: 'Class-Wise Fee Summary & Recovery Matrix',
    shortTitle: 'Class Summary',
    sourceFile: 'ClassWise Summary.xls',
    description: 'Class-by-class expected collection, realized fees, and outstanding balances with recovery percentage.',
    badge: 'Consolidated Matrix',
    accentColor: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
  },
  {
    id: 'student-register',
    title: 'Student Register & Structure-Wise Fee Breakdown',
    shortTitle: 'Student Register',
    sourceFile: 'Student Fee Register.xlsx',
    description: 'Student roster with assigned fee structure and per-head demand, received amount, and balance for the selected session.',
    badge: 'Audit Register',
    accentColor: 'text-blue-500 bg-blue-500/10 border-blue-500/20',
  },
  {
    id: 'paid-unpaid',
    title: 'Paid / Unpaid & Monthly Fee Matrix',
    shortTitle: 'Paid / Unpaid',
    sourceFile: 'Paid_Unpaid Report.xlsx',
    description: 'Roster of all students with month-wise realization status, total demanded, and pending dues.',
    badge: 'Defaulter Tracking',
    accentColor: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'headwise-collection',
    title: 'Head-Wise Collection & Split Matrix',
    shortTitle: 'Head-Wise',
    sourceFile: 'Headwise Collection Report.xls',
    description: 'Categorized revenue realization across Tuition, Annual Charges, Admission, and Maintenance heads.',
    badge: 'Revenue Heads',
    accentColor: 'text-violet-500 bg-violet-500/10 border-violet-500/20',
  },
  {
    id: 'discount-register',
    title: 'Discount & Fee Concession Register',
    shortTitle: 'Discounts',
    sourceFile: 'Discount Register.xls',
    description: 'Authorized fee exemptions, policy concessions, sibling benefits, and staff ward waivers.',
    badge: 'Concessions',
    accentColor: 'text-pink-500 bg-pink-500/10 border-pink-500/20',
  },
  {
    id: 'cheque-list',
    title: 'Cheque Clearance & Reversal Register',
    shortTitle: 'Cheques',
    sourceFile: 'Cheque List.xls',
    description: 'Audit trace of physical cheque deposits, bank clearance dates, and reversal records.',
    badge: 'Clearance Log',
    accentColor: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20',
  },
  {
    id: 'transport-audit',
    title: 'Transport Fee & Vehicle Route Audit',
    shortTitle: 'Transport',
    sourceFile: 'Transport Report.xlsx',
    description: 'Route-wise, van-wise, and bus-stop level transport charges, passenger roster, and fee realization.',
    badge: 'Fleet Logistics',
    accentColor: 'text-orange-500 bg-orange-500/10 border-orange-500/20',
  },
  {
    id: 'fee-due',
    title: 'Student Fee Due & Arrears Report',
    shortTitle: 'Fee Due',
    sourceFile: 'Live Fee Hub · Student Dues',
    description: 'Student-wise pending fee dues with roll number, parent details, due amount, late fine and recovery percentage for the selected session.',
    badge: 'Fee Dues',
    accentColor: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
  },
  {
    id: 'monthly-collection',
    title: 'Month-Wise Fee Collection Summary',
    shortTitle: 'Monthly Collection',
    sourceFile: 'Live Fee Hub · Monthly receipts',
    description: 'Month-by-month receipt count, cash and online/bank collections for the selected session, with a guaranteed grand total.',
    badge: 'Monthly Collection',
    accentColor: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20',
  },
  {
    id: 'fee-activity',
    title: 'Fee Activity Audit Trail',
    shortTitle: 'Fee Activity',
    sourceFile: 'Live Fee Hub · Audit events',
    description: 'Fee modification events, when an audit-event source is available in connected Fee Hub data.',
    badge: 'Security Trail',
    accentColor: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
  },
  {
    id: 'reverse-fee',
    title: 'Fee Reversal & Cancellation Audit Register',
    shortTitle: 'Reversals',
    sourceFile: 'Reverse_Fee_Report.xlsx',
    description: 'Detailed audit trace of reversed, cancelled, and refunded fee receipts with reverse date and reversing authority.',
    badge: 'Reversal Audit',
    accentColor: 'text-rose-600 bg-rose-500/10 border-rose-500/20',
  },
  {
    id: 'monthly-pending',
    title: 'Month-Wise Fee Pending & Defaulter Matrix',
    shortTitle: 'Monthly Pending',
    sourceFile: 'Monthly_Fee_Pending_Summary.xls',
    description: 'Class-by-class pending fee breakdown across April through March with student strength and default sums.',
    badge: 'Pending Matrix',
    accentColor: 'text-purple-600 bg-purple-500/10 border-purple-500/20',
  },
  {
    id: 'daily-collection',
    title: 'Date-Wise Head & Mode Collection Pivot',
    shortTitle: 'Daily Audit',
    sourceFile: 'Month_Fee_Collection.xlsx',
    description: 'Daily collection breakdown by Admission, Tuition, Transport, Late Fine, and payment modes (Cash, UPI, NEFT, Cheque).',
    badge: 'Daily Collection',
    accentColor: 'text-teal-600 bg-teal-500/10 border-teal-500/20',
  },
  {
    id: 'fee-collection-audit',
    title: 'Session-Wise Detailed Collection Register',
    shortTitle: 'Detailed Collection',
    sourceFile: 'Fee_Collection_Report_(5).xls',
    description: 'Itemized fee collection transactions with receipt number, head splits (Tuition, Annual, Transport), mode and totals.',
    badge: 'Session Audit',
    accentColor: 'text-emerald-600 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'receipt-report',
    title: 'Itemized Fee Receipt Ledger',
    shortTitle: 'Receipt Ledger',
    sourceFile: 'Live Fee Hub · All Receipts',
    description: 'Comprehensive receipt-by-receipt register with transaction status, payment mode, student details and itemized heads.',
    badge: 'Receipt Register',
    accentColor: 'text-blue-600 bg-blue-500/10 border-blue-500/20',
  },
];

export interface FeeReportData {
  reportId: FeeReportCategory | 'custom';
  title: string;
  branchName: string;
  branchAddress: string;
  session: string;
  generatedDate: string;
  sourceType: 'archive' | 'live' | 'uploaded';
  filterSummary?: string;
  warnings?: string[];
  headers: string[];
  columnContracts: ReportColumn[];
  rows: (string | number)[][];
  stats: {
    totalStudents: number;
    totalDemand: number;
    totalCollected: number;
    totalOutstanding: number;
    recoveryRate: number;
  };
}

// Compute live reports exclusively from active Fee Hub collections.
export function generateLiveDatabaseReport(
  reportId: FeeReportCategory,
  students: Student[],
  receipts: StudentReceipt[],
  classFees: ClassFee[],
  feeStructures: FeeStructure[],
  branchName: string = '',
  session: string = '2026-2027',
  feeDiscounts: FeeDiscount[] = []
): FeeReportData {
  const meta = FEE_REPORT_DEFINITIONS.find(m => m.id === reportId)!;
  const branchAddress = 'Live data from Fee Hub';
  const rawSession = String(session || '').trim();
  const allSessions = rawSession.toUpperCase() === 'ALL';
  const selectedPeriod = getReportFinancialYearRange(rawSession);
  const today = formatInstitutionDate();
  const currentPeriod = Boolean(selectedPeriod && today >= selectedPeriod.from && today <= selectedPeriod.to);
  const asOfDate = selectedPeriod ? new Date(selectedPeriod.to + 'T12:00:00') : undefined;
  const warnings: string[] = [];
  const usesRoster = [
    'classwise-summary', 'sgpc-session-2024-25', 'student-register', 'paid-unpaid', 'headwise-collection',
    'discount-register', 'transport-audit', 'fee-due', 'monthly-pending',
  ].includes(reportId);
  if (!selectedPeriod && !allSessions) warnings.push('Select a valid April–March session.');
  if (allSessions && usesRoster) {
    warnings.push('Select one financial year to verify fee demand and enrollment.');
  } else if (selectedPeriod && !currentPeriod && usesRoster) {
    warnings.push('Historical fee structures and roster changes must be reconciled before certifying this session.');
  }

  const undatedReceiptIds = new Set<string>();
  const parseSafeDate = (value: unknown) => {
    const date = parseReportRecordDate(value);
    return date ? new Date(date + 'T12:00:00') : null;
  };
  const isReceiptInSession = (receipt: StudentReceipt) => {
    if (!allSessions && !selectedPeriod) return false;
    const date = parseReportRecordDate(receipt.receiptDate || receipt.transactionDate || receipt.receivedOn);
    if (!date) {
      undatedReceiptIds.add(receipt.id);
      return false;
    }
    return allSessions || Boolean(selectedPeriod && date >= selectedPeriod.from && date <= selectedPeriod.to);
  };

  let studentsWithoutPeriod = 0;
  const isStudentInSession = (student: Student) => {
    if (allSessions) return true;
    if (!selectedPeriod) return false;
    const academicPeriod = getReportFinancialYearRange(student.academicYear || '');
    if (academicPeriod) return academicPeriod.from === selectedPeriod.from;
    if (!student.academicYear && currentPeriod) {
      const admissionDate = parseReportRecordDate(student.admissionDate);
      if (admissionDate && admissionDate >= selectedPeriod.from && admissionDate <= selectedPeriod.to) return true;
    }
    studentsWithoutPeriod++;
    return false;
  };

  const studentList = (students || []).filter(isStudentInSession);
  const isActiveStudent = (student: Student) => {
    const st = String(student.status || 'Active').trim().toLowerCase();
    return st !== 'inactive' && st !== 'left' && st !== 'tc' && st !== 'withdrawn' && st !== 'archived' && st !== 'deleted';
  };
  const activeStudentList = studentList.filter(isActiveStudent);
  const receiptList = (receipts || []).filter((receipt) => {
    if (!isCountableReceipt(receipt)) return false;
    const status = String(receipt.status || '').trim().toLowerCase();
    return !['pending', 'reversed', 'refunded'].includes(status) &&
      receipt.onlinePaymentStatus !== 'pending_verification' &&
      isReceiptInSession(receipt);
  });
  const receiptsByStudent = new Map<string, StudentReceipt[]>();
  for (const receipt of receiptList) {
    const studentReceipts = receiptsByStudent.get(receipt.studentId) || [];
    studentReceipts.push(receipt);
    receiptsByStudent.set(receipt.studentId, studentReceipts);
  }
  const rosterStudentIds = new Set(studentList.map((student) => student.id));
  if (usesRoster && receiptList.some((receipt) => !rosterStudentIds.has(receipt.studentId))) {
    warnings.push('Some receipts have no student record for this session. Roster-based totals require reconciliation.');
  }
  const classList = classFees || [];
  const structureList = feeStructures || [];
  const discountList = feeDiscounts || [];
  if (usesRoster) {
    const classById = new Map(classList.map((entry) => [entry.id, entry]));
    const missingFeeSchedules = studentList.filter((student) =>
      !resolveStudentFeeStructure(student, structureList)?.heads?.length &&
      !classById.get(student.classId)?.fees?.length,
    ).length;
    if (missingFeeSchedules) {
      warnings.push(`${missingFeeSchedules} student record(s) have no recorded fee schedule. Fee demand is incomplete.`);
    }
  }
  let headers: string[] = [];
  let rows: (string | number)[][] = [];
  let totalDemand = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let totalClassStrength = 0;

  // One canonical summary per student keeps every report on the same accounting
  // formula: demand = gross dues − approved concessions + effective fine,
  // paid = verified receipts (cancelled/rejected excluded).
  const summaries = new Map<string, StudentFeeAccountingSummary>();
  const getSummary = (student: Student): StudentFeeAccountingSummary => {
    const cached = summaries.get(student.id);
    if (cached) return cached;
    const summary = calculateStudentFeeSummary({
      student,
      studentReceipts: receiptsByStudent.get(student.id),
      feeStructures: structureList,
      feeDiscounts: discountList,
      monthsElapsed: 12,
      asOfDate,
    });
    summaries.set(student.id, summary);
    return summary;
  };
  const getStudentClass = (student: Student) => classList.find(cf => cf.id === student.classId)?.name || 'N/A';
  const getClassLabel = (student: Student) => `${getStudentClass(student)} ${student.section || ''}`.trim() || '—';
  // Students captured before the fee-structure/discount registers existed keep
  // their class-fee amounts and discount fields; every report must read the same
  // gross and concession for them.
  const legacyGross = (student: Student) =>
    (classList.find(cf => cf.id === student.classId)?.fees || []).reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
  const legacyDiscount = (student: Student) => {
    const gross = legacyGross(student);
    const value = Number(student.discountValue) || 0;
    if (student.discountType === 'Percentage' && value > 0) return Math.round(gross * (value / 100));
    if (student.discountType === 'Fixed' && value > 0) return Math.min(gross, value);
    return 0;
  };
  const positions = new Map<string, ReturnType<typeof resolveStudentFeePosition>>();
  const positionOf = (student: Student) => {
    const cached = positions.get(student.id);
    if (cached) return cached;
    const computed = resolveStudentFeePosition({
      student,
      studentReceipts: receiptsByStudent.get(student.id),
      classFees: classList,
      feeStructures: structureList,
      feeDiscounts: discountList,
      monthsElapsed: 12,
      asOfDate,
    });
    positions.set(student.id, computed);
    return computed;
  };
  const getStudentDemand = (student: Student) => positionOf(student).demand;
  const getStudentPaid = (student: Student) => positionOf(student).paid;
  const studentReceiptsFor = (studentId: string) => [...(receiptsByStudent.get(studentId) || [])]
    .sort((a, b) => new Date(b.transactionDate || b.receivedOn || 0).getTime() - new Date(a.transactionDate || a.receivedOn || 0).getTime());

  switch (reportId) {
    case 'classwise-summary': {
      headers = ['Class', 'Section', 'Enrolled Strength', 'Expected Amount', 'Collected Amount', 'Balance Amount', 'Recovery Rate'];
      const normalizeSection = (val?: string) => String(val || '').trim().toLowerCase();
      if (classList.length > 0) {
        rows = classList.map(cf => {
          const cfSection = normalizeSection(cf.section);
          const classStudents = studentList.filter(
            student => student.classId === cf.id && (!cfSection || normalizeSection(student.section) === cfSection)
          );
          const activeClassStudents = classStudents.filter(isActiveStudent);
          const count = activeClassStudents.length;
          const expected = classStudents.reduce((sum, student) => sum + getStudentDemand(student), 0);
          const collected = classStudents.reduce((sum, student) => sum + getStudentPaid(student), 0);
          const balance = Math.max(0, expected - collected);
          totalClassStrength += count;
          totalDemand += expected; totalCollected += collected; totalOutstanding += balance;
          return [cf.name, cf.section || '—', count, expected, collected, balance, expected > 0 ? `${Math.round(collected / expected * 100)}%` : '—'];
        });
        // Include active/fee-bearing students whose class/section is not represented in Class Management.
        const unmatchedStudents = studentList.filter(student =>
          !classList.some(cf => {
            const cfSection = normalizeSection(cf.section);
            return cf.id === student.classId && (!cfSection || normalizeSection(student.section) === cfSection);
          })
        );
        unmatchedStudents.forEach(student => {
          const demand = getStudentDemand(student);
          const paid = getStudentPaid(student);
          const balance = Math.max(0, demand - paid);
          const isActive = isActiveStudent(student) ? 1 : 0;
          if (!isActive && demand === 0 && paid === 0) return;
          totalClassStrength += isActive;
          totalDemand += demand; totalCollected += paid; totalOutstanding += balance;
          rows.push([getStudentClass(student), student.section || '—', isActive, demand, paid, balance, demand > 0 ? `${Math.round(paid / demand * 100)}%` : '—']);
        });
      } else {
        // A live student must still appear even if class setup is incomplete.
        rows = activeStudentList.map(student => {
          const demand = getStudentDemand(student);
          const paid = getStudentPaid(student);
          const balance = Math.max(0, demand - paid);
          totalClassStrength += 1;
          totalDemand += demand; totalCollected += paid; totalOutstanding += balance;
          return [getStudentClass(student), student.section || '—', 1, demand, paid, balance, demand > 0 ? `${Math.round(paid / demand * 100)}%` : '—'];
        });
      }
      break;
    }
    case 'sgpc-session-2024-25':
    case 'student-register': {
      const sortedStudents = [...studentList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      const feeHeadNames: string[] = [];
      const feeHeadKeys = new Set<string>();
      sortedStudents.forEach((student) => getSummary(student).heads.forEach((head) => {
        const name = String(head.headName || '').trim();
        const key = name.toLocaleLowerCase();
        if (name && !feeHeadKeys.has(key)) {
          feeHeadKeys.add(key);
          feeHeadNames.push(name);
        }
      }));
      const structureBreakdownHeaders = feeHeadNames.flatMap((name) => [`${name} Due`, `${name} Received`, `${name} Balance`]);
      headers = [
        'S.No', 'Admission No.', 'Student Name', 'Parent Name', 'Class & Section', 'Fee Structure',
        'Fee Demand', 'Paid Amount', 'Outstanding Balance', 'Latest Receipt Date', 'Receipt No.', 'Payment Mode',
        ...structureBreakdownHeaders,
      ];
      rows = sortedStudents.map((student, index) => {
        const demand = getStudentDemand(student);
        const studentReceipts = studentReceiptsFor(student.id);
        const paid = getStudentPaid(student);
        const summary = getSummary(student);
        const structure = resolveStudentFeeStructure(student, structureList);
        const headsByName = new Map(summary.heads.map((head) => [String(head.headName || '').trim().toLocaleLowerCase(), head]));
        const latestReceipt = studentReceipts[0];
        const balance = Math.max(0, demand - paid);
        totalDemand += demand;
        totalCollected += paid;
        totalOutstanding += balance;
        return [
          index + 1, student.admissionNo || '—', student.name || '—', student.fatherName || '—',
          getClassLabel(student), student.feeStructureName || structure?.name || (summary.hasFeeStructure ? 'Assigned structure' : 'Not assigned'),
          demand, paid, balance,
          latestReceipt?.transactionDate ? new Date(latestReceipt.transactionDate).toLocaleDateString('en-IN') : '—',
          latestReceipt?.receiptNo || '—', latestReceipt?.mode || '—',
          ...feeHeadNames.flatMap((name) => {
            const head = headsByName.get(name.toLocaleLowerCase());
            return [head?.dueAmount || 0, head?.paidAmount || 0, head?.balanceAmount || 0];
          }),
        ];
      });
      // Keep receipt-only records visible too if a receipt exists for a student no longer in the roster.
      const knownStudentIds = new Set(studentList.map(student => student.id));
      receiptList.filter(receipt => !knownStudentIds.has(receipt.studentId)).forEach(receipt => {
        const paid = Number(receipt.amount) || 0;
        totalCollected += paid;
        rows.push([
          rows.length + 1, '—', 'Record unavailable', '—', '—', 'Unavailable', 0, paid, 0,
          receipt.transactionDate ? new Date(receipt.transactionDate).toLocaleDateString('en-IN') : '—',
          receipt.receiptNo || '—', receipt.mode || '—',
          ...feeHeadNames.flatMap(() => [0, 0, 0]),
        ]);
      });
      break;
    }
    case 'paid-unpaid': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Parent Name', 'Class & Section', 'Contact', 'Fee Demand', 'Paid Amount', 'Dues Balance', 'Status', 'Delve / Eligibility'];
      rows = studentList.map((student, index) => {
        const demand = getStudentDemand(student);
        const paid = getStudentPaid(student);
        const balance = Math.max(0, demand - paid);
        const status = demand <= 0 ? 'NO FEE SETUP' : paid >= demand ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
        const eligibility = balance <= 0 ? 'ELIGIBLE (CLEARED)' : 'UNPAID - SUBMIT NOTICE / DELVE';
        totalDemand += demand; totalCollected += paid; totalOutstanding += balance;
        return [
          index + 1,
          student.admissionNo || '—',
          student.name,
          student.fatherName || '—',
          getClassLabel(student),
          student.phoneNumber || '—',
          demand,
          paid,
          balance,
          status,
          eligibility
        ];
      });
      break;
    }
    case 'headwise-collection': {
      headers = ['Fee Head', 'Configured Demand', 'Collected Receipts', 'Estimated Balance', 'Recovery Rate'];
      const headMap = new Map<string, { demand: number; collected: number }>();
      studentList.forEach(student => {
        const summary = getSummary(student);
        summary.heads.forEach(head => {
          const label = head.headName || 'Unnamed fee head';
          const entry = headMap.get(label) || { demand: 0, collected: 0 };
          entry.demand += head.dueAmount;
          entry.collected += head.paidAmount;
          headMap.set(label, entry);
        });
      });
      // Receipt items that explicitly name a fee head the structure does not
      // define are still real collections; surface them instead of dropping them.
      receiptList.forEach(receipt => (receipt.items || []).forEach(item => {
        const label = String(item.headName || '').trim();
        if (!label) return;
        const entry = headMap.get(label) || { demand: 0, collected: 0 };
        entry.collected += Number(item.paidAmount) || 0;
        headMap.set(label, entry);
      }));
      rows = Array.from(headMap.entries()).map(([label, value]) => {
        const balance = Math.max(0, value.demand - value.collected);
        totalDemand += value.demand;
        totalCollected += value.collected;
        totalOutstanding += balance;
        return [label, value.demand, value.collected, balance, value.demand > 0 ? `${Math.round(value.collected / value.demand * 100)}%` : '—'];
      });
      break;
    }

    case 'receipt-report': {
      headers = [
        'Receipt No.', 'Date', 'Student Name', 'Admission No.', 'Class & Section',
        'Fee Heads', 'Mode', 'Period', 'Amount (₹)', 'Status',
      ];
      const sortedReceipts = [...receiptList].sort((a, b) =>
        new Date(b.transactionDate || b.receivedOn || 0).getTime() - new Date(a.transactionDate || a.receivedOn || 0).getTime()
      );
      rows = sortedReceipts.map(receipt => {
        const student = studentList.find(item => item.id === receipt.studentId);
        const amount = Number(receipt.amountPaid ?? receipt.amount) || 0;
        totalCollected += amount;
        const headSummary = (receipt.items || [])
          .map(item => String(item.headName || '').trim() ? `${item.headName}: ₹${Number(item.paidAmount) || 0}` : '')
          .filter(Boolean)
          .join(', ');
        const dateObj = parseSafeDate((receipt as any).receiptDate || receipt.transactionDate || receipt.receivedOn);
        return [
          receipt.receiptNo || receipt.receiptNumber || '—',
          dateObj ? dateObj.toLocaleDateString('en-IN') : '—',
          student?.name || receipt.studentName || 'Record unavailable',
          student?.admissionNo || receipt.admissionNo || '—',
          student ? getClassLabel(student) : '—',
          headSummary || '—',
          receipt.mode || receipt.paymentMode || '—',
          receipt.period || '—',
          amount,
          receipt.status || 'Recorded',
        ];
      });
      totalDemand = totalCollected;
      break;
    }
    case 'monthly-collection': {
      headers = ['Month', 'Receipt Count', 'Cash (₹)', 'Online / Bank (₹)', 'Total Collection (₹)'];
      const fiscalOrder = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];
      const buckets = new Map<string, { receipts: number; cash: number; total: number }>();
      fiscalOrder.forEach(month => buckets.set(month, { receipts: 0, cash: 0, total: 0 }));
      receiptList.forEach(receipt => {
        const raw = (receipt as any).receiptDate || receipt.transactionDate || receipt.receivedOn;
        const date = parseSafeDate(raw);
        if (!date) return;
        const month = date.toLocaleString('en-IN', { month: 'long' });
        const bucket = buckets.get(month) || { receipts: 0, cash: 0, total: 0 };
        const amount = Number(receipt.amountPaid ?? receipt.amount) || 0;
        const modeVal = String(receipt.mode || receipt.paymentMode || '');
        bucket.receipts += 1;
        bucket.total += amount;
        if (/cash/i.test(modeVal)) bucket.cash += amount;
        buckets.set(month, bucket);
      });
      const activeMonths = fiscalOrder.filter(month => (buckets.get(month)?.receipts || 0) > 0);
      rows = (activeMonths.length ? activeMonths : fiscalOrder).map(month => {
        const bucket = buckets.get(month) || { receipts: 0, cash: 0, total: 0 };
        const online = Math.max(0, bucket.total - bucket.cash);
        totalCollected += bucket.total;
        totalDemand += bucket.total;
        return [month, bucket.receipts, bucket.cash, online, bucket.total];
      });
      break;
    }
    case 'cheque-list': {
      headers = ['S.No', 'Date', 'Receipt No.', 'Student Name', 'Admission No.', 'Class & Section', 'Payment Mode', 'Cheque / Ref No.', 'Amount (₹)'];
      const chequeReceipts = receiptList.filter(receipt => /cheque|dd|draft/i.test(String(receipt.mode || receipt.paymentMode || '')));
      rows = chequeReceipts.map((receipt, index) => {
        const student = studentList.find(s => s.id === receipt.studentId);
        const amount = Number(receipt.amountPaid ?? receipt.amount) || 0;
        const dateObj = parseSafeDate((receipt as any).receiptDate || receipt.transactionDate || receipt.receivedOn);
        totalCollected += amount;
        return [
          index + 1,
          dateObj ? dateObj.toLocaleDateString('en-IN') : '—',
          receipt.receiptNo || receipt.receiptNumber || '—',
          student?.name || receipt.studentName || '—',
          student?.admissionNo || receipt.admissionNo || '—',
          student ? getClassLabel(student) : '—',
          receipt.mode || receipt.paymentMode || 'Cheque',
          (receipt as any).chequeNo || (receipt as any).referenceNo || receipt.transactionId || '—',
          amount
        ];
      });
      totalDemand = totalCollected;
      break;
    }
    case 'discount-register': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Class & Section', 'Concession Name', 'Type', 'Rate / Value', 'Gross Dues (₹)', 'Approved Concession (₹)', 'Net Payable (₹)'];
      // Concessions come from the discount register when present, otherwise from
      // the student's own discount fields, so the register always reconciles
      // with the demand shown in the class-wise and student reports.
      const discounted = studentList
        .map(student => {
          const summary = getSummary(student);
          const gross = summary.grossDues > 0 ? summary.grossDues : legacyGross(student);
          const concession = (summary.approvedDiscount !== undefined && summary.approvedDiscount !== null)
            ? summary.approvedDiscount
            : legacyDiscount(student);
          return { student, summary, gross, concession };
        })
        .filter(({ concession }) => concession > 0);
      rows = discounted.map(({ student, summary, gross, concession }, index) => {
        const netPayable = Math.max(0, gross - concession + summary.effectiveFine);
        totalDemand += gross; totalOutstanding += netPayable;
        const type = summary.tuitionDiscount >= summary.transportDiscount
          ? (student.discountType || 'Fixed')
          : (student.transportDiscountType || 'Fixed');
        const rate = summary.tuitionDiscount >= summary.transportDiscount
          ? student.discountValue
          : (student.transportDiscountValue ?? student.discountValue);
        return [
          index + 1, student.admissionNo || '—', student.name || '—', getClassLabel(student),
          summary.discountLabel || student.discountName || 'Fee Concession',
          type,
          rate === undefined || rate === null || Number(rate) === 0
            ? '—'
            : (String(type).toLowerCase().startsWith('perc') ? `${rate}%` : Number(rate)),
          gross, concession, netPayable
        ];
      });
      break;
    }
    case 'fee-activity': {
      headers = ['S.No', 'Event / Receipt ID', 'Date', 'Admission No.', 'Student Name', 'Payment Mode', 'Amount (₹)', 'Recorded By', 'Event Status'];
      const sessionEvents = (receipts || [])
        .filter((r) => isReceiptInSession(r))
        .sort((a, b) => String(b.receiptDate || b.transactionDate || b.receivedOn || '').localeCompare(String(a.receiptDate || a.transactionDate || a.receivedOn || '')));
      if (sessionEvents.length === 0) {
        warnings.push('No fee audit or receipt events recorded for the selected period; unverified roster rows are not fabricated.');
        rows = [];
      } else {
        const studentById = new Map((students || []).map((s) => [s.id, s]));
        rows = sessionEvents.map((r, idx) => {
          const st = studentById.get(r.studentId);
          const amt = Number(r.amount) || 0;
          totalCollected += amt;
          return [
            idx + 1,
            r.receiptNumber || r.id || '—',
            parseReportRecordDate(r.receiptDate || r.transactionDate || r.receivedOn) || '—',
            st?.admissionNo || (r as any).admissionNo || '—',
            st?.name || (r as any).studentName || r.studentId || '—',
            r.paymentMode || 'Cash',
            amt,
            (r as any).collectedBy || (r as any).createdBy || (r as any).updatedBy || 'System',
            r.status || 'posted',
          ];
        });
      }
      break;
    }
    case 'transport-audit': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Class & Section', 'Bus Route', 'Bus Stop', 'Monthly Charge', 'Annual Estimate', 'Amount Received'];
      const list = studentList.filter(student => student.transportEnrolled || (student as any).busRoute || (student as any).busStop || Number((student as any).transportFee) > 0 || Number(student.transportFare) > 0);
      rows = list.map((student, index) => {
        const summary = getSummary(student);
        const transportHead = summary.heads.find(head => head.isTransport);
        const monthly = Number(student.transportFare) || Number((student as any).transportMonthlyFare) || Number((student as any).transportFee) || 0;
        const annualDemand = transportHead?.dueAmount ?? monthly * 11;
        const received = transportHead?.paidAmount ?? 0;
        totalDemand += annualDemand; totalCollected += received; totalOutstanding += Math.max(0, annualDemand - received);
        return [index + 1, student.admissionNo || '—', student.name, getClassLabel(student),
        (student as any).busRoute || '—', (student as any).busStop || '—', monthly, annualDemand, received];
      });
      break;
    }
    case 'fee-due': {
      headers = [
        'S.No.',
        'Admission No.',
        'Roll No.',
        'Student Name',
        'Father Name',
        'Mother Name',
        'DOB',
        'Mobile No.',
        'Class & Section',
        'Fee Month',
        'Due Amount (₹)',
        'Late Fine (₹)',
        'Percentage',
      ];
      const dueStudents = [...studentList].sort((a, b) => {
        const demandA = getStudentDemand(a);
        const demandB = getStudentDemand(b);
        if (demandB !== demandA) return demandB - demandA;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      rows = dueStudents.map((student, index) => {
        const demand = getStudentDemand(student);
        const paid = getStudentPaid(student);
        const summary = getSummary(student);
        const balance = Math.max(0, demand - paid);
        const lateFine = summary.effectiveFine || 0;
        const percentage = demand > 0 ? Math.round((paid / demand) * 100) : 0;
        totalDemand += demand;
        totalCollected += paid;
        totalOutstanding += balance;
        return [
          index + 1,
          student.admissionNo || '—',
          (student as any).rollNo || '—',
          student.name || '—',
          student.fatherName || '—',
          (student as any).motherName || '—',
          (student as any).dob || '—',
          student.phoneNumber || '—',
          getClassLabel(student),
          session,
          balance,
          lateFine,
          percentage,
        ];
      });
      break;
    }
    case 'reverse-fee': {
      headers = [
        'S.No.',
        'Adm.No.',
        'Rec. No.',
        'Student Name',
        "Father's Name",
        'Class & Section',
        'Amount (₹)',
        'Reverse On',
        'Reverse By'
      ];
      // Live receipts that have been cancelled, reversed, or refunded
      let undatedReversals = 0;
      for (const receipt of receipts || []) {
        const reversal = receipt as StudentReceipt & { reversedAt?: string; reversedBy?: string };
        const status = String(receipt.status || '').toLowerCase();
        if (!(status.includes('cancel') || status.includes('reverse') || status.includes('refund'))) continue;
        const reversalDate = parseReportRecordDate(receipt.cancelledAt || reversal.reversedAt);
        if (!reversalDate) {
          undatedReversals++;
          continue;
        }
        if (!allSessions && (!selectedPeriod || reversalDate < selectedPeriod.from || reversalDate > selectedPeriod.to)) continue;
        const student = studentList.find(s => s.id === receipt.studentId);
        const amount = Number(receipt.amountPaid ?? receipt.amount) || 0;
        totalCollected += amount;
        totalDemand += amount;
        rows.push([
          rows.length + 1,
          student?.admissionNo || receipt.admissionNo || '—',
          receipt.receiptNo || receipt.receiptNumber || '—',
          student?.name || receipt.studentName || '—',
          student?.fatherName || '—',
          student ? getClassLabel(student) : '—',
          amount,
          parseSafeDate(reversalDate)?.toLocaleDateString('en-IN') || '—',
          receipt.cancelledBy || reversal.reversedBy || '—',
        ]);
      }
      if (undatedReversals) warnings.push(`${undatedReversals} reversal(s) were excluded because their event dates are missing or invalid.`);
      break;
    }
    case 'monthly-pending': {
      headers = [
        'Class',
        'Total Strength',
        'April (₹)',
        'May (₹)',
        'June (₹)',
        'July (₹)',
        'August (₹)',
        'September (₹)',
        'October (₹)',
        'November (₹)',
        'December (₹)',
        'January (₹)',
        'February (₹)',
        'March (₹)',
        'Total Pending (₹)'
      ];
      classList.forEach((cf) => {
        const classStudents = studentList.filter(s => s.classId === cf.id);
        const strength = classStudents.length;
        if (strength === 0) return;

        let classTotalPending = 0;
        const monthlyPending = new Array(12).fill(0);

        classStudents.forEach(student => {
          const summary = getSummary(student);
          const demand = summary.grossDues > 0 ? (summary.grossDues - summary.approvedDiscount + summary.effectiveFine) : getStudentDemand(student);
          const paid = summary.paidAmount > 0 ? summary.paidAmount : getStudentPaid(student);
          const balance = Math.max(0, demand - paid);
          classTotalPending += balance;

          if (balance > 0) {
            const monthWise = (summary as any).monthlyBalances as number[] | undefined;
            if (Array.isArray(monthWise) && monthWise.length === 12) {
              for (let m = 0; m < 12; m++) {
                monthlyPending[m] += Math.max(0, Number(monthWise[m] || 0));
              }
            } else {
              // Deterministic paise-safe remainder allocation across 12 months so sum equals exact balance
              const totalPaise = Math.round(balance * 100);
              const basePaise = Math.floor(totalPaise / 12);
              let remainderPaise = totalPaise - basePaise * 12;
              for (let m = 0; m < 12; m++) {
                const extra = remainderPaise > 0 ? 1 : 0;
                if (remainderPaise > 0) remainderPaise -= 1;
                monthlyPending[m] += (basePaise + extra) / 100;
              }
            }
          }
        });

        totalDemand += classTotalPending;
        totalOutstanding += classTotalPending;

        rows.push([
          cf.name,
          strength,
          ...monthlyPending,
          classTotalPending
        ]);
      });
      break;
    }
    case 'daily-collection': {
      headers = [
        '#',
        'Date',
        'Tuition Fee (₹)',
        'Annual Charges (₹)',
        'Transport Fee (₹)',
        'Late Fine (₹)',
        'Total Collection (₹)',
        'Cash (₹)',
        'UPI / Online (₹)',
        'Cheque (₹)',
        'NEFT / Bank (₹)'
      ];
      const dateMap = new Map<string, {
        date: string;
        timestamp: number;
        tuition: number;
        annual: number;
        transport: number;
        fine: number;
        total: number;
        cash: number;
        upi: number;
        cheque: number;
        neft: number;
      }>();

      receiptList.forEach(r => {
        const rawDate = (r as any).receiptDate || r.transactionDate || r.receivedOn;
        if (!rawDate) return;
        const d = parseSafeDate(rawDate);
        if (!d) return;
        const dateKey = d.toLocaleDateString('en-IN');
        const entry = dateMap.get(dateKey) || {
          date: dateKey,
          timestamp: d.getTime(),
          tuition: 0,
          annual: 0,
          transport: 0,
          fine: 0,
          total: 0,
          cash: 0,
          upi: 0,
          cheque: 0,
          neft: 0
        };

        const amt = Number(r.amount) || Number(r.amountPaid) || 0;
        entry.total += amt;

        if (Array.isArray(r.items) && r.items.length > 0) {
          r.items.forEach(item => {
            const hName = String(item.headName || '').toLowerCase();
            const hAmt = Number(item.paidAmount) || 0;
            if (hName.includes('tuition')) entry.tuition += hAmt;
            else if (hName.includes('annual')) entry.annual += hAmt;
            else if (hName.includes('transport') || hName.includes('bus') || hName.includes('van')) entry.transport += hAmt;
            else if (hName.includes('fine') || hName.includes('late')) entry.fine += hAmt;
            else entry.tuition += hAmt;
          });
        } else {
          entry.tuition += amt;
        }

        const mode = String(r.mode || r.paymentMode || '').toLowerCase();
        if (mode.includes('cash')) entry.cash += amt;
        else if (mode.includes('upi') || mode.includes('online')) entry.upi += amt;
        else if (mode.includes('cheque')) entry.cheque += amt;
        else if (mode.includes('neft') || mode.includes('bank') || mode.includes('transfer')) entry.neft += amt;
        else entry.cash += amt;

        dateMap.set(dateKey, entry);
      });

      const sortedDates = Array.from(dateMap.values()).sort((a, b) => b.timestamp - a.timestamp);
      rows = sortedDates.map((item, idx) => {
        totalCollected += item.total;
        totalDemand += item.total;
        return [
          idx + 1,
          item.date,
          item.tuition,
          item.annual,
          item.transport,
          item.fine,
          item.total,
          item.cash,
          item.upi,
          item.cheque,
          item.neft
        ];
      });
      break;
    }
    case 'fee-collection-audit': {
      headers = [
        'Sr.No',
        'Date',
        'Fee Type',
        'Rec.No',
        'Student Name',
        'Adm No',
        'Class & Sec',
        'Father Name',
        'Annual Charges (₹)',
        'Tuition Fee (₹)',
        'Transport Fee (₹)',
        'Late Fine (₹)',
        'Discount (₹)',
        'Mode',
        'Total (₹)'
      ];
      const sortedReceipts = [...receiptList].sort((a, b) =>
        new Date(b.transactionDate || b.receivedOn || 0).getTime() - new Date(a.transactionDate || a.receivedOn || 0).getTime()
      );
      rows = sortedReceipts.map((receipt, index) => {
        const student = studentList.find(s => s.id === receipt.studentId);
        const amount = Number(receipt.amount) || Number(receipt.amountPaid) || 0;
        totalCollected += amount;
        totalDemand += amount;

        let tuition = 0;
        let annual = 0;
        let transport = 0;
        let fine = 0;
        const discount = 0;

        if (Array.isArray(receipt.items) && receipt.items.length > 0) {
          receipt.items.forEach(item => {
            const hName = String(item.headName || '').toLowerCase();
            const hAmt = Number(item.paidAmount) || 0;
            if (hName.includes('tuition')) tuition += hAmt;
            else if (hName.includes('annual')) annual += hAmt;
            else if (hName.includes('transport') || hName.includes('bus') || hName.includes('van')) transport += hAmt;
            else if (hName.includes('fine') || hName.includes('late')) fine += hAmt;
            else tuition += hAmt;
          });
        } else {
          tuition = amount;
        }

        const dateObj = parseSafeDate((receipt as any).receiptDate || receipt.transactionDate || receipt.receivedOn);
        return [
          index + 1,
          dateObj ? dateObj.toLocaleDateString('en-IN') : '—',
          (receipt as any).feeType || 'FEE',
          receipt.receiptNo || receipt.receiptNumber || '—',
          student?.name || receipt.studentName || '—',
          student?.admissionNo || receipt.admissionNo || '—',
          student ? getClassLabel(student) : '—',
          student?.fatherName || '—',
          annual,
          tuition,
          transport,
          fine,
          discount,
          receipt.mode || receipt.paymentMode || 'Cash',
          amount
        ];
      });
      break;
    }
    default: {
      // Do not silently display archived/demo data for a requested live report.
      headers = ['Report Status'];
      rows = [['This report is not yet connected to a live Fee Hub data source.']];
      break;
    }
  }
  if (undatedReceiptIds.size) warnings.push(`${undatedReceiptIds.size} receipt(s) were excluded because their dates are missing or invalid.`);
  if (studentsWithoutPeriod && usesRoster) warnings.push(`${studentsWithoutPeriod} student record(s) lack a verified session and were excluded.`);
  if (reportId === 'classwise-summary' && !studentList.length && classList.some((course) => course.numberOfStudents > 0)) {
    warnings.push('Class registration counts exist, but no verified student roster is available for this session.');
  }
  const recoveryRate = totalDemand > 0 ? Math.round(totalCollected / totalDemand * 100) : 0;
  return {
    reportId, title: meta.title, branchName, branchAddress, session,
    generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    sourceType: 'live',
    headers,
    columnContracts: buildFeeReportColumnContracts(reportId, headers),
    rows,
    warnings,
    stats: {
      totalStudents: reportId === 'classwise-summary' ? totalClassStrength : activeStudentList.length,
      totalDemand,
      totalCollected,
      totalOutstanding,
      recoveryRate,
    }
  };
}

// Ingest user-uploaded spreadsheet (.xlsx or .xls)
export async function parseUploadedSpreadsheet(file: File, branchName: string): Promise<FeeReportData> {
  const buffer = await file.arrayBuffer();
  const textSample = new TextDecoder().decode(buffer.slice(0, 500));

  let rawTable: any[][] = [];
  if (textSample.includes('<html') || textSample.includes('<table')) {
    const fullText = new TextDecoder().decode(buffer);
    const trs = [...fullText.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
    for (const tr of trs) {
      const cells = [...tr[1].matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map(m =>
        m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
      );
      if (cells.length > 1 && cells.some(c => c.length > 0)) {
        rawTable.push(cells);
      }
    }
  } else {
    const wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    rawTable = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  }

  // Find header row
  let headerIndex = 0;
  for (let i = 0; i < Math.min(rawTable.length, 8); i++) {
    const row = rawTable[i];
    if (Array.isArray(row) && row.length >= 3 && !row.some(c => String(c).includes('<html') || String(c).includes('Date:') || String(c).includes('Time:'))) {
      headerIndex = i;
      break;
    }
  }

  const headerRow = rawTable[headerIndex] || ['Column 1', 'Column 2', 'Column 3'];
  const cleanHeaders = headerRow.map((h: any, idx: number) => String(h || `Column ${idx + 1}`).trim());
  const cleanRows = rawTable.slice(headerIndex + 1).filter(r => Array.isArray(r) && r.some(c => c !== '')).map(r => {
    return cleanHeaders.map((_, colIdx) => r[colIdx] ?? '');
  });

  return {
    reportId: 'custom',
    title: `Uploaded Audit: ${file.name.replace(/\.[^/.]+$/, '')}`,
    branchName,
    branchAddress: 'Uploaded Institutional Spreadsheet Audit Dataset',
    session: '2026-2027',
    generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    sourceType: 'uploaded',
    headers: cleanHeaders,
    columnContracts: buildUploadedFeeColumnContracts(cleanHeaders, cleanRows),
    rows: cleanRows,
    warnings: [
      'Uploaded workbook values have not been reconciled to institutional records.',
      'Financial totals are withheld until columns are mapped to an approved report contract.',
    ],
    stats: {
      totalStudents: cleanRows.length,
      totalDemand: 0,
      totalCollected: 0,
      totalOutstanding: 0,
      recoveryRate: 0,
    },
  };
}

export function buildFeeReportPayload(
  reportData: FeeReportData,
  branchName: string,
  session: string,
  qrCodeUrl?: string
): UniversalReportPayload {
  const columns: ReportColumn[] = reportData.columnContracts.map((contract, idx) => {
    const header = reportData.headers[idx] || contract.header;
    const lower = header.toLowerCase();
    const isCurrency = contract.type === 'currency';
    const isCount = contract.aggregation === 'count';
    const isRate = contract.type === 'percentage';

    const isCenter =
      lower.includes('sr') ||
      lower.includes('s.no') ||
      lower.includes('roll') ||
      lower.includes('class') ||
      lower.includes('section') ||
      lower.includes('status') ||
      lower.includes('date');

    return {
      ...contract,
      id: `col_${idx}`,
      header,
      align: (isCurrency || isCount || isRate) ? 'right' : isCenter ? 'center' : 'left',
    };
  });

  const strengthColIdx = reportData.columnContracts.findIndex(column => column.aggregation === 'count');
  const computedEnrolled = strengthColIdx >= 0
    ? reportData.rows.reduce((sum, row) => sum + toFeeNumber(row[strengthColIdx]), 0)
    : reportData.stats.totalStudents;

  const kpis: ReportKpi[] = [
    { label: 'Total Enrolled', value: computedEnrolled, color: 'blue' },
    { label: 'Total Demand', value: reportData.stats.totalDemand, color: 'blue', rawNumber: reportData.stats.totalDemand },
    { label: 'Realized Fees', value: reportData.stats.totalCollected, color: 'emerald', rawNumber: reportData.stats.totalCollected },
    { label: 'Outstanding Dues', value: reportData.stats.totalOutstanding, color: 'rose', rawNumber: reportData.stats.totalOutstanding },
    { label: 'Recovery Rate', value: `${reportData.stats.recoveryRate}%`, color: 'amber' },
  ];

  const qrPayload = qrCodeUrl || `https://sgpc-ledger.web.app/verify?type=FEE_AUDIT&branch=${encodeURIComponent(branchName)}&report=${encodeURIComponent(reportData.title)}&demand=${reportData.stats.totalDemand}&collected=${reportData.stats.totalCollected}&date=${reportData.generatedDate}`;

  // Totals are keyed by column id so a school template can hide, relabel or
  // reorder columns without shifting amounts into the wrong column.
  const calculatedTotals = computeFeeColumnTotals(reportData.columnContracts, reportData.rows);
  const totalsRow = calculatedTotals.invalidValueCount === 0
    ? buildFeeTotalsById(reportData.columnContracts, reportData.rows)
    : undefined;
  const warnings = [...(reportData.warnings || [])];
  if (calculatedTotals.invalidValueCount > 0) {
    warnings.push(`${calculatedTotals.invalidValueCount} invalid additive value(s) found; totals were withheld.`);
  }
  const incomplete = warnings.length > 0 || reportData.sourceType === 'uploaded';
  const reportNotes = [reportData.filterSummary, ...warnings].filter(Boolean);

  return {
    metadata: {
      title: reportData.title,
      subtitle: reportNotes.length
        ? `${incomplete ? 'Incomplete Fee Report' : 'Official Academic & Financial Audit Report'} | ${reportNotes.join(' | ')}`
        : `Official Academic & Financial Audit Report | Source: ${reportData.sourceType.toUpperCase()} DATA`,
      status: incomplete ? 'Incomplete report' : undefined,
      watermarkText: incomplete ? 'INCOMPLETE REPORT' : undefined,
      category: 'Fee Collection & Audit',
      branchName: branchName,
      branchAddress: reportData.branchAddress,
      sessionOrPeriod: session,
      generatedDate: reportData.generatedDate,
      includeQrCode: !incomplete,
      qrPayload: incomplete ? undefined : qrPayload,
      kpis,
      signatories: incomplete ? [] : [
        { title: 'Bursar / Cashier', designation: 'Fee Counter' },
        { title: 'Superintendent / Accountant', designation: 'Audit Section' },
        { title: 'Principal / Director', designation: 'Head of Institution' },
      ],
    },
    tableData: {
      columns,
      rows: reportData.rows,
      totalsRow,
    },
    filename: `${reportData.title}_${session}`,
    orientation: columns.length > 7 ? 'landscape' : 'portrait',
  };
}

// Export formatted Excel (.xlsx) using universal standard
export function exportReportToExcel(reportData: FeeReportData, branchName: string, session: string) {
  const payload = buildFeeReportPayload(reportData, branchName, session);
  downloadExcelReport(payload);
}

// Export formatted PDF with QR Code and SGPC Banner using universal standard
export async function exportReportToPdf(
  reportData: FeeReportData,
  branchName: string,
  session: string,
  _qrCodeUrl?: string,
  branchId?: string,
  overrides?: {
    paperSize?: 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal';
    orientation?: 'auto' | 'portrait' | 'landscape';
    fontSize?: number; marginLeft?: number; marginRight?: number;
    showHeader?: boolean; showFooter?: boolean; zebraStriping?: boolean; headerBgColor?: string;
  },
  mode: 'download' | 'preview' = 'download',
) {
  const payload = buildFeeReportPayload(reportData, branchName, session);
  // Fee Hub uses the shared PDF builder directly, so explicitly pass through the
  // same branch-scoped School Customization template used by the central report context.
  const reportDef = findReportDefinitionByTitle(reportData.title);
  const templateReportId = FEE_REPORT_TEMPLATE_IDS[reportData.reportId as FeeReportCategory] || reportDef?.id;
  if (templateReportId) {
    try {
      const { getReportTemplate } = await import('@/lib/report-designer/template-store');
      const template = await getReportTemplate(templateReportId, branchId || 'global');
      if (template) {
        const pdf = template.pdf;
        payload.orientation = pdf.orientation === 'auto' ? payload.orientation : pdf.orientation;
        payload.metadata.pdfCustomization = {
          paperSize: pdf.paperSize,
          marginTop: pdf.marginTop, marginBottom: pdf.marginBottom,
          marginLeft: pdf.marginLeft, marginRight: pdf.marginRight,
          showHeader: pdf.showHeader, showFooter: pdf.showFooter,
          showPageNumber: pdf.showPageNumber, pageNumberFormat: pdf.pageNumberFormat,
          customHeaderText: pdf.customHeaderText, customFooterText: pdf.customFooterText,
          confidentialityNotice: pdf.confidentialityNotice,
          schoolName: pdf.schoolName, address: pdf.address, phone: pdf.phone, email: pdf.email,
          headerBgColor: pdf.headerBgColor, headerTextColor: pdf.headerTextColor, headerAccentColor: pdf.headerAccentColor,
          showReportingPeriod: pdf.showReportingPeriod, showGeneratedDate: pdf.showGeneratedDate,
          fontSize: pdf.fontSize, headerFontSize: pdf.headerFontSize, rowHeight: pdf.rowHeight,
          tableHeaderBgColor: pdf.tableHeaderBgColor, tableHeaderTextColor: pdf.tableHeaderTextColor,
          tableBorderColor: pdf.tableBorderColor, tableBorderWidth: pdf.tableBorderWidth,
          zebraStriping: pdf.zebraStriping, zebraColor: pdf.zebraColor,
          showGrandTotals: pdf.showGrandTotals, totalsBgColor: pdf.totalsBgColor,
          totalsTextColor: pdf.totalsTextColor,
        };
        if (pdf.watermarkText && payload.metadata.status !== 'Incomplete report') payload.metadata.watermarkText = pdf.watermarkText;
        if (pdf.signatories?.length && payload.metadata.status !== 'Incomplete report') payload.metadata.signatories = pdf.signatories.map((sig) => ({
          title: sig.title, name: sig.name, designation: sig.designation,
        }));
        const configuredColumns = [...pdf.columns].filter((column) => column.visible).sort((a, b) => a.order - b.order);
        const allConfiguredColumns = [...pdf.columns].sort((a, b) => a.order - b.order);
        // Fee reports are generated per report shape while a saved template may
        // belong to a differently shaped report. Applying that template would
        // hide or relabel real columns, so overrides only apply on a 1:1 match.
        const templateMatchesReportShape = allConfiguredColumns.length === payload.tableData.columns.length;
        if (configuredColumns.length && payload.tableData.columns.length && reportData.reportId !== 'student-register' && templateMatchesReportShape) {
          const sourceColumns = payload.tableData.columns;
          const mappedColumns: ReportColumn[] = [];
          for (const column of configuredColumns) {
            const source = sourceColumns.find((sourceItem) => sourceItem.id === column.id);
            if (source) {
              mappedColumns.push({
                ...source,
                header: column.customHeader || source.header,
                align: column.align || source.align,
                width: column.width || source.width,
              });
            }
          }
          if (mappedColumns.length) {
            // Rows are positional arrays, so they must be re-indexed with the
            // columns; otherwise every value shifts under the wrong header.
            payload.tableData.rows = remapReportRowsToColumns(sourceColumns, mappedColumns, payload.tableData.rows);
            payload.tableData.columns = mappedColumns;
            if (new Set(mappedColumns.map(({ id }) => id)).size < sourceColumns.length) {
              payload.metadata.status = payload.metadata.status === 'Incomplete report' ? 'Incomplete partial extract' : 'Partial extract';
              payload.metadata.watermarkText = 'PARTIAL EXTRACT';
              payload.metadata.includeQrCode = false;
              payload.metadata.signatories = [];
            }
          }
        }
        if (pdf.showGrandTotals === false) payload.tableData.totalsRow = undefined;
      }
    } catch (error) {
      console.warn('Fee Hub PDF customization could not be loaded; using standard report styling.', error);
    }
  }
  if (overrides) {
    payload.orientation = overrides.orientation || payload.orientation;
    payload.metadata.pdfCustomization = { ...payload.metadata.pdfCustomization, ...overrides };
  }
  if (mode === 'preview') {
    openPdfDesignerWorkspace({
      title: payload.metadata.title,
      fileName: payload.filename + '.pdf',
      pdfBytes: await buildPdfReportBytes(payload),
    });
  } else {
    await downloadPdfReport(payload);
  }
}
