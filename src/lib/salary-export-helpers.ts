'use client';

import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { format, parseISO, isValid, getDaysInMonth } from 'date-fns';
import type { Salary, Employee, EmployeeGroup, SecureDocumentLog } from '@/lib/types';
import { firestore } from '@/firebase/firebase';
import { doc as firestoreDoc, setDoc } from 'firebase/firestore';
import { generateChecksum } from '@/lib/secure-export';

export interface SalaryExportOptions {
  title: string;
  subtitle?: string;
  filename: string;
  periodText: string;
  branchName?: string;
  statusType: 'Draft' | 'Submitted' | 'Approved' | 'All';
  showRemarks?: boolean;
  includeQrCode?: boolean;
  userId?: string;
  branchId?: string;
}

const getActualAmount = (s: Salary, name: string, isEarning: boolean): number => {
  const searchName = name.trim().toLowerCase();
  const val = (v: any) => (typeof v === 'number' ? Math.abs(v) : 0);

  if (isEarning) {
    if (searchName === 'employer epf') return val(s.employerEpf);
    if (searchName === 'employer esi') return val(s.employerEsi);
    if (searchName === 'hra') return val(s.hra);
    if (searchName === 'da') return val(s.da);
    if (searchName === 'medical allowance') return val(s.medicalAllowance);
  } else {
    if (searchName === 'epf') return val(s.epfDeduction);
    if (searchName === 'esi') return val(s.esiDeduction);
    if (searchName === 'tds') return val(s.tdsDeduction);
    if (searchName === 'professional tax') return val(s.professionalTax);
    if (searchName === 'recovery') return val(s.recovery);
    if (searchName === 'advance') return val(s.advance);
  }

  const list = isEarning ? (s.earnings || []) : (s.deductions || []);
  const comp = list.find(c => c.name.trim().toLowerCase() === searchName);
  if (comp && typeof comp.value === 'number') return Math.abs(comp.value);
  return 0;
};

const getExpiryLabel = (emp?: Employee): string => {
  if (!emp) return 'REGULAR';
  const contract = emp.contractType || 'Regular';
  if (contract === 'Regular' || contract === 'Bill Mukta') return contract.toUpperCase();
  const rawDate = emp.contractEndDate || emp.endOfContractDate;
  if (!rawDate) return contract.toUpperCase();
  try {
    let parsedDate = parseISO(rawDate);
    if (!isValid(parsedDate)) {
      parsedDate = new Date(rawDate);
    }
    if (isValid(parsedDate)) {
      return `${contract.toUpperCase()} UPTO ${format(parsedDate, 'dd-MM-yy')}`;
    }
  } catch (e) {}
  return contract.toUpperCase();
};

export interface ProcessedSalaryRow {
  srNo: number;
  empSrNo: string | number;
  name: string;
  designation: string;
  department: string;
  contract: string;
  period: string;
  totalDays: number;
  presentDays: number;
  lwp: number;
  payableDays: number;
  baseAmount: number;
  increment: number;
  revisedBase: number;
  basicSalary: number;
  hra: number;
  da: number;
  medical: number;
  employerEpf: number;
  employerEsi: number;
  otherEarnings: number;
  grossSalary: number;
  epfDeduction: number;
  esiDeduction: number;
  tdsDeduction: number;
  profTax: number;
  recovery: number;
  advance: number;
  totalDeductions: number;
  netSalary: number;
  status: string;
  remarks: string;
  paymentMode: string;
  bankAccount: string;
}

export function processSalariesForExport(
  salaries: Salary[],
  employees: Employee[],
  employeeGroups: EmployeeGroup[]
): ProcessedSalaryRow[] {
  const getEmp = (id: string) => (employees || []).find(e => e.id === id);
  const getGroup = (groupId?: string) => (employeeGroups || []).find(g => g.id === groupId)?.name || 'General';

  return salaries.map((s, index) => {
    const emp = getEmp(s.employeeId);
    const groupName = getGroup(emp?.groupId);

    const totalDays = Number(s.totalDays) || getDaysInMonth(new Date(s.year, s.month - 1));
    const cl = Number(s.cl || 0);
    const ml = Number(s.ml || 0);
    const lwp = Number(s.lwp || 0);
    const breakDays = Number(s.breakDays || 0);
    const presentDays = Math.max(0, totalDays - (cl + ml + lwp + breakDays));
    const payableDays = Number(s.payableDays) || (totalDays - lwp - breakDays);

    const baseAmount = Math.round(Number(s.baseAmount) || Number(emp?.amount) || 0);
    const adj = s.salaryAdjustment;
    let increment = 0;
    if (adj) {
      increment = Math.round((Number(adj.amount) || 0) + (baseAmount * (Number(adj.percentage) || 0) / 100));
      if (adj.type === 'decrease') increment = -increment;
    }
    const revisedBase = baseAmount + increment;
    const basicSalary = Math.round(Number(s.basicSalary) || 0);

    const hra = Math.round(getActualAmount(s, 'hra', true));
    const da = Math.round(getActualAmount(s, 'da', true));
    const medical = Math.round(getActualAmount(s, 'medical allowance', true));
    const employerEpf = Math.round(getActualAmount(s, 'employer epf', true));
    const employerEsi = Math.round(getActualAmount(s, 'employer esi', true));

    // other earnings
    const knownEarnings = ['basic salary', 'hra', 'da', 'medical allowance', 'employer epf', 'employer esi'];
    const otherEarnings = Math.round(
      (s.earnings || [])
        .filter(e => !knownEarnings.includes(e.name.trim().toLowerCase()))
        .reduce((sum, e) => sum + Math.abs(Number(e.value) || 0), 0)
    );

    const grossSalary = Math.round(Number(s.grossSalary) || 0);

    const epfDeduction = Math.round(getActualAmount(s, 'epf', false));
    const esiDeduction = Math.round(getActualAmount(s, 'esi', false));
    const tdsDeduction = Math.round(getActualAmount(s, 'tds', false));
    const profTax = Math.round(getActualAmount(s, 'professional tax', false));
    const recovery = Math.round(getActualAmount(s, 'recovery', false));
    const advance = Math.round(getActualAmount(s, 'advance', false));

    const totalDeductions = Math.round(
      Number((s as any).totalDeductions) ||
      (epfDeduction + esiDeduction + tdsDeduction + profTax + recovery + advance)
    );
    const netSalary = Math.round(Number(s.netSalary) || (grossSalary - totalDeductions));

    return {
      srNo: index + 1,
      empSrNo: emp?.srNo || index + 1,
      name: (emp?.name || 'Staff').toUpperCase(),
      designation: (emp?.designation || 'N/A').toUpperCase(),
      department: groupName.toUpperCase(),
      contract: getExpiryLabel(emp),
      period: `${format(new Date(2000, s.month - 1, 1), 'MMM')} ${s.year}`,
      totalDays,
      presentDays,
      lwp,
      payableDays,
      baseAmount,
      increment,
      revisedBase,
      basicSalary,
      hra,
      da,
      medical,
      employerEpf,
      employerEsi,
      otherEarnings,
      grossSalary,
      epfDeduction,
      esiDeduction,
      tdsDeduction,
      profTax,
      recovery,
      advance,
      totalDeductions,
      netSalary,
      status: (s.status || 'draft').toUpperCase(),
      remarks: s.description || (s.status === 'pending' && s.pendingReason ? `Held: ${s.pendingReason}` : ''),
      paymentMode: (emp as any)?.paymentMethod || (emp?.accountNumber ? 'Bank Transfer' : 'Cash'),
      bankAccount: emp?.accountNumber ? `${emp.accountNumber}${emp.ifscCode ? ` (${emp.ifscCode})` : ''}` : 'N/A',
    };
  });
}

/**
 * Exports processed salary list to an Excel (.xlsx) file with professional formatting and totals.
 */
export function exportSalariesToExcel(
  salaries: Salary[],
  employees: Employee[],
  employeeGroups: EmployeeGroup[],
  options: SalaryExportOptions
): void {
  const processed = processSalariesForExport(salaries, employees, employeeGroups);

  const institutionTitle = 'SHIROMANI GURDWARA PARBANDHAK COMMITTEE (S.G.P.C.)';
  const branchText = options.branchName ? `Branch / Directorate: ${options.branchName}` : 'Central Payroll Register';
  const subtitle = `${options.title.toUpperCase()}  |  PERIOD: ${options.periodText}  |  STATUS: [${options.statusType.toUpperCase()}]`;
  const generatedOn = `Generated On: ${format(new Date(), 'dd-MMM-yyyy HH:mm:ss')}  |  Total Records: ${processed.length}`;

  const headers = [
    'Sr.',
    'Code',
    'Employee Name',
    'Designation',
    'Department',
    'Contract / Terms',
    'Period',
    'Total Days',
    'Present Days',
    'LWP',
    'Payable Days',
    'Base Amount (₹)',
    'Increment (₹)',
    'Revised Base (₹)',
    'Prorated Basic (₹)',
    'HRA (₹)',
    'DA (₹)',
    'Medical (₹)',
    'Employer EPF (₹)',
    'Employer ESI (₹)',
    'Other Earnings (₹)',
    'Gross Salary (₹)',
    'EPF Ded (₹)',
    'ESI Ded (₹)',
    'TDS Ded (₹)',
    'Prof Tax (₹)',
    'Recovery (₹)',
    'Advance (₹)',
    'Total Deductions (₹)',
    'Net Payable Salary (₹)',
    'Payment Mode',
    'Bank Account',
    'Status',
    'Remarks'
  ];

  const dataRows: any[][] = processed.map(r => [
    r.srNo,
    r.empSrNo,
    r.name,
    r.designation,
    r.department,
    r.contract,
    r.period,
    r.totalDays,
    r.presentDays,
    r.lwp,
    r.payableDays,
    r.baseAmount,
    r.increment,
    r.revisedBase,
    r.basicSalary,
    r.hra,
    r.da,
    r.medical,
    r.employerEpf,
    r.employerEsi,
    r.otherEarnings,
    r.grossSalary,
    r.epfDeduction,
    r.esiDeduction,
    r.tdsDeduction,
    r.profTax,
    r.recovery,
    r.advance,
    r.totalDeductions,
    r.netSalary,
    r.paymentMode,
    r.bankAccount,
    r.status,
    r.remarks
  ]);

  // Compute Totals
  const totalBase = processed.reduce((sum, r) => sum + r.baseAmount, 0);
  const totalInc = processed.reduce((sum, r) => sum + r.increment, 0);
  const totalRev = processed.reduce((sum, r) => sum + r.revisedBase, 0);
  const totalBasic = processed.reduce((sum, r) => sum + r.basicSalary, 0);
  const totalHra = processed.reduce((sum, r) => sum + r.hra, 0);
  const totalDa = processed.reduce((sum, r) => sum + r.da, 0);
  const totalMed = processed.reduce((sum, r) => sum + r.medical, 0);
  const totalEEpf = processed.reduce((sum, r) => sum + r.employerEpf, 0);
  const totalEEsi = processed.reduce((sum, r) => sum + r.employerEsi, 0);
  const totalOtherEarn = processed.reduce((sum, r) => sum + r.otherEarnings, 0);
  const totalGross = processed.reduce((sum, r) => sum + r.grossSalary, 0);
  const totalEpf = processed.reduce((sum, r) => sum + r.epfDeduction, 0);
  const totalEsi = processed.reduce((sum, r) => sum + r.esiDeduction, 0);
  const totalTds = processed.reduce((sum, r) => sum + r.tdsDeduction, 0);
  const totalPt = processed.reduce((sum, r) => sum + r.profTax, 0);
  const totalRec = processed.reduce((sum, r) => sum + r.recovery, 0);
  const totalAdv = processed.reduce((sum, r) => sum + r.advance, 0);
  const totalDed = processed.reduce((sum, r) => sum + r.totalDeductions, 0);
  const totalNet = processed.reduce((sum, r) => sum + r.netSalary, 0);

  const totalRow: any[] = [
    'TOTAL',
    '',
    `COUNT: ${processed.length}`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    totalBase,
    totalInc,
    totalRev,
    totalBasic,
    totalHra,
    totalDa,
    totalMed,
    totalEEpf,
    totalEEsi,
    totalOtherEarn,
    totalGross,
    totalEpf,
    totalEsi,
    totalTds,
    totalPt,
    totalRec,
    totalAdv,
    totalDed,
    totalNet,
    '',
    '',
    '',
    ''
  ];

  const fullSheetData: any[][] = [
    [institutionTitle],
    [branchText],
    [subtitle],
    [generatedOn],
    [], // empty spacer
    headers,
    ...dataRows,
    totalRow
  ];

  const ws = XLSX.utils.aoa_to_sheet(fullSheetData);

  // Column width hints
  ws['!cols'] = [
    { wch: 6 },  // Sr
    { wch: 8 },  // Code
    { wch: 26 }, // Name
    { wch: 22 }, // Designation
    { wch: 18 }, // Dept
    { wch: 20 }, // Contract
    { wch: 12 }, // Period
    { wch: 10 }, // Total Days
    { wch: 12 }, // Present Days
    { wch: 8 },  // LWP
    { wch: 12 }, // Payable Days
    { wch: 14 }, // Base
    { wch: 12 }, // Inc
    { wch: 14 }, // Rev Base
    { wch: 15 }, // Basic
    { wch: 11 }, // HRA
    { wch: 11 }, // DA
    { wch: 11 }, // Med
    { wch: 14 }, // E-EPF
    { wch: 14 }, // E-ESI
    { wch: 14 }, // Other E
    { wch: 16 }, // Gross
    { wch: 12 }, // EPF
    { wch: 12 }, // ESI
    { wch: 12 }, // TDS
    { wch: 11 }, // PT
    { wch: 12 }, // Rec
    { wch: 12 }, // Adv
    { wch: 16 }, // Tot Ded
    { wch: 18 }, // Net
    { wch: 16 }, // Pay Mode
    { wch: 22 }, // Bank
    { wch: 12 }, // Status
    { wch: 25 }, // Remarks
  ];

  const wb = XLSX.utils.book_new();
  const safeSheetName = options.statusType === 'Draft' ? 'Draft_Salaries' : options.statusType === 'Approved' ? 'Approved_Salaries' : 'Salary_Ledger';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

  const safeFilename = options.filename.endsWith('.xlsx') ? options.filename : `${options.filename}.xlsx`;
  XLSX.writeFile(wb, safeFilename);
}

/**
 * Exports processed salary list to a high-fidelity Landscape PDF document with institutional banners,
 * summary analytics boxes, and formal signatory blocks.
 */
export async function exportSalariesToPdf(
  salaries: Salary[],
  employees: Employee[],
  employeeGroups: EmployeeGroup[],
  options: SalaryExportOptions
): Promise<any> {
  const processed = processSalariesForExport(salaries, employees, employeeGroups);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Primary Header
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  const institution = (options.branchName || 'S.G.P.C. INSTITUTIONAL PAYROLL').toUpperCase();
  doc.text(institution, pageWidth / 2, 28, { align: 'center' });

  // Banner based on Status
  doc.setFontSize(11);
  if (options.statusType === 'Draft') {
    doc.setTextColor(180, 83, 9); // Amber
    doc.text('PRELIMINARY SALARY BILL (DRAFT WORKING ESTIMATE - NOT SANCTIONED)', pageWidth / 2, 43, { align: 'center' });
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`BRANCH WORKING ESTIMATE  |  PERIOD: ${options.periodText}  |  STATUS: [DRAFT PREVIEW]`, pageWidth / 2, 56, { align: 'center' });
  } else if (options.statusType === 'Submitted') {
    doc.setTextColor(29, 78, 216); // Blue
    doc.text('SALARY BILL SUBMITTED FOR SANCTION (AWAITING ADMINISTRATIVE CLEARANCE)', pageWidth / 2, 43, { align: 'center' });
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`CENTRAL AUDIT QUEUE  |  PERIOD: ${options.periodText}  |  STATUS: [SUBMITTED]`, pageWidth / 2, 56, { align: 'center' });
  } else {
    doc.setTextColor(16, 185, 129); // Emerald
    doc.text('CONSOLIDATED SALARY DISBURSEMENT REGISTER (SANCTIONED & APPROVED)', pageWidth / 2, 43, { align: 'center' });
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`OFFICIAL DISBURSEMENT ORDER  |  PERIOD: ${options.periodText}  |  STATUS: [SANCTIONED & APPROVED]`, pageWidth / 2, 56, { align: 'center' });
  }
  doc.setTextColor(0, 0, 0);

  // AutoTable Headers
  const headCol1: any[] = [
    { content: 'EMPLOYEE DETAILS', colSpan: 5, styles: { halign: 'center', fillColor: [226, 232, 240] } },
    { content: 'ATTENDANCE & BASE', colSpan: 5, styles: { halign: 'center', fillColor: [241, 245, 249] } },
    { content: 'EMPLOYER SHARE', colSpan: 2, styles: { halign: 'center', fillColor: [226, 232, 240] } },
    { content: 'GROSS', colSpan: 1, styles: { halign: 'center', fillColor: [241, 245, 249] } },
    { content: 'DEDUCTIONS', colSpan: 3, styles: { halign: 'center', fillColor: [226, 232, 240] } },
    { content: 'TOTAL DED', colSpan: 1, styles: { halign: 'center', fillColor: [241, 245, 249] } },
    { content: 'NET PAYABLE', colSpan: 1, styles: { halign: 'center', fillColor: [226, 232, 240] } },
    { content: 'STATUS', colSpan: 1, styles: { halign: 'center', fillColor: [241, 245, 249] } },
  ];

  // Check if TDS is applicable across the exported salaries
  const hasTds = processed.some(r => r.tdsDeduction > 0) ||
    salaries.some(s => (s.tdsDeduction !== undefined && Number(s.tdsDeduction) > 0) ||
      s.deductions?.some(d => d.name.toLowerCase().includes('tds') && d.isApplicable !== false && Number(d.value) > 0) ||
      (s.fleetBreakdown && s.fleetBreakdown.some(v => (v.tds || 0) > 0))
    );

  const headCol2: string[] = [
    'SR.', 'CODE', 'STAFF NAME', 'DESIGNATION', 'DEPARTMENT',
    'BASE', 'INC.', 'REVISED', 'DAYS', 'BASIC',
    'EPF', 'ESI',
    'GROSS',
    'EPF', hasTds ? 'ESI/TDS' : 'ESI', 'ADV/REC',
    'TOT DED',
    'NET PAY',
    'STATUS'
  ];

  const head = [headCol1, headCol2];

  const body: any[] = processed.map(r => [
    r.srNo,
    r.empSrNo,
    r.name,
    r.designation,
    r.department,
    r.baseAmount,
    r.increment,
    r.revisedBase,
    `${r.payableDays}/${r.totalDays}`,
    r.basicSalary,
    r.employerEpf,
    r.employerEsi,
    r.grossSalary,
    r.epfDeduction,
    hasTds ? (r.esiDeduction + r.tdsDeduction) : r.esiDeduction,
    r.advance + r.recovery + r.profTax,
    r.totalDeductions,
    r.netSalary,
    r.status
  ]);

  // Compute Totals
  const totalBase = processed.reduce((sum, r) => sum + r.baseAmount, 0);
  const totalInc = processed.reduce((sum, r) => sum + r.increment, 0);
  const totalRev = processed.reduce((sum, r) => sum + r.revisedBase, 0);
  const totalBasic = processed.reduce((sum, r) => sum + r.basicSalary, 0);
  const totalEEpf = processed.reduce((sum, r) => sum + r.employerEpf, 0);
  const totalEEsi = processed.reduce((sum, r) => sum + r.employerEsi, 0);
  const totalGross = processed.reduce((sum, r) => sum + r.grossSalary, 0);
  const totalEpf = processed.reduce((sum, r) => sum + r.epfDeduction, 0);
  const totalEsiOnly = processed.reduce((sum, r) => sum + r.esiDeduction, 0);
  const totalTds = processed.reduce((sum, r) => sum + r.tdsDeduction, 0);
  const totalEsiTds = hasTds ? processed.reduce((sum, r) => sum + (r.esiDeduction + r.tdsDeduction), 0) : totalEsiOnly;
  const totalOtherDed = processed.reduce((sum, r) => sum + (r.advance + r.recovery + r.profTax), 0);
  const totalDed = processed.reduce((sum, r) => sum + r.totalDeductions, 0);
  const totalNet = processed.reduce((sum, r) => sum + r.netSalary, 0);

  const totalRow: any[] = [
    { content: `TOTAL (${processed.length} STAFF)`, colSpan: 5, styles: { fontStyle: 'bold', halign: 'left', fillColor: [241, 245, 249] } },
    totalBase,
    totalInc,
    totalRev,
    '',
    totalBasic,
    totalEEpf,
    totalEEsi,
    totalGross,
    totalEpf,
    totalEsiTds,
    totalOtherDed,
    totalDed,
    totalNet,
    ''
  ];

  body.push(totalRow);

  const watermarkText = options.statusType === 'Draft'
    ? 'DRAFT - PRELIMINARY ESTIMATE'
    : (options.statusType === 'Submitted' ? 'SUBMITTED - PENDING SANCTION' : '');

  (doc as any).autoTable({
    head,
    body,
    startY: 68,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 3,
      lineWidth: 0.1,
      lineColor: [203, 213, 225],
      textColor: [15, 23, 42],
    },
    headStyles: {
      fontStyle: 'bold',
      halign: 'center',
      textColor: [15, 23, 42],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 24 }, // Sr
      1: { halign: 'center', cellWidth: 28 }, // Code
      2: { halign: 'left', cellWidth: 105 },  // Name
      3: { halign: 'left', cellWidth: 85 },   // Desig
      4: { halign: 'left', cellWidth: 70 },   // Dept
      5: { halign: 'right' }, // Base
      6: { halign: 'right' }, // Inc
      7: { halign: 'right' }, // Rev
      8: { halign: 'center' },// Days
      9: { halign: 'right' }, // Basic
      10: { halign: 'right' }, // E-EPF
      11: { halign: 'right' }, // E-ESI
      12: { halign: 'right', fontStyle: 'bold' }, // Gross
      13: { halign: 'right' }, // EPF
      14: { halign: 'right' }, // ESI/TDS
      15: { halign: 'right' }, // Other Ded
      16: { halign: 'right', fontStyle: 'bold' }, // Tot Ded
      17: { halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] }, // Net
      18: { halign: 'center', cellWidth: 50 }, // Status
    },
    didDrawPage: () => {
      if (watermarkText) {
        doc.saveGraphicsState();
        doc.setFontSize(36);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(240, 240, 245);
        try {
          doc.text(watermarkText, pageWidth / 2, pageHeight / 2, { align: 'center', angle: 25 });
        } catch (e) {
          doc.text(watermarkText, pageWidth / 2, pageHeight / 2, { align: 'center' });
        }
        doc.restoreGraphicsState();
      }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 18;
  const adminCharge = Math.round(totalEpf / 24);

  // If there is enough room on the current page for summary and signatures, keep on current page, else add page
  if (finalY + 110 < pageHeight) {
    (doc as any).autoTable({
      head: [['Salary Breakdown Summary', 'Amount (INR)']],
      body: [
        ['Aggregate Gross Salary', totalGross.toLocaleString('en-IN')],
        ['EPF Administrative Charges (EPF / 24)', adminCharge.toLocaleString('en-IN')],
        ['Total Disbursal Net Payable', totalNet.toLocaleString('en-IN')],
        ['Grand Institutional Cost', (totalGross + adminCharge).toLocaleString('en-IN')]
      ],
      startY: finalY,
      tableWidth: 260,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2.5 },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] }
    });

    const complianceMatrixBody: any[] = [
      ['Total Employee EPF Deduction', totalEpf.toLocaleString('en-IN')],
      ['Total Employer EPF Share', totalEEpf.toLocaleString('en-IN')],
      ['Total ESI Remittance (Employee + Employer)', (totalEsiOnly + totalEEsi).toLocaleString('en-IN')],
    ];

    if (hasTds && totalTds > 0) {
      complianceMatrixBody.push(['Total TDS Remittance (Income Tax / 194C)', totalTds.toLocaleString('en-IN')]);
      complianceMatrixBody.push(['Total Statutory Compliance Pool', (totalEpf + totalEEpf + totalEsiOnly + totalTds + totalEEsi + adminCharge).toLocaleString('en-IN')]);
    } else {
      complianceMatrixBody.push(['Total Statutory Compliance Pool', (totalEpf + totalEEpf + totalEsiOnly + totalEEsi + adminCharge).toLocaleString('en-IN')]);
    }

    (doc as any).autoTable({
      head: [['Compliance Remittance Matrix', 'Amount (INR)']],
      body: complianceMatrixBody,
      startY: finalY,
      margin: { left: 340 },
      tableWidth: 270,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2.5 },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] }
    });
  }

  // Signature Block
  const sigY = pageHeight - 35;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);

  if (options.statusType === 'Draft') {
    doc.text('Prepared By: (Branch Accountant)', 60, sigY);
    doc.text('Checked By: (Office Suptd. / Bursar)', pageWidth / 2 - 60, sigY);
    doc.text('Forwarded By: (Branch Head / Principal)', pageWidth - 100, sigY, { align: 'right' });
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(120, 120, 120);
    doc.text('* Preliminary draft prepared by branch. Subject to Central Directorate audit clearance and formal disbursal sanction.', 60, sigY + 12);
  } else if (options.statusType === 'Submitted') {
    doc.text('Submitted By: (Branch Accountant)', 60, sigY);
    doc.text('Verified By: (Branch Head / Principal)', pageWidth / 2 - 60, sigY);
    doc.text('Audit Review: (SGPC Directorate Desk)', pageWidth - 100, sigY, { align: 'right' });
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(120, 120, 120);
    doc.text('* Formally submitted by branch. Registered in central audit queue awaiting final sanction order.', 60, sigY + 12);
  } else {
    doc.text('Accountant (Prepared)', 60, sigY);
    doc.text('Principal / Branch Head (Certified)', pageWidth / 2 - 60, sigY);
    doc.text('Secretary Education / Director (Sanctioned)', pageWidth - 100, sigY, { align: 'right' });
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(120, 120, 120);
    doc.text('* Certified authentic and officially registered in SGPC institutional ledger. Sanctioned for bank disbursal.', 60, sigY + 12);
  }

  // Stamp Verifiable QR Code & Security Metadata
  if (options.includeQrCode) {
    try {
      const docId = uuidv4();
      const timestamp = new Date().toISOString();
      let baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org';
      if (typeof window !== 'undefined' && ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(window.location.hostname)) {
        baseUrl = 'https://www.sgpcledger.org';
      }
      const qrUrl = `${baseUrl}/verify?id=${docId}`;

      const qrDataUrl = await QRCode.toDataURL(qrUrl, {
        margin: 1,
        width: 140,
        color: { dark: '#0f172a', light: '#ffffff' }
      });

      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        // High-clarity QR Code at upper right
        doc.addImage(qrDataUrl, 'PNG', pageWidth - 78, 10, 50, 50);
        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(71, 85, 105);
        doc.text('SCAN TO VERIFY', pageWidth - 53, 66, { align: 'center' });
        doc.setFontSize(6);
        doc.setFont('helvetica', 'normal');
        doc.text(`ID: ${docId.substring(0, 8).toUpperCase()}`, pageWidth - 53, 73, { align: 'center' });

        // Security footer on every page
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`SGPC DIGITAL CERTIFICATION: Doc ID ${docId}  |  STATUS: [SANCTIONED & APPROVED]  |  DATE: ${new Date(timestamp).toLocaleString('en-IN')}`, 30, pageHeight - 12);
      }

      const checksumString = `${docId}|${options.title || 'Approved Salary Disbursement Register'}|${timestamp}|${options.userId || 'system'}|${options.branchId || 'central'}`;
      const checksum = await generateChecksum(checksumString);

      const logData: SecureDocumentLog = {
        id: docId,
        type: 'PDF',
        title: options.title || 'Approved Salary Disbursement Register',
        generatedBy: options.userId || 'system',
        creatorName: options.branchName || 'SGPC Institutional Authority',
        branchId: options.branchId || 'central',
        branchName: options.branchName || 'SGPC Institutional Payroll Desk',
        timestamp,
        checksum,
        approvalStatus: 'Approved',
        isApproved: true,
        approverName: options.branchName || 'Central Administrative Authority',
        approverRole: 'Director / Secretary Education',
        signatoryAuthority: 'SGPC Institutional Authority',
        approvalRemarks: `Official sanctioned salary disbursement register containing ${salaries.length} verified records.`
      };

      // Dual registration: direct client Firestore save + server admin API
      if (firestore) {
        try {
          await setDoc(firestoreDoc(firestore, 'secure_documents', docId), logData);
        } catch (clientErr) {
          console.warn('[SalaryExport] Firestore direct save warning:', clientErr);
        }
      }

      try {
        if (typeof window !== 'undefined' && typeof fetch === 'function') {
          await fetch('/api/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ logData })
          });
        }
      } catch (apiErr) {
        console.warn('[SalaryExport] Server verify registration warning:', apiErr);
      }
    } catch (qrErr) {
      console.warn('[SalaryExport] Could not generate QR stamp:', qrErr);
    }
  }

  const safeFilename = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
  doc.save(safeFilename);
  return doc;
}

/**
 * Directly exports approved salaries with an embedded official verification QR code.
 */
export async function exportApprovedSalaryWithQr(
  salaries: Salary[],
  employees: Employee[],
  employeeGroups: EmployeeGroup[],
  options: {
    periodText: string;
    branchName?: string;
    filename?: string;
    userId?: string;
    branchId?: string;
  }
): Promise<any> {
  const safeFilename = options.filename || `Approved_Salaries_with_QR_Code_${options.periodText.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  return await exportSalariesToPdf(salaries, employees, employeeGroups, {
    title: 'Consolidated Salary Disbursement Register',
    filename: safeFilename,
    periodText: options.periodText,
    branchName: options.branchName || 'SGPC Institutional Payroll Desk',
    statusType: 'Approved',
    includeQrCode: true,
    userId: options.userId,
    branchId: options.branchId,
  });
}
