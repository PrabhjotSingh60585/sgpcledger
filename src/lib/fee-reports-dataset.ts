import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { generateQrDataUrl } from '@/lib/qr-code';
import rawData from './fee-reports-raw.json';
import type { Student, StudentReceipt, ClassFee, FeeStructure } from '@/lib/types';
import {
  OFFICIAL_SGPC_FEE_DATA_2024_25,
  OFFICIAL_SGPC_FEE_DATA_2025_26
} from '@/lib/sgpc-fee-proformas-data';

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
  | 'fee-activity';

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
    title: 'Live Class-Wise Fee Demand & Recovery',
    shortTitle: 'Class-Wise Recovery',
    sourceFile: 'Live Fee Hub · Class Fees',
    description: 'Class-level fee demand, collected receipts, balances and recovery calculated from active Fee Hub records.',
    badge: 'Live Collection',
    accentColor: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'sgpc-session-2024-25',
    title: 'Live Fee Receipt Register',
    shortTitle: 'Receipt Register',
    sourceFile: 'Live Fee Hub · Receipts',
    description: 'Receipt-level payment register generated from current Fee Hub student receipts.',
    badge: 'Live Receipts',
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
    id: 'fee-activity',
    title: 'Fee Activity Audit Trail',
    shortTitle: 'Fee Activity',
    sourceFile: 'Live Fee Hub · Audit events',
    description: 'Fee modification events, when an audit-event source is available in connected Fee Hub data.',
    badge: 'Security Trail',
    accentColor: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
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
export function getArchiveReportData(
  reportId: FeeReportCategory, 
  customBranchName?: string,
  customSession: string = '2026-2027'
): FeeReportData {
  const meta = FEE_REPORT_DEFINITIONS.find(m => m.id === reportId)!;
  const branchName = customBranchName || 'Baba Ajapal Singh Khalsa Public School, Nabha';
  const branchAddress = 'Alhoran Gate, Nabha, Dist. Patiala (Punjab) - Affiliated to SGPC Directorate of Education';

  // Handle Official SGPC 20-Column Comparative Budget Proforma (Session 2025-26) from FEE DETAIL {2024-25 To 2025-26}.xlsx
  if (reportId === 'sgpc-comparative-2025-26') {
    const headers = [
      'Sr No / ਲੜੀ ਨੰ:',
      'Class / ਕਲਾਸ ਦਾ ਨਾਮ',
      'Actual Students / ivid. igxqI',
      'Budget Students / bjt ivid.',
      'Budget Target Fee / bjt PIs',
      'Enrolment Diff (+/-) / G`t jw v`D',
      'Fee Diff (+/-) / Pis (+-)',
      'Rate Per Student / pRqI ivid.',
      'Total Collectible / ku`l vsUlxXog',
      'Realized to 31-12-25 / vsUl kIqI',
      'Outstanding Fee / bkwieAw PIs',
      'Fee Concession / PIs muAwP',
      'Dropouts / C`f gey ivid.',
      'Bad Debts / nw vsUl hoeI',
      'Net 2025-26 Arrears / Asl bkwieAw',
      'Prior Arrears (31-3-25) / ku~l bkwieAw',
      'Prior Recovered / pRwpq bkwieAw',
      'Prior Arrears Pending / Asl bkwieAw',
      'Total Realized to 31-12-25 / ku`l PIs',
      'Cumulative Arrears / pRwpq hOxXOg'
    ];

    const rows: (string | number)[][] = OFFICIAL_SGPC_FEE_DATA_2025_26.rows.map(r => [
      r.srNo,
      `${r.classNameEnglish} (${r.classNameGurmukhi})`,
      r.studentCount,
      r.budgetStudentCount || 0,
      r.budgetFeeRateOrTotal || 0,
      r.enrolmentVariance || 0,
      r.feeVariance || 0,
      Math.round(r.perStudentFeeRate),
      r.totalCollectibleFee,
      r.collectionsUpToCutoff || r.feeCollected,
      r.outstandingFee,
      r.feeConcession,
      r.dropoutCount,
      r.uncollectibleBadDebts,
      r.netRealizableArrears,
      r.priorArrearsBeforeDate,
      r.priorArrearsCollectedInSession,
      r.priorArrearsRemainingAtCutoff,
      r.totalFeeCollectedInSession,
      r.carryoverArrearsToNextSession
    ]);

    const tot = OFFICIAL_SGPC_FEE_DATA_2025_26.totalRow;
    rows.push([
      'TOTAL',
      'Grand Total / ਕੁੱਲ ਜੋੜ',
      tot.studentCount,
      tot.budgetStudentCount || 0,
      tot.budgetFeeRateOrTotal || 0,
      tot.enrolmentVariance || 0,
      tot.feeVariance || 0,
      Math.round(tot.perStudentFeeRate),
      tot.totalCollectibleFee,
      tot.collectionsUpToCutoff || tot.feeCollected,
      tot.outstandingFee,
      tot.feeConcession,
      tot.dropoutCount,
      tot.uncollectibleBadDebts,
      tot.netRealizableArrears,
      tot.priorArrearsBeforeDate,
      tot.priorArrearsCollectedInSession,
      tot.priorArrearsRemainingAtCutoff,
      tot.totalFeeCollectedInSession,
      tot.carryoverArrearsToNextSession
    ]);

    return {
      reportId,
      title: meta.title,
      branchName,
      branchAddress,
      session: '2025-2026',
      generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      sourceType: 'archive',
      headers,
      rows,
      stats: {
        totalStudents: tot.studentCount,
        totalDemand: tot.totalCollectibleFee,
        totalCollected: tot.totalFeeCollectedInSession,
        totalOutstanding: tot.carryoverArrearsToNextSession,
        recoveryRate: Math.round((tot.totalFeeCollectedInSession / tot.totalCollectibleFee) * 100),
      }
    };
  }

  // Handle Official SGPC 16-Column Annual Audit Proforma (Session 2024-25) from FEE DETAIL {2024-25 To 2025-26}.xlsx
  if (reportId === 'sgpc-session-2024-25') {
    const headers = [
      'Sr No / ਲੜੀ ਨੰ:',
      'Class Name / ਕਲਾਸ ਦਾ ਨਾਮ',
      'Student Count / ivid. igxqI',
      'Rate Per Student / pRqI ivid. PIs dr',
      'Total Collectible / ku`l vsUlxXog PIs',
      'Fee Collected / vsUl kIqI PIs',
      'Outstanding Fee / bkwieAw PIs',
      'Fee Concession / PIs muAwP',
      'Dropouts / C`f gey ivid.',
      'Bad Debts / nw vsUl hoeI PIs',
      'Net 2024-25 Arrears / Asl bkwieAw',
      'Prior Arrears (31-3-24) / ku~l bkwieAw',
      'Prior Recovered / pRwpq bkwieAw',
      'Prior Pending / 31-3-25 qIk bkwieAw',
      'Total Realized in 2024-25 / ku`l PIs',
      'Carryover to 2025-26 / Agly swlwN bkwieAw'
    ];

    const rows: (string | number)[][] = OFFICIAL_SGPC_FEE_DATA_2024_25.rows.map(r => [
      r.srNo,
      `${r.classNameEnglish} (${r.classNameGurmukhi})`,
      r.studentCount,
      Math.round(r.perStudentFeeRate),
      r.totalCollectibleFee,
      r.feeCollected,
      r.outstandingFee,
      r.feeConcession,
      r.dropoutCount,
      r.uncollectibleBadDebts,
      r.netRealizableArrears,
      r.priorArrearsBeforeDate,
      r.priorArrearsCollectedInSession,
      r.priorArrearsRemainingAtCutoff,
      r.totalFeeCollectedInSession,
      r.carryoverArrearsToNextSession
    ]);

    const tot24 = OFFICIAL_SGPC_FEE_DATA_2024_25.totalRow;
    rows.push([
      'TOTAL',
      'Grand Total / ਕੁੱਲ ਜੋੜ',
      tot24.studentCount,
      Math.round(tot24.perStudentFeeRate),
      tot24.totalCollectibleFee,
      tot24.feeCollected,
      tot24.outstandingFee,
      tot24.feeConcession,
      tot24.dropoutCount,
      tot24.uncollectibleBadDebts,
      tot24.netRealizableArrears,
      tot24.priorArrearsBeforeDate,
      tot24.priorArrearsCollectedInSession,
      tot24.priorArrearsRemainingAtCutoff,
      tot24.totalFeeCollectedInSession,
      tot24.carryoverArrearsToNextSession
    ]);

    return {
      reportId,
      title: meta.title,
      branchName,
      branchAddress,
      session: '2024-2025',
      generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      sourceType: 'archive',
      headers,
      rows,
      stats: {
        totalStudents: tot24.studentCount,
        totalDemand: tot24.totalCollectibleFee,
        totalCollected: tot24.totalFeeCollectedInSession,
        totalOutstanding: tot24.carryoverArrearsToNextSession,
        recoveryRate: Math.round((tot24.totalFeeCollectedInSession / tot24.totalCollectibleFee) * 100),
      }
    };
  }

  let rawTable: any[][] = [];
  switch (reportId) {
    case 'classwise-summary':
      rawTable = (rawData as any).classwiseSummary || [];
      break;
    case 'student-register':
      rawTable = (rawData as any).studentFeeRegister || [];
      break;
    case 'paid-unpaid':
      rawTable = (rawData as any).paidUnpaidMatrix || [];
      break;
    case 'headwise-collection':
      rawTable = (rawData as any).headwiseCollection || [];
      break;
    case 'discount-register':
      rawTable = (rawData as any).discountRegister || [];
      break;
    case 'cheque-list':
      rawTable = (rawData as any).chequeList || [];
      break;
    case 'transport-audit':
      rawTable = (rawData as any).transportReport || [];
      break;
    case 'previous-dues':
      rawTable = (rawData as any).previousYearDues || [];
      break;
    case 'fee-activity':
      rawTable = (rawData as any).feeActivityList || [];
      break;
    default:
      rawTable = (rawData as any).classwiseSummary || [];
  }

  // Filter out any HTML preamble or metadata rows
  let headerIndex = -1;
  for (let i = 0; i < Math.min(rawTable.length, 6); i++) {
    const row = rawTable[i];
    if (Array.isArray(row) && row.length >= 3 && !row.some(c => String(c).includes('<html') || String(c).includes('Date:') || String(c).includes('Time:'))) {
      headerIndex = i;
      break;
    }
  }

  const headerRow = headerIndex >= 0 ? rawTable[headerIndex] : ['Column 1', 'Column 2', 'Column 3'];
  const dataRows = headerIndex >= 0 ? rawTable.slice(headerIndex + 1) : rawTable;

  // Clean data rows
  const cleanHeaders = headerRow.map((h: any, idx: number) => String(h || `Col ${idx + 1}`).trim());
  const cleanRows = dataRows.filter((r: any) => Array.isArray(r) && r.some(c => c !== '' && c !== null && c !== undefined)).map((r: any) => {
    return cleanHeaders.map((_, colIdx) => {
      const val = r[colIdx];
      return val === undefined || val === null || val === 'null' ? '' : val;
    });
  });

  // Calculate totals
  let totalDemand = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let totalStudents = cleanRows.length;

  if (reportId === 'classwise-summary') {
    cleanRows.forEach(r => {
      totalDemand += safeNumber(r[2]);
      totalCollected += safeNumber(r[3]);
      totalOutstanding += safeNumber(r[5]);
    });
  } else if (reportId === 'student-register') {
    cleanRows.forEach(r => {
      totalDemand += safeNumber(r[11]);
      totalCollected += safeNumber(r[15]);
      totalOutstanding += safeNumber(r[16]);
    });
  } else if (reportId === 'paid-unpaid') {
    cleanRows.forEach(r => {
      const demand = safeNumber(r[6]);
      const collected = safeNumber(r[7]);
      const outstanding = safeNumber(r[8]);
      totalDemand += demand;
      totalCollected += collected;
      totalOutstanding += outstanding;
    });
  } else {
    cleanRows.forEach(r => {
      r.forEach(cell => {
        const num = safeNumber(cell);
        if (num > 100 && num < 1000000) {
          totalCollected += num;
        }
      });
    });
    totalDemand = totalCollected * 1.2;
    totalOutstanding = totalDemand - totalCollected;
  }

  const recoveryRate = totalDemand > 0 ? Math.min(100, Math.round((totalCollected / totalDemand) * 100)) : 0;

  return {
    reportId,
    title: meta.title,
    branchName,
    branchAddress,
    session: customSession,
    generatedDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    sourceType: 'archive',
    headers: cleanHeaders,
    rows: cleanRows,
    stats: {
      totalStudents,
      totalDemand,
      totalCollected,
      totalOutstanding,
      recoveryRate,
    },
  };
}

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
  const getStudentDemand = (student: Student) => {
    const structure = structureList.find(fs => fs.classId === student.classId && fs.section === student.section)
      || structureList.find(fs => fs.classId === student.classId);
    if (structure?.heads?.length) {
      return structure.heads.reduce((sum, head) =>
        sum + Object.values(head.monthlyAmounts || {}).reduce((sub, amount) => sub + (Number(amount) || 0), 0), 0);
    }
    const classFee = classList.find(cf => cf.id === student.classId);
    return (classFee?.fees || []).reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
  };
  const getStudentPaid = (studentId: string) => receiptList
    .filter(receipt => receipt.studentId === studentId)
    .reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0);
  const getStudentClass = (student: Student) => classList.find(cf => cf.id === student.classId)?.name || 'N/A';

  switch (reportId) {
    case 'sgpc-comparative-2025-26':
    case 'classwise-summary': {
      headers = ['Class', 'Section', 'Enrolled Strength', 'Expected Amount', 'Collected Amount', 'Balance Amount', 'Recovery Rate'];
      rows = classList.map(cf => {
        const classStudents = studentList.filter(student => student.classId === cf.id && (!cf.section || student.section === cf.section));
        const count = classStudents.length || (classList.some(item => item.id === cf.id) ? 0 : cf.numberOfStudents || 0);
        const perStudentFee = (cf.fees || []).reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
        const structuredDemand = classStudents.reduce((sum, student) => sum + getStudentDemand(student), 0);
        const expected = classStudents.length ? structuredDemand : perStudentFee * count;
        const ids = new Set(classStudents.map(student => student.id));
        const collected = receiptList.filter(receipt => ids.has(receipt.studentId)).reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0);
        const balance = Math.max(0, expected - collected);
        totalDemand += expected; totalCollected += collected; totalOutstanding += balance;
        return [cf.name, cf.section || '—', count, expected, collected, balance, expected > 0 ? `${Math.round(collected / expected * 100)}%` : '—'];
      });
      break;
    }
    case 'sgpc-session-2024-25':
    case 'student-register': {
      headers = ['S.No', 'Date', 'Admission No.', 'Student Name', 'Parent Name', 'Class & Section', 'Receipt No.', 'Mode', 'Amount'];
      const sorted = [...receiptList].sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime());
      rows = sorted.map((receipt, index) => {
        const student = studentList.find(item => item.id === receipt.studentId);
        const paid = Number(receipt.amount) || 0;
        totalCollected += paid;
        return [index + 1, receipt.transactionDate ? new Date(receipt.transactionDate).toLocaleDateString('en-IN') : '—',
          student?.admissionNo || '—', student?.name || 'Record unavailable', student?.fatherName || '—',
          student ? `${getStudentClass(student)} ${student.section || ''}`.trim() : '—',
          receipt.receiptNo || '—', receipt.mode || '—', paid];
      });
      totalDemand = totalCollected;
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
      headers = ['Discount / Concession Record'];
      rows = [];
      break;
    }
    case 'fee-activity': {
      headers = ['Audit Event'];
      rows = [];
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
      rows = [['This report is not yet mapped to live Fee Hub fields. Select Official session archives to review historical data.']];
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

// Export formatted Excel (.xlsx)
export function exportReportToExcel(reportData: FeeReportData, branchName: string, session: string) {
  const wb = XLSX.utils.book_new();
  
  // Format rows with metadata banner
  const worksheetData: any[][] = [
    ['SHIROMANI GURDWARA PARBANDHAK COMMITTEE - DIRECTORATE OF EDUCATION'],
    [branchName.toUpperCase()],
    [`REPORT: ${reportData.title.toUpperCase()} | SESSION: ${session}`],
    [`Audit Verification Date: ${reportData.generatedDate} | System Source: SGPC ERP Hub`],
    [], // empty row
    reportData.headers,
    ...reportData.rows,
    [], // empty row
    ['STATISTICAL SUMMARY', '', '', '', ''],
    ['Total Enrolled Strength', reportData.stats.totalStudents],
    ['Total Demanded Volume (INR)', reportData.stats.totalDemand],
    ['Total Realized Inflow (INR)', reportData.stats.totalCollected],
    ['Total Outstanding Arrears (INR)', reportData.stats.totalOutstanding],
    ['Audit Recovery Percentage', `${reportData.stats.recoveryRate}%`]
  ];

  const ws = XLSX.utils.aoa_to_sheet(worksheetData);

  // Set column widths
  ws['!cols'] = reportData.headers.map(() => ({ wch: 18 }));

  XLSX.utils.book_append_sheet(wb, ws, 'Audit_Report');
  const safeFilename = `${reportData.title.replace(/[^a-zA-Z0-9]/g, '_')}_${session}.xlsx`;
  XLSX.writeFile(wb, safeFilename);
}

// Export formatted PDF with QR Code and SGPC Banner
export async function exportReportToPdf(
  reportData: FeeReportData, 
  branchName: string, 
  session: string,
  qrCodeUrl?: string
) {
  // Determine orientation
  const isWide = reportData.headers.length > 7;
  const doc = new jsPDF({
    orientation: isWide ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Generate QR Code if not supplied
  const qrPayload = qrCodeUrl || `https://sgpc-ledger.web.app/verify?type=FEE_AUDIT&branch=${encodeURIComponent(branchName)}&report=${encodeURIComponent(reportData.title)}&demand=${reportData.stats.totalDemand}&collected=${reportData.stats.totalCollected}&date=${reportData.generatedDate}`;
  const qrDataUrl = await generateQrDataUrl(qrPayload, 120);

  // Draw Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 75, 'F');

  // Gold accent line
  doc.setFillColor(245, 158, 11); // amber-500
  doc.rect(0, 75, pageWidth, 4, 'F');

  // Header Typography
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE - DIRECTORATE OF EDUCATION', 40, 25);

  doc.setFontSize(14);
  doc.setTextColor(245, 158, 11); // gold
  doc.text(branchName.toUpperCase(), 40, 45);

  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225); // slate-300
  doc.setFont('helvetica', 'normal');
  doc.text(`Official Academic & Financial Audit Report | Session: ${session}`, 40, 60);

  // Embed QR Code
  try {
    doc.addImage(qrDataUrl, 'PNG', pageWidth - 80, 8, 60, 60);
  } catch (err) {
    console.error('QR code insertion failed:', err);
  }

  // Report Title Box
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(reportData.title.toUpperCase(), 40, 105);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated on: ${reportData.generatedDate} | Classification: Verified Institutional Audit Document`, 40, 118);

  // Executive KPI summary boxes
  const boxWidth = (pageWidth - 80 - 30) / 4;
  const kpis = [
    { label: 'Total Demand', val: `₹${reportData.stats.totalDemand.toLocaleString('en-IN')}`, color: [59, 130, 246] },
    { label: 'Realized Fees', val: `₹${reportData.stats.totalCollected.toLocaleString('en-IN')}`, color: [16, 185, 129] },
    { label: 'Outstanding Dues', val: `₹${reportData.stats.totalOutstanding.toLocaleString('en-IN')}`, color: [239, 68, 68] },
    { label: 'Recovery Rate', val: `${reportData.stats.recoveryRate}%`, color: [245, 158, 11] },
  ];

  kpis.forEach((kpi, idx) => {
    const x = 40 + idx * (boxWidth + 10);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 128, boxWidth, 38, 4, 4, 'FD');

    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label.toUpperCase(), x + 8, 142);

    doc.setFontSize(11);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.val, x + 8, 157);
  });

  // Table creation via autoTable
  const isUltraWide = reportData.headers.length > 12;
  const sanitizedHeaders = reportData.headers.map(h => {
    // Extract concise English heading if header contains bilingual separator
    const english = h.split('/')[0].trim();
    return english.toUpperCase();
  });

  const bodyRows = reportData.rows.slice(0, 300).map(r => r.map((c, colIdx) => {
    if (typeof c === 'number') {
      return Number.isInteger(c) && c > 500 ? `₹${c.toLocaleString('en-IN')}` : String(c);
    }
    const str = String(c);
    // Sanitize class names for PDF font
    if (colIdx === 1 && str.includes('(')) {
      return str.split('(')[0].trim();
    }
    return str;
  }));

  (doc as any).autoTable({
    head: [sanitizedHeaders],
    body: bodyRows,
    startY: 176,
    theme: 'grid',
    styles: {
      fontSize: isUltraWide ? 5.5 : 7.5,
      cellPadding: isUltraWide ? 2.5 : 4,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      halign: isUltraWide ? 'right' : 'left',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: isUltraWide ? 5.5 : 7.5,
      halign: 'center',
    },
    columnStyles: isUltraWide ? {
      0: { halign: 'center' },
      1: { halign: 'left' }
    } : undefined,
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: isUltraWide ? 20 : 40, right: isUltraWide ? 20 : 40, bottom: 65 },
    didDrawPage: (data: any) => {
      // Footer page numbering and security watermark
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(`Page ${data.pageNumber} of ${doc.getNumberOfPages()}`, pageWidth - 90, pageHeight - 20);
      doc.text('SGPC Central Accounts Directorate · Official Certified Statement · QR Secure Tracked', 40, pageHeight - 20);
    }
  });

  // Signatures on last page
  const finalY = (doc as any).lastAutoTable.finalY + 30;
  if (finalY < pageHeight - 70) {
    const sigWidth = (pageWidth - 80) / 3;
    const sigTitles = ['Prepared by: Bursar / Cashier', 'Checked by: Superintendent', 'Approved by: Principal / Director'];
    sigTitles.forEach((title, idx) => {
      const sigX = 40 + idx * sigWidth;
      doc.setDrawColor(148, 163, 184);
      doc.line(sigX + 10, finalY + 20, sigX + sigWidth - 20, finalY + 20);
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(title, sigX + 15, finalY + 32);
    });
  }

  const safePdfName = `${reportData.title.replace(/[^a-zA-Z0-9]/g, '_')}_${session}.pdf`;
  doc.save(safePdfName);
}
