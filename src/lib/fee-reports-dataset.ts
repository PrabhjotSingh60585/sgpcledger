import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { generateQrDataUrl } from '@/lib/qr-code';
import type { Student, StudentReceipt, ClassFee, FeeStructure } from '@/lib/types';
import { downloadPdfReport, downloadExcelReport } from '@/lib/reporting';
import type { ReportColumn, ReportKpi, UniversalReportPayload } from '@/lib/reporting';
import { findReportDefinitionByTitle, getReportDefinition } from '@/lib/report-designer/report-registry';
import { getReportTemplate } from '@/lib/report-designer/template-store';

export const FEE_REPORT_TEMPLATE_IDS: Partial<Record<FeeReportCategory, string>> = {
  'sgpc-comparative-2025-26': 'fee_hub_sgpc-comparative-2025-26',
  'sgpc-session-2024-25': 'fee_hub_sgpc-session-2024-25',
  'classwise-summary': 'fee_hub_classwise-summary',
  'student-register': 'fee_hub_student-register',
  'paid-unpaid': 'fee_hub_paid-unpaid',
  'headwise-collection': 'fee_hub_headwise-collection',
  'discount-register': 'fee_hub_discount-register',
  'cheque-list': 'fee_hub_cheque-list',
  'transport-audit': 'fee_hub_transport-audit',
  'previous-dues': 'fee_hub_previous-dues',
  'receipt-report': 'fee_hub_receipt-report',
  'fee-activity': 'fee_hub_fee-activity',
  'student-fee-ledger': 'fee_hub_student-fee-ledger',
  'late-fee-register': 'fee_hub_late-fee-register',
  'fee-refunds-adjustments': 'fee_hub_fee-refunds-adjustments',
  'monthly-collection-trends': 'fee_hub_monthly-collection-trends',
  'scholarships-concessions': 'fee_hub_scholarships-concessions',
};

export type FeeReportCategory = 
  | 'sgpc-comparative-2025-26'
  | 'sgpc-session-2024-25'
  | 'classwise-summary'
  | 'student-register'
  | 'paid-unpaid'
  | 'headwise-collection'
  | 'discount-register'
  | 'cheque-list'
  | 'transport-audit'
  | 'previous-dues'
  | 'fee-activity'
  | 'receipt-report'
  | 'student-fee-ledger'
  | 'late-fee-register'
  | 'fee-refunds-adjustments'
  | 'monthly-collection-trends'
  | 'scholarships-concessions';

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
    id: 'sgpc-comparative-2025-26',
    title: 'Overall Fee Report',
    shortTitle: 'Overall Report',
    sourceFile: 'Live Fee Hub · Overall Summary',
    description: 'Overall fee demand, collections, outstanding balances and recovery calculated from active Fee Hub records.',
    badge: 'Overall Report',
    accentColor: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'sgpc-session-2024-25',
    title: 'General Fee Report',
    shortTitle: 'General Fee Report',
    sourceFile: 'Live Fee Hub · General Fees',
    description: 'General fee collection and receipt details generated from current Fee Hub records.',
    badge: 'General Fees',
    accentColor: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
  },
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
    title: 'Student Fee Register & Collection Log',
    shortTitle: 'Fee Register',
    sourceFile: 'Student Fee Register.xlsx',
    description: 'Itemized transaction-by-transaction receipt register detailing payment mode, student details, and arrears.',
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
    id: 'previous-dues',
    title: 'Current Outstanding Dues Register',
    shortTitle: 'Outstanding Dues',
    sourceFile: 'Live Fee Hub · Student Balances',
    description: 'Current demand, paid amount and remaining balance calculated from active student and fee records.',
    badge: 'Arrears Ageing',
    accentColor: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
  },
  {
    id: 'receipt-report',
    title: 'Receipt Report',
    shortTitle: 'Receipt Report',
    sourceFile: 'Live Fee Hub · Receipt Head Breakdown',
    description: 'Receipt-wise cash and online payment totals split across every fee head, with a grand total for each receipt.',
    badge: 'Receipt Report',
    accentColor: 'text-teal-500 bg-teal-500/10 border-teal-500/20',
  },
  {
    id: 'fee-activity',
    title: 'Fee Activity Audit Trail',
    shortTitle: 'Fee Activity',
    sourceFile: 'Live Fee Hub · Audit events',
    description: 'Receipt-based fee activity register from live Fee Hub data; system audit events are not included unless a dedicated audit source is connected.',
    badge: 'Security Trail',
    accentColor: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
  },
  {
    id: 'student-fee-ledger',
    title: 'Individual Student Fee Ledger',
    shortTitle: 'Student Fee Ledger',
    sourceFile: 'Live Fee Hub · Student Assessments & Receipts',
    description: 'Student-wise assessment and receipt history with a running balance calculated from active fee structures and receipts.',
    badge: 'Student Ledger',
    accentColor: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
  },
  {
    id: 'late-fee-register',
    title: 'Late Fee & Penalties Register',
    shortTitle: 'Late Fees',
    sourceFile: 'Live Fee Hub · Student Fee Profiles',
    description: 'Fine and waiver amounts recorded on student profiles, including waiver reasons and current status.',
    badge: 'Fine Register',
    accentColor: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
  },
  {
    id: 'fee-refunds-adjustments',
    title: 'Fee Refunds & Adjustments Report',
    shortTitle: 'Refunds & Adjustments',
    sourceFile: 'Live Fee Hub · Cancelled Receipt Review',
    description: 'Review cancelled receipts and identify items requiring refund verification. A cancelled receipt is not treated as proof of a completed refund.',
    badge: 'Refund Review',
    accentColor: 'text-orange-500 bg-orange-500/10 border-orange-500/20',
  },
  {
    id: 'monthly-collection-trends',
    title: 'Monthly Fee Collection Trends',
    shortTitle: 'Monthly Trends',
    sourceFile: 'Live Fee Hub · Active Receipts',
    description: 'Month-by-month fee collections grouped by recorded payment mode, with receipt counts and totals.',
    badge: 'Collection Trends',
    accentColor: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
  },
  {
    id: 'scholarships-concessions',
    title: 'Fee Concessions & Scholarships Report',
    shortTitle: 'Scholarships',
    sourceFile: 'Live Fee Hub · Student Concession & Scholarship Fields',
    description: 'Student concession settings and recorded scholarship indicators. Approval details and scholarship amounts are shown only when recorded.',
    badge: 'Concessions',
    accentColor: 'text-violet-500 bg-violet-500/10 border-violet-500/20',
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
  headers: string[];
  rows: (string | number)[][];
  stats: {
    totalStudents: number;
    totalDemand: number;
    totalCollected: number;
    totalOutstanding: number;
    recoveryRate: number;
  };
}

const safeNumber = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const cleaned = String(val).replace(/[₹,$,\s%]/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
};

// Transform pre-parsed raw Excel rows into structured report data
// Compute live report directly from active Firestore collections
// Compute live reports exclusively from active Fee Hub collections.
export function generateLiveDatabaseReport(
  reportId: FeeReportCategory,
  students: Student[],
  receipts: StudentReceipt[],
  classFees: ClassFee[],
  feeStructures: FeeStructure[],
  branchName: string = '',
  session: string = '2026-2027'
): FeeReportData {
  const meta = FEE_REPORT_DEFINITIONS.find(m => m.id === reportId)!;
  const branchAddress = 'Live data from Fee Hub';
  const studentList = students || [];
  const receiptList = receipts || [];
  const classList = classFees || [];
  const structureList = feeStructures || [];
  const noDataStats = { totalStudents: studentList.length, totalDemand: 0, totalCollected: 0, totalOutstanding: 0, recoveryRate: 0 };
  let headers: string[] = [];
  let rows: (string | number)[][] = [];
  let totalDemand = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  const getStudentGrossFee = (student: Student) => {
    const structure = structureList.find(fs => fs.classId === student.classId && fs.section === student.section)
      || structureList.find(fs => fs.classId === student.classId);
    if (structure?.heads?.length) {
      return structure.heads.reduce((sum, head) =>
        sum + Object.values(head.monthlyAmounts || {}).reduce((sub, amount) => sub + (Number(amount) || 0), 0), 0);
    }
    const classFee = classList.find(cf => cf.id === student.classId);
    return (classFee?.fees || []).reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
  };
  const getStudentDiscount = (student: Student, gross = getStudentGrossFee(student)) => {
    if (student.discountType === 'Percentage' && Number(student.discountValue) > 0) return Math.min(gross, Math.round(gross * Number(student.discountValue) / 100));
    if (student.discountType === 'Fixed' && Number(student.discountValue) > 0) return Math.min(gross, Number(student.discountValue));
    return 0;
  };
  const getStudentDemand = (student: Student) => {
    const gross = getStudentGrossFee(student);
    const discount = getStudentDiscount(student, gross);
    const fine = student.fineWaived ? 0 : Number(student.fineAmount || student.lateFine || 0);
    return Math.max(0, gross - discount + fine);
  };
  const getStudentPaid = (studentId: string) => receiptList
    .filter(receipt => receipt.studentId === studentId)
    .reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0);
  const getStudentClass = (student: Student) => classList.find(cf => cf.id === student.classId)?.name || 'N/A';

  switch (reportId) {
    case 'sgpc-comparative-2025-26':
    case 'classwise-summary': {
      headers = ['Class', 'Section', 'Enrolled Strength', 'Expected Amount', 'Collected Amount', 'Balance Amount', 'Recovery Rate'];
      if (classList.length > 0) {
        rows = classList.map(cf => {
          const classStudents = studentList.filter(student => student.classId === cf.id && (!cf.section || student.section === cf.section));
          const count = classStudents.length || cf.numberOfStudents || 0;
          const perStudentFee = (cf.fees || []).reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
          const structuredDemand = classStudents.reduce((sum, student) => sum + getStudentDemand(student), 0);
          const expected = classStudents.length ? structuredDemand : perStudentFee * count;
          const ids = new Set(classStudents.map(student => student.id));
          const collected = receiptList.filter(receipt => ids.has(receipt.studentId)).reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0);
          const balance = Math.max(0, expected - collected);
          totalDemand += expected; totalCollected += collected; totalOutstanding += balance;
          return [cf.name, cf.section || '—', count, expected, collected, balance, expected > 0 ? `${Math.round(collected / expected * 100)}%` : '—'];
        });
        // Include students whose class/section is not represented in Class Management.
        const unmatchedStudents = studentList.filter(student =>
          !classList.some(cf => cf.id === student.classId && (!cf.section || cf.section === student.section))
        );
        unmatchedStudents.forEach(student => {
          const demand = getStudentDemand(student);
          const paid = getStudentPaid(student.id);
          const balance = Math.max(0, demand - paid);
          totalDemand += demand; totalCollected += paid; totalOutstanding += balance;
          rows.push([getStudentClass(student), student.section || '—', 1, demand, paid, balance, demand > 0 ? `${Math.round(paid / demand * 100)}%` : '—']);
        });
      } else {
        // A live student must still appear even if class setup is incomplete.
        rows = studentList.map(student => {
          const demand = getStudentDemand(student);
          const paid = getStudentPaid(student.id);
          const balance = Math.max(0, demand - paid);
          totalDemand += demand; totalCollected += paid; totalOutstanding += balance;
          return [getStudentClass(student), student.section || '—', 1, demand, paid, balance, demand > 0 ? `${Math.round(paid / demand * 100)}%` : '—'];
        });
      }
      break;
    }
    case 'sgpc-session-2024-25':
    case 'student-register': {
      // General Fee Report must still show live students when no receipts have been posted yet.
      headers = ['S.No', 'Admission No.', 'Student Name', 'Parent Name', 'Class & Section', 'Fee Demand', 'Paid Amount', 'Outstanding Balance', 'Latest Receipt Date', 'Receipt No.', 'Payment Mode'];
      const sortedStudents = [...studentList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      rows = sortedStudents.map((student, index) => {
        const demand = getStudentDemand(student);
        const studentReceipts = receiptList
          .filter(receipt => receipt.studentId === student.id)
          .sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime());
        const paid = studentReceipts.reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0);
        const latestReceipt = studentReceipts[0];
        const balance = Math.max(0, demand - paid);
        totalDemand += demand;
        totalCollected += paid;
        totalOutstanding += balance;
        return [
          index + 1, student.admissionNo || '—', student.name || '—', student.fatherName || '—',
          `${getStudentClass(student)} ${student.section || ''}`.trim(),
          demand, paid, balance,
          latestReceipt?.transactionDate ? new Date(latestReceipt.transactionDate).toLocaleDateString('en-IN') : '—',
          latestReceipt?.receiptNo || '—', latestReceipt?.mode || '—'
        ];
      });
      // Keep receipt-only records visible too if a receipt exists for a student no longer in the roster.
      const knownStudentIds = new Set(studentList.map(student => student.id));
      receiptList.filter(receipt => !knownStudentIds.has(receipt.studentId)).forEach(receipt => {
        const paid = Number(receipt.amount) || 0;
        totalCollected += paid;
        rows.push([
          rows.length + 1, '—', 'Record unavailable', '—', '—', 0, paid, 0,
          receipt.transactionDate ? new Date(receipt.transactionDate).toLocaleDateString('en-IN') : '—',
          receipt.receiptNo || '—', receipt.mode || '—'
        ]);
      });
      break;
    }
    case 'paid-unpaid': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Parent Name', 'Class & Section', 'Contact', 'Fee Demand', 'Paid Amount', 'Dues Balance', 'Status'];
      rows = studentList.map((student, index) => {
        const demand = getStudentDemand(student);
        const paid = getStudentPaid(student.id);
        const balance = Math.max(0, demand - paid);
        const status = demand <= 0 ? 'NO FEE SETUP' : paid >= demand ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
        totalDemand += demand; totalCollected += paid; totalOutstanding += balance;
        return [index + 1, student.admissionNo || '—', student.name, student.fatherName || '—',
          `${getStudentClass(student)} ${student.section || ''}`.trim(), student.phoneNumber || '—', demand, paid, balance, status];
      });
      break;
    }
    case 'headwise-collection': {
      headers = ['Fee Head', 'Configured Demand', 'Collected Receipts', 'Estimated Balance', 'Recovery Rate'];
      const headMap = new Map<string, { demand: number; collected: number }>();
      structureList.forEach(structure => {
        const matched = studentList.filter(student => student.classId === structure.classId && (!structure.section || student.section === structure.section));
        (structure.heads || []).forEach(head => {
          const label = head.name || 'Unnamed fee head';
          const perStudent = Object.values(head.monthlyAmounts || {}).reduce((sum, amount) => sum + (Number(amount) || 0), 0);
          const entry = headMap.get(label) || { demand: 0, collected: 0 };
          entry.demand += perStudent * matched.length;
          headMap.set(label, entry);
        });
      });
      // Use the receipt items that explicitly identify fee-head amounts; never estimate a split.
      receiptList.forEach(receipt => (receipt.items || []).forEach(item => {
        const entry = headMap.get(item.headName);
        if (entry) entry.collected += Number(item.paidAmount) || 0;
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
      const headNames = Array.from(new Set(receiptList.flatMap(receipt =>
        (receipt.items || []).map(item => String(item.headName || '').trim()).filter(Boolean)
      ))).sort((a, b) => a.localeCompare(b));
      const paymentModes = Array.from(new Set(receiptList.map(receipt => String(receipt.mode || 'Other').trim() || 'Other')))
        .sort((a, b) => a.localeCompare(b));
      const isCashMode = (mode: string) => /^cash$/i.test(mode);
      const onlineModes = paymentModes.filter(mode => !isCashMode(mode));
      headers = [
        'Receipt No.', 'Date', 'Student Name', 'Class & Section',
        ...headNames.map(head => 'Cash · ' + head),
        ...onlineModes.flatMap(mode => headNames.map(head => mode + ' · ' + head)),
        'Grand Total'
      ];
      const sortedReceipts = [...receiptList].sort((a, b) =>
        new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime()
      );
      rows = sortedReceipts.map(receipt => {
        const student = studentList.find(item => item.id === receipt.studentId);
        const mode = String(receipt.mode || 'Other').trim() || 'Other';
        const itemAmounts = new Map<string, number>();
        (receipt.items || []).forEach(item => {
          const head = String(item.headName || '').trim();
          if (head) itemAmounts.set(head, (itemAmounts.get(head) || 0) + (Number(item.paidAmount) || 0));
        });
        const itemTotal = Array.from(itemAmounts.values()).reduce((sum, amount) => sum + amount, 0);
        const receiptAmount = Number(receipt.amount) || 0;
        const effectiveTotal = receiptAmount || itemTotal;
        const headValues = headNames.map(head => itemAmounts.get(head) || 0);
        const cashValues = headNames.map((head, index) => isCashMode(mode) ? headValues[index] : 0);
        const paymentValues = onlineModes.flatMap(paymentMode =>
          headNames.map((head, index) => paymentMode === mode ? headValues[index] : 0)
        );
        totalCollected += effectiveTotal;
        return [
          receipt.receiptNo || '—',
          receipt.transactionDate ? new Date(receipt.transactionDate).toLocaleDateString('en-IN') : '—',
          student?.name || 'Record unavailable',
          student ? `${getStudentClass(student)} ${student.section || ''}`.trim() : '—',
          ...cashValues,
          ...paymentValues,
          effectiveTotal
        ];
      });
      totalDemand = totalCollected;
      break;
    }
    case 'cheque-list': {
      headers = ['S.No', 'Date', 'Receipt No.', 'Student ID', 'Payment Mode', 'Amount'];
      const chequeReceipts = receiptList.filter(receipt => /cheque/i.test(String(receipt.mode || '')));
      rows = chequeReceipts.map((receipt, index) => {
        const amount = Number(receipt.amount) || 0;
        totalCollected += amount;
        return [index + 1, receipt.transactionDate ? new Date(receipt.transactionDate).toLocaleDateString('en-IN') : '—', receipt.receiptNo || '—', receipt.studentId, receipt.mode || '—', amount];
      });
      totalDemand = totalCollected;
      break;
    }
    case 'previous-dues': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Class & Section', 'Current Demand', 'Paid Amount', 'Current Balance'];
      rows = studentList.map((student, index) => {
        const demand = getStudentDemand(student);
        const paid = getStudentPaid(student.id);
        const balance = Math.max(0, demand - paid);
        totalDemand += demand; totalCollected += paid; totalOutstanding += balance;
        return [index + 1, student.admissionNo || '—', student.name, `${getStudentClass(student)} ${student.section || ''}`.trim(), demand, paid, balance];
      });
      break;
    }
    case 'discount-register': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Parent Name', 'Class & Section', 'Concession Category', 'Gross Fee', 'Discount Amount', 'Net Demand', 'Approval Reference'];
      rows = studentList.filter(student => Number(student.discountValue || 0) > 0 || Boolean(student.discountName)).map((student, index) => {
        const gross = getStudentGrossFee(student);
        const discount = getStudentDiscount(student, gross);
        const net = Math.max(0, gross - discount);
        totalDemand += gross; totalCollected += discount; totalOutstanding += net;
        return [index + 1, student.admissionNo || '—', student.name || '—', student.fatherName || '—', `${getStudentClass(student)} ${student.section || ''}`.trim(), student.discountName || student.discountType || 'Concession', gross, discount, net, 'Not recorded in student fee profile'];
      });
      break;
    }
    case 'fee-activity': {
      headers = ['Date & Time', 'Activity', 'Receipt No.', 'Student Name', 'Class & Section', 'Payment Mode', 'Amount', 'Status', 'Reference'];
      rows = [...receiptList].sort((a, b) => new Date(b.transactionDate || b.createdAt || 0).getTime() - new Date(a.transactionDate || a.createdAt || 0).getTime()).map(receipt => {
        const student = studentList.find(item => item.id === receipt.studentId);
        const amount = Number(receipt.amount) || 0;
        totalCollected += amount;
        return [receipt.transactionDate || receipt.createdAt || '—', 'Fee receipt recorded', receipt.receiptNo || '—', student?.name || receipt.studentName || 'Record unavailable', student ? `${getStudentClass(student)} ${student.section || ''}`.trim() : `${receipt.className || ''} ${receipt.section || ''}`.trim() || '—', receipt.mode || '—', amount, receipt.status || receipt.onlinePaymentStatus || 'Recorded', receipt.referenceNo || receipt.transactionId || receipt.id];
      });
      totalDemand = totalCollected;
      break;
    }
    case 'student-fee-ledger': {
      headers = ['Date', 'Admission No.', 'Student Name', 'Class & Section', 'Reference', 'Particulars', 'Fee Billed', 'Fee Paid', 'Running Balance'];
      const ledgerRows: (string | number)[][] = [];
      const sortedStudents = [...studentList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      sortedStudents.forEach(student => {
        const demand = getStudentDemand(student);
        let balance = demand;
        const classSection = `${getStudentClass(student)} ${student.section || ''}`.trim();
        ledgerRows.push(['Session assessment', student.admissionNo || '—', student.name || '—', classSection, student.feeStructureId || student.classId || '—', 'Calculated fee demand', demand, 0, balance]);
        totalDemand += demand;
        const studentReceipts = receiptList.filter(receipt => receipt.studentId === student.id).sort((a, b) => new Date(a.transactionDate || a.createdAt || 0).getTime() - new Date(b.transactionDate || b.createdAt || 0).getTime());
        studentReceipts.forEach(receipt => {
          const paid = Number(receipt.amount) || 0;
          balance = Math.max(0, balance - paid);
          totalCollected += paid;
          ledgerRows.push([receipt.transactionDate || receipt.createdAt || '—', student.admissionNo || '—', student.name || '—', classSection, receipt.receiptNo || receipt.referenceNo || receipt.id, receipt.narration || `Fee receipt · ${receipt.mode || 'Payment'}`, 0, paid, balance]);
        });
        totalOutstanding += balance;
      });
      rows = ledgerRows;
      break;
    }
    case 'late-fee-register': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Class & Section', 'Fine Reason', 'Fine Amount', 'Waived Amount', 'Net Fine', 'Waiver Reason', 'Status'];
      rows = studentList.filter(student => Number(student.fineAmount || student.lateFine || 0) > 0).map((student, index) => {
        const fine = Math.max(0, Number(student.fineAmount || student.lateFine || 0));
        const waived = student.fineWaived ? fine : 0;
        const netFine = Math.max(0, fine - waived);
        totalDemand += fine; totalOutstanding += netFine;
        return [index + 1, student.admissionNo || '—', student.name || '—', `${getStudentClass(student)} ${student.section || ''}`.trim(), student.fineWaiverReason ? 'Fine recorded on student profile' : 'Fine reason not recorded', fine, waived, netFine, student.fineWaiverReason || '—', student.fineWaived ? 'Waived' : 'Collection status not recorded'];
      });
      break;
    }
    case 'fee-refunds-adjustments': {
      headers = ['Date', 'Receipt No.', 'Student Name', 'Class & Section', 'Cancelled Receipt Amount', 'Payment Mode', 'Status / Verification', 'Reference'];
      const cancelledReceipts = receiptList.filter(receipt => String(receipt.status || '').toLowerCase() === 'cancelled');
      rows = cancelledReceipts.map(receipt => {
        const student = studentList.find(item => item.id === receipt.studentId);
        return [receipt.transactionDate || receipt.createdAt || '—', receipt.receiptNo || '—', student?.name || receipt.studentName || 'Record unavailable', student ? `${getStudentClass(student)} ${student.section || ''}`.trim() : '—', Number(receipt.amount) || 0, receipt.mode || '—', 'Cancelled receipt — refund not verified', receipt.referenceNo || receipt.transactionId || receipt.id];
      });
      // These are cancelled receipt amounts awaiting verification, not confirmed fee demand or paid refunds.
      totalDemand = 0;
      totalCollected = 0;
      totalOutstanding = 0;
      break;
    }
    case 'monthly-collection-trends': {
      headers = ['Month', 'Cash Collection', 'UPI / Online Collection', 'Bank / Cheque / Card Collection', 'Total Collection', 'Receipt Count'];
      const months = new Map<string, { date: Date; cash: number; online: number; bank: number; total: number; count: number }>();
      receiptList.filter(receipt => String(receipt.status || '').toLowerCase() !== 'cancelled').forEach(receipt => {
        const rawDate = receipt.transactionDate || receipt.receiptDate || receipt.receivedOn || receipt.createdAt;
        const date = rawDate ? new Date(rawDate) : null;
        if (!date || Number.isNaN(date.getTime())) return;
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const entry = months.get(key) || { date, cash: 0, online: 0, bank: 0, total: 0, count: 0 };
        const amount = Number(receipt.amount) || 0;
        const mode = String(receipt.mode || receipt.paymentMode || '').toLowerCase();
        if (/cash/.test(mode)) entry.cash += amount;
        else if (/upi|online|razorpay|gateway|card/.test(mode)) entry.online += amount;
        else entry.bank += amount;
        entry.total += amount;
        entry.count += 1;
        months.set(key, entry);
      });
      rows = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, item]) => [item.date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), item.cash, item.online, item.bank, item.total, item.count]);
      totalCollected = rows.reduce((sum, row) => sum + (Number(row[4]) || 0), 0);
      totalDemand = totalCollected;
      totalOutstanding = 0;
      break;
    }
    case 'scholarships-concessions': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Class & Section', 'Concession / Scholarship', 'Gross Fee', 'Discount Amount', 'Net Fee After Recorded Discount', 'Scholarship Indicator', 'Approval Reference'];
      const eligible = studentList.filter(student => Number(student.discountValue || 0) > 0 || Boolean(student.discountName) || Boolean(student.scholarshipReceived));
      rows = eligible.map((student, index) => {
        const gross = getStudentGrossFee(student);
        const discount = getStudentDiscount(student, gross);
        const scholarship = String(student.scholarshipReceived || '').trim();
        totalDemand += gross;
        totalCollected += discount;
        totalOutstanding += Math.max(0, gross - discount);
        return [index + 1, student.admissionNo || '—', student.name || '—', `${getStudentClass(student)} ${student.section || ''}`.trim(), student.discountName || (scholarship ? 'Scholarship recorded' : student.discountType || 'Concession'), gross, discount, Math.max(0, gross - discount), scholarship || 'Not recorded', 'Not recorded in student fee profile'];
      });
      break;
    }
    case 'transport-audit': {
      headers = ['S.No', 'Admission No.', 'Student Name', 'Class & Section', 'Bus Route', 'Bus Stop', 'Monthly Charge', 'Annual Estimate', 'Receipts Recorded'];
      const list = studentList.filter(student => student.transportEnrolled || (student as any).busRoute || (student as any).busStop || Number((student as any).transportFee) > 0);
      rows = list.map((student, index) => {
        const monthly = Number((student as any).transportFee) || 0;
        const annual = monthly * 11;
        const paid = getStudentPaid(student.id);
        totalDemand += annual; totalCollected += paid; totalOutstanding += Math.max(0, annual - paid);
        return [index + 1, student.admissionNo || '—', student.name, `${getStudentClass(student)} ${student.section || ''}`.trim(),
          (student as any).busRoute || '—', (student as any).busStop || '—', monthly, monthly ? annual : 'Not configured', paid];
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
  const recoveryRate = totalDemand > 0 ? Math.round(Math.min(100, totalCollected / totalDemand * 100)) : 0;
  return {
    reportId, title: meta.title, branchName, branchAddress, session,
    generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    sourceType: 'live', headers, rows,
    stats: { totalStudents: studentList.length, totalDemand, totalCollected, totalOutstanding, recoveryRate }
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

  // Basic stats
  let totalCollected = 0;
  cleanRows.forEach(r => {
    r.forEach(cell => {
      const num = safeNumber(cell);
      if (num > 50 && num < 5000000) totalCollected += num;
    });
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
    rows: cleanRows,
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
  const columns: ReportColumn[] = reportData.headers.map((header, idx) => {
    const lower = header.toLowerCase();
    const isCurrency =
      (reportData.reportId === 'receipt-report' && idx >= 4) ||
      lower.includes('amount') ||
      lower.includes('fee') ||
      lower.includes('demand') ||
      lower.includes('collected') ||
      lower.includes('outstanding') ||
      lower.includes('due') ||
      lower.includes('concession') ||
      lower.includes('discount') ||
      lower.includes('paid') ||
      lower.includes('balance') ||
      lower.includes('total') ||
      lower.includes('charges') ||
      lower.includes('inr') ||
      lower.includes('tuition');

    const isCenter =
      lower.includes('sr') ||
      lower.includes('s.no') ||
      lower.includes('roll') ||
      lower.includes('class') ||
      lower.includes('section') ||
      lower.includes('status') ||
      lower.includes('date');

    return {
      id: `col_${idx}`,
      header: header,
      align: isCurrency ? 'right' : isCenter ? 'center' : 'left',
      type: isCurrency ? 'currency' : 'text',
    };
  });

  const kpis: ReportKpi[] = [
    { label: 'Total Enrolled', value: reportData.stats.totalStudents, color: 'blue' },
    { label: 'Total Demand', value: reportData.stats.totalDemand, color: 'blue', rawNumber: reportData.stats.totalDemand },
    { label: 'Realized Fees', value: reportData.stats.totalCollected, color: 'emerald', rawNumber: reportData.stats.totalCollected },
    { label: 'Outstanding Dues', value: reportData.stats.totalOutstanding, color: 'rose', rawNumber: reportData.stats.totalOutstanding },
    { label: 'Recovery Rate', value: `${reportData.stats.recoveryRate}%`, color: 'amber' },
  ];

  const qrPayload = qrCodeUrl || `https://sgpc-ledger.web.app/verify?type=FEE_AUDIT&branch=${encodeURIComponent(branchName)}&report=${encodeURIComponent(reportData.title)}&demand=${reportData.stats.totalDemand}&collected=${reportData.stats.totalCollected}&date=${reportData.generatedDate}`;

  // Calculate totals row across numeric columns
  const totalsRow: any[] = columns.map((col, cIdx) => {
    if (cIdx === 0) return 'TOTAL';
    if (col.type === 'currency') {
      const sum = reportData.rows.reduce((acc, row) => {
        const val = row[cIdx];
        const num = typeof val === 'number' ? val : parseFloat(String(val || '').replace(/[^0-9.-]/g, ''));
        return acc + (isNaN(num) ? 0 : num);
      }, 0);
      return sum > 0 ? sum : '';
    }
    return '';
  });

  return {
    metadata: {
      title: reportData.title,
      subtitle: `Official Academic & Financial Audit Report | Source: ${reportData.sourceType.toUpperCase()} DATA`,
      category: 'Fee Collection & Audit',
      branchName: branchName,
      branchAddress: reportData.branchAddress,
      sessionOrPeriod: session,
      generatedDate: reportData.generatedDate,
      includeQrCode: true,
      qrPayload,
      kpis,
      signatories: [
        { title: 'Bursar / Cashier', designation: 'Fee Counter' },
        { title: 'Superintendent / Accountant', designation: 'Audit Section' },
        { title: 'Principal / Director', designation: 'Head of Institution' },
      ],
    },
    tableData: {
      columns,
      rows: reportData.rows,
      totalsRow: totalsRow.some((val, idx) => idx > 0 && typeof val === 'number' && val > 0) ? totalsRow : undefined,
    },
    filename: `${reportData.title}_${session}`,
    orientation: columns.length > 7 ? 'landscape' : 'portrait',
  };
}

// Apply the branch-scoped Report Designer column order, visibility, labels and formatting
// to the same live dataset used for both PDF and Excel exports.
function applyFeeReportTemplate(payload: UniversalReportPayload, template: Awaited<ReturnType<typeof getReportTemplate>>, format: 'pdf' | 'excel') {
  const reportDef = getReportDefinition(template.reportId) || findReportDefinitionByTitle(payload.metadata.title);
  const templateFields = reportDef?.fields || [];
  const originalColumns = [...payload.tableData.columns];
  const sourceColumnSettings = format === 'pdf' ? template.pdf.columns : template.excel.columns;
  const configuredColumns = [...(sourceColumnSettings || [])].sort((a, b) => a.order - b.order);
  const handledIndexes = new Set<number>();
  const finalColumns: ReportColumn[] = [];
  const finalIndexes: number[] = [];

  for (const config of configuredColumns) {
    const field = templateFields.find(item => item.id === config.id);
    const expectedLabel = String(field?.label || '').trim().toLocaleLowerCase();
    // Prefer the report's real field label over generic col_0 ids. This matters
    // for dynamic receipt reports where extra fee-head columns are inserted.
    let sourceIndex = expectedLabel
      ? originalColumns.findIndex(column => String(column.header || '').trim().toLocaleLowerCase() === expectedLabel)
      : -1;
    if (sourceIndex < 0 && expectedLabel) {
      const byPosition = configuredColumns.findIndex(item => item.id === config.id);
      if (byPosition >= 0 && String(originalColumns[byPosition]?.header || '').trim().toLocaleLowerCase() === expectedLabel) {
        sourceIndex = byPosition;
      }
    }
    if (sourceIndex < 0 && !field) {
      sourceIndex = originalColumns.findIndex(column => column.id === config.id);
    }
    if (sourceIndex < 0 || handledIndexes.has(sourceIndex)) continue;
    handledIndexes.add(sourceIndex);
    if (!config.visible) continue;
    finalIndexes.push(sourceIndex);
    finalColumns.push({
      ...originalColumns[sourceIndex],
      header: config.customHeader || originalColumns[sourceIndex].header,
      align: config.align || originalColumns[sourceIndex].align,
      width: config.width || originalColumns[sourceIndex].width,
      type: config.type === 'badge' ? 'text' : (config.type || originalColumns[sourceIndex].type),
    });
  }

  // Preserve live columns that do not exist in the static template, e.g. newly
  // encountered fee heads or payment modes in the Receipt Report.
  originalColumns.forEach((column, index) => {
    if (handledIndexes.has(index)) return;
    finalIndexes.push(index);
    finalColumns.push(column);
  });

  if (finalColumns.length) {
    const reorderRow = (row: any) => Array.isArray(row)
      ? finalIndexes.map(index => row[index])
      : Object.fromEntries(finalColumns.map((column, index) => [column.id, row?.[originalColumns[finalIndexes[index]]?.id]]));
    payload.tableData.columns = finalColumns;
    payload.tableData.rows = payload.tableData.rows.map(reorderRow);
    if (Array.isArray(payload.tableData.totalsRow)) {
      payload.tableData.totalsRow = finalIndexes.map(index => (payload.tableData.totalsRow as any[])[index]);
    } else if (payload.tableData.totalsRow) {
      const totals = payload.tableData.totalsRow as Record<string, any>;
      payload.tableData.totalsRow = Object.fromEntries(finalColumns.map((column, index) => [column.id, totals[originalColumns[finalIndexes[index]]?.id]]));
    }
  }

  const pdf = template.pdf;
  const excel = template.excel;
  if (format === 'pdf') {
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
    totalsTextColor: pdf.totalsTextColor, hideZeroBalance: template.hideZeroBalance,
    };
  } else {
    payload.metadata.excelCustomization = {
      sheetName: excel.sheetName,
    freezePanes: excel.freezePanes,
    enableFilters: excel.enableFilters,
    showTotalsRow: excel.showTotalsRow,
    includeSummarySheet: excel.includeSummarySheet,
    headerBgColor: excel.headerBgColor,
    headerTextColor: excel.headerTextColor,
    workbookTitle: excel.workbookTitle,
    workbookAuthor: excel.workbookAuthor,
    printOrientation: excel.printOrientation,
    paperSize: excel.paperSize,
    };
    if (excel.showTotalsRow === false) payload.tableData.totalsRow = undefined;
  }
  if (format === 'pdf') {
    if (pdf.watermarkText) payload.metadata.watermarkText = pdf.watermarkText;
    if (pdf.signatories?.length) payload.metadata.signatories = pdf.signatories
      .filter(sig => sig.showSignatureLine !== false)
      .map(sig => ({ title: sig.title, name: sig.name, designation: sig.designation }));
  }

  if (template.hideZeroBalance) {
    const balanceIndexes = payload.tableData.columns
      .map((column, index) => ({ column, index }))
      .filter(({ column }) => /balance|outstanding|dues balance|balance due/i.test(column.header))
      .map(({ index }) => index);
    if (balanceIndexes.length) {
      payload.tableData.rows = payload.tableData.rows.filter(row => {
        const values = Array.isArray(row) ? row : payload.tableData.columns.map(column => (row as Record<string, any>)?.[column.id]);
        return balanceIndexes.some(index => {
          const raw = values[index];
          const numeric = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(/[^0-9.-]/g, ''));
          return Number.isFinite(numeric) && Math.abs(numeric) >= 0.005;
        });
      });
    }
  }
}

// Export formatted Excel (.xlsx) using the active branch's Report Designer template.
export async function exportReportToExcel(
  reportData: FeeReportData,
  branchName: string,
  session: string,
  branchId?: string
) {
  const payload = buildFeeReportPayload(reportData, branchName, session);
  const reportId = FEE_REPORT_TEMPLATE_IDS[reportData.reportId as FeeReportCategory];
  if (reportId) {
    try {
      const template = await getReportTemplate(reportId, branchId || 'global');
      applyFeeReportTemplate(payload, template, 'excel');
    } catch (error) {
      console.warn('Fee Hub Excel customization could not be loaded; using standard report styling.', error);
    }
  }
  downloadExcelReport(payload);
}

// Export formatted PDF with QR Code and the same active Report Designer template.
export async function exportReportToPdf(
  reportData: FeeReportData,
  branchName: string,
  session: string,
  _qrCodeUrl?: string,
  branchId?: string
) {
  const payload = buildFeeReportPayload(reportData, branchName, session);
  const reportId = FEE_REPORT_TEMPLATE_IDS[reportData.reportId as FeeReportCategory];
  if (reportId) {
    try {
      const template = await getReportTemplate(reportId, branchId || 'global');
      applyFeeReportTemplate(payload, template, 'pdf');
    } catch (error) {
      console.warn('Fee Hub PDF customization could not be loaded; using standard report styling.', error);
    }
  }
  await downloadPdfReport(payload);
}
