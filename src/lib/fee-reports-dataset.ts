import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { generateQrDataUrl } from '@/lib/qr-code';
import type { Student, StudentReceipt, ClassFee, FeeStructure } from '@/lib/types';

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
  | 'receipt-report';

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
