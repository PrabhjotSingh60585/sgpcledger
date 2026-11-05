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
import { getSalaryPdfDensityScale, getSalaryPdfLayoutSettings } from '@/lib/salary-pdf-settings';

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

  // First look in itemized deductions / earnings arrays for exact match
  const list = isEarning ? (s.earnings || []) : (s.deductions || []);
  const comp = list.find(c => c.name.trim().toLowerCase() === searchName || c.name.trim().toLowerCase().includes(searchName));
  if (comp && typeof comp.value === 'number') return Math.abs(comp.value);

  if (isEarning) {
    if (searchName === 'employer epf') return val(s.employerEpf);
    if (searchName === 'employer esi') return val(s.employerEsi);
    if (searchName === 'hra') return val(s.hra);
    if (searchName === 'da') return val(s.da);
    if (searchName === 'medical allowance') return val(s.medicalAllowance);
  } else {
    if (searchName === 'epf') return val(s.epfDeduction);
    if (searchName === 'esi') return val(s.esiDeduction);
    if (searchName === 'tds') {
      // Guard against legacy records where tdsDeduction was mistakenly assigned totalDeductions
      const otherDeds = val(s.epfDeduction) + val(s.esiDeduction) + val(s.professionalTax) + val(s.recovery) + val(s.advance);
      if (s.tdsDeduction !== undefined && s.tdsDeduction > 0) {
        if (s.totalDeductions !== undefined && s.totalDeductions > 0 && s.tdsDeduction === s.totalDeductions && otherDeds > 0) {
          // Legacy corrupted record: tdsDeduction was set to totalDeductions despite having EPF/ESI/etc.
          return Math.max(0, s.totalDeductions - otherDeds);
        }
        return val(s.tdsDeduction);
      }
      if (s.fleetBreakdown && s.fleetBreakdown.length > 0) {
        return s.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0);
      }
      return 0;
    }
    if (searchName === 'professional tax') return val(s.professionalTax);
    if (searchName === 'recovery') return val(s.recovery);
    if (searchName === 'advance') return val(s.advance);
  }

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

function getSalaryIncrement(salary: Salary, employee?: Employee): number {
  const baseAmount = Math.round(Number(salary.baseAmount) || Number(employee?.amount) || 0);
  const adjustment = salary.salaryAdjustment;
  if (adjustment) {
    const amount = Math.round(
      (Number(adjustment.amount) || 0) +
      (baseAmount * (Number(adjustment.percentage) || 0)) / 100
    );
    if (amount !== 0) return adjustment.type === 'decrease' ? -amount : amount;
  }

  const periodStart = new Date(salary.year, salary.month - 1, 1);
  const periodEnd = new Date(salary.year, salary.month, 1);
  return (employee?.increments || [])
    .filter((increment) => {
      if (increment.status === 'Pending' || increment.status === 'Rejected') return false;
      const effectiveDate = parseISO(increment.effectiveDate || increment.date);
      return isValid(effectiveDate) && effectiveDate >= periodStart && effectiveDate < periodEnd;
    })
    .reduce((total, increment) => {
      const difference = Number(increment.newAmount) - Number(increment.previousAmount);
      return total + (Number.isFinite(difference) ? Math.round(difference) : 0);
    }, 0);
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
    const increment = getSalaryIncrement(s, emp);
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
      epfDeduction + esiDeduction + tdsDeduction + profTax + recovery + advance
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
    'Base Amount (â‚¹)',
    'Increment (â‚¹)',
    'Revised Base (â‚¹)',
    'Prorated Basic (â‚¹)',
    'HRA (â‚¹)',
    'DA (â‚¹)',
    'Medical (â‚¹)',
    'Employer EPF (â‚¹)',
    'Employer ESI (â‚¹)',
    'Other Earnings (â‚¹)',
    'Gross Salary (â‚¹)',
    'EPF Ded (â‚¹)',
    'ESI Ded (â‚¹)',
    'TDS Ded (â‚¹)',
    'Prof Tax (â‚¹)',
    'Recovery (â‚¹)',
    'Advance (â‚¹)',
    'Total Deductions (â‚¹)',
    'Net Payable Salary (â‚¹)',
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
  // Grand totals must match the column values row-for-row: sum the stored
  // per-row totals (which already include EPF+ESI+TDS+PT+recovery+advance)
  // instead of recombining components (stale stored rows would mismatch).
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

  const layoutSettings = getSalaryPdfLayoutSettings();
  const densityScale = getSalaryPdfDensityScale(layoutSettings.density);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: layoutSettings.pageSize });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // â”€â”€â”€ Colors â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const TEAL       = [0, 128, 128] as [number,number,number];
  const TEAL_LIGHT = [204, 229, 229] as [number,number,number];
  const SLATE_DARK = [15, 23, 42] as [number,number,number];
  const SLATE_LIGHT= [241, 245, 249] as [number,number,number];
  const SLATE_MID  = [226, 232, 240] as [number,number,number];
  const WHITE      = [255, 255, 255] as [number,number,number];
  const GREEN_DARK = [4, 120, 87] as [number,number,number];
  const AMBER      = [146, 64, 14] as [number,number,number];
  const BLUE       = [29, 78, 216] as [number,number,number];

  // â”€â”€â”€ Status colours â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const statusColor = options.statusType === 'Draft' ? AMBER
    : options.statusType === 'Submitted' ? BLUE
    : TEAL;

  // â”€â”€â”€ QR Code (generated first so we have the docId for header) â”€â”€â”€â”€â”€
  let qrDataUrl: string | null = null;
  let docId = uuidv4();
  if (options.includeQrCode) {
    try {
      let baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org';
      if (typeof window !== 'undefined' && ['localhost','127.0.0.1','0.0.0.0','::1'].includes(window.location.hostname)) {
        baseUrl = 'https://www.sgpcledger.org';
      }
      const qrUrl = `${baseUrl}/verify?id=${docId}`;
      qrDataUrl = await QRCode.toDataURL(qrUrl, { margin: 1, width: 160, color: { dark: '#0f172a', light: '#ffffff' } });
    } catch {}
  }

  const timestamp = new Date().toISOString();
  const dateStr = format(new Date(), 'M/d/yyyy, h:mm:ss a');
  const institution = (options.branchName || 'S.G.P.C. INSTITUTIONAL PAYROLL').toUpperCase();

  // â”€â”€â”€ Header Band â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const headerH = 68;
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, pageWidth, headerH, 'F');

  // Left: SGPC doc info
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...WHITE);
  const qrLeft = 12;
  const textLeft = qrLeft + (qrDataUrl ? 58 : 0);
  doc.text(`SGPC SECURE DOC ID: ${docId.substring(0,8).toUpperCase()}-${docId.substring(9,13).toUpperCase()}-...`, qrLeft, 13);
  doc.text(`BRANCH: ${institution}`, qrLeft, 22);
  doc.text(`STATUS: [${options.statusType.toUpperCase()}]   |   DATE: ${dateStr}`, qrLeft, 31);

  // Center: Institution Name + Bill Type
  const centerX = pageWidth / 2;
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...WHITE);
  doc.text(institution, centerX, 22, { align: 'center' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  const billLabel = options.statusType === 'Draft'
    ? 'PRELIMINARY SALARY BILL (DRAFT WORKING ESTIMATE - NOT SANCTIONED)'
    : options.statusType === 'Submitted'
    ? 'SALARY BILL SUBMITTED FOR SANCTION (AWAITING ADMINISTRATIVE CLEARANCE)'
    : 'CONSOLIDATED SALARY DISBURSEMENT BILL (SANCTIONED & APPROVED)';
  doc.text(billLabel, centerX, 36, { align: 'center' });

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`OFFICIAL DISBURSEMENT ORDER  |  PERIOD: ${options.periodText}  |  DOCUMENT STATUS: [${options.statusType.toUpperCase()}]`, centerX, 49, { align: 'center' });

  // Right: QR Code
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', pageWidth - 65, 6, 56, 56);
  }

  // â”€â”€â”€ Table Setup â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const hasTds = processed.some(r => r.tdsDeduction > 0) ||
    salaries.some(s => (s.tdsDeduction !== undefined && Number(s.tdsDeduction) > 0) ||
      s.deductions?.some(d => d.name.toLowerCase().includes('tds') && d.isApplicable !== false && Number(d.value) > 0) ||
      (s.fleetBreakdown && s.fleetBreakdown.some(v => (v.tds || 0) > 0))
    );

  const headCol1: any[] = [
    { content: 'EMPLOYEE DETAILS', colSpan: 4, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } },
    { content: 'SALARY MATRIX', colSpan: 5, styles: { halign: 'center', fillColor: TEAL_LIGHT, textColor: SLATE_DARK, fontStyle: 'bold' } },
    { content: 'EMPLOYER SHARE', colSpan: 2, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } },
    { content: 'GROSS', colSpan: 1, styles: { halign: 'center', fillColor: TEAL_LIGHT, textColor: SLATE_DARK, fontStyle: 'bold' } },
    { content: 'DEDUCTIONS', colSpan: 2, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } },
    { content: 'TOTAL DED', colSpan: 1, styles: { halign: 'center', fillColor: TEAL_LIGHT, textColor: SLATE_DARK, fontStyle: 'bold' } },
    { content: 'NET PAY', colSpan: 1, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } },
  ];

  const headCol2: string[] = [
    'SR.', 'NAME', 'DESIG', 'CONTRACT',
    'BASIC', 'INC.', 'REVISED', 'DAYS', 'PRORATED',
    'EPF', 'ESI',
    'GROSS',
    'EPF', hasTds ? 'ESI/TDS' : 'ESI',
    'TOTAL DED',
    'NET PAY',
  ];

  const head = [headCol1, headCol2];

  const body: any[] = processed.map(r => [
    r.empSrNo,
    r.name,
    r.designation,
    r.contract,
    r.baseAmount || 0,
    r.increment || 0,
    r.revisedBase || r.baseAmount || 0,
    r.payableDays,
    r.basicSalary,
    r.employerEpf,
    r.employerEsi,
    r.grossSalary,
    r.epfDeduction,
    hasTds ? (r.esiDeduction + r.tdsDeduction) : r.esiDeduction,
    r.totalDeductions,
    r.netSalary,
  ]);

  // Totals
  const totalBase  = processed.reduce((s, r) => s + r.baseAmount, 0);
  const totalInc   = processed.reduce((s, r) => s + r.increment, 0);
  const totalRev   = processed.reduce((s, r) => s + (r.revisedBase || r.baseAmount), 0);
  const totalBasic = processed.reduce((s, r) => s + r.basicSalary, 0);
  const totalEEpf  = processed.reduce((s, r) => s + r.employerEpf, 0);
  const totalEEsi  = processed.reduce((s, r) => s + r.employerEsi, 0);
  const totalGross = processed.reduce((s, r) => s + r.grossSalary, 0);
  const totalEpf   = processed.reduce((s, r) => s + r.epfDeduction, 0);
  const totalEsiOnly = processed.reduce((s, r) => s + r.esiDeduction, 0);
  const totalTds   = processed.reduce((s, r) => s + r.tdsDeduction, 0);
  const totalEsiTds = hasTds ? processed.reduce((s, r) => s + r.esiDeduction + r.tdsDeduction, 0) : totalEsiOnly;
  // Grand totals must match the column values row-for-row: sum the stored
  // per-row totals (which already include EPF+ESI+TDS+PT+recovery+advance)
  // instead of recombining components (stale stored rows would mismatch).
  const totalDed   = processed.reduce((s, r) => s + r.totalDeductions, 0);
  const totalNet   = processed.reduce((s, r) => s + r.netSalary, 0);

  const totalRow: any[] = [
    { content: `TOTAL`, colSpan: 1, styles: { fontStyle: 'bold', halign: 'center', fillColor: SLATE_LIGHT } },
    { content: '', colSpan: 3, styles: { fontStyle: 'bold', halign: 'left', fillColor: SLATE_LIGHT } },
    { content: totalBase, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalInc,  styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalRev,  styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: '',        styles: { fillColor: SLATE_LIGHT } },
    { content: totalBasic,styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalEEpf, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalEEsi, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalGross,styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalEpf,  styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalEsiTds, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalDed,  styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalNet,  styles: { fontStyle: 'bold', halign: 'right', fillColor: [209, 250, 229] } },
  ];
  body.push(totalRow);

  // Watermark for non-approved
  const watermarkText = options.statusType === 'Draft'
    ? 'DRAFT - PRELIMINARY ESTIMATE'
    : (options.statusType === 'Submitted' ? 'SUBMITTED - PENDING SANCTION' : '');

  (doc as any).autoTable({
    head,
    body,
    startY: headerH + 4,
    theme: 'grid',
    styles: {
      fontSize: 7 * densityScale,
      cellPadding: { top: 3 * densityScale, bottom: 3 * densityScale, left: 2.5 * densityScale, right: 2.5 * densityScale },
      lineWidth: 0.3,
      lineColor: [180, 210, 210],
      textColor: SLATE_DARK,
      font: 'helvetica',
    },
    headStyles: {
      fontStyle: 'bold',
      halign: 'center',
      textColor: SLATE_DARK,
      fontSize: 7 * densityScale,
    },
    columnStyles: {
      0:  { halign: 'center', cellWidth: 22 },     // SR
      1:  { halign: 'left',   cellWidth: 95 },     // NAME
      2:  { halign: 'left',   cellWidth: 70 },     // DESIG
      3:  { halign: 'left',   cellWidth: 88 },     // CONTRACT
      4:  { halign: 'right',  cellWidth: 42 },     // BASIC
      5:  { halign: 'right',  cellWidth: 24 },     // INC
      6:  { halign: 'right',  cellWidth: 42 },     // REVISED
      7:  { halign: 'center', cellWidth: 28 },     // DAYS
      8:  { halign: 'right',  cellWidth: 42 },     // PRORATED
      9:  { halign: 'right',  cellWidth: 32 },     // E-EPF
      10: { halign: 'right',  cellWidth: 28 },     // E-ESI
      11: { halign: 'right',  cellWidth: 42, fontStyle: 'bold' }, // GROSS
      12: { halign: 'right',  cellWidth: 28 },     // EPF
      13: { halign: 'right',  cellWidth: 32 },     // ESI/TDS
      14: { halign: 'right',  cellWidth: 36, fontStyle: 'bold' }, // TOT DED
      15: { halign: 'right',  cellWidth: 38, fontStyle: 'bold', textColor: GREEN_DARK }, // NET PAY
    },
    didParseCell: (data: any) => {
      // Alternate row tinting
      if (data.section === 'body' && data.row.index < processed.length) {
        if (data.row.index % 2 === 0) {
          data.cell.styles.fillColor = WHITE;
        } else {
          data.cell.styles.fillColor = [240, 253, 250]; // very light teal
        }
      }
    },
    didDrawPage: () => {
      if (watermarkText) {
        doc.saveGraphicsState();
        doc.setFontSize(36);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(240, 240, 245);
        try { doc.text(watermarkText, pageWidth / 2, pageHeight / 2, { align: 'center', angle: 25 }); }
        catch { doc.text(watermarkText, pageWidth / 2, pageHeight / 2, { align: 'center' }); }
        doc.restoreGraphicsState();
      }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 14;
  const adminCharge = Math.round(totalEpf / 24);
  const totalEpfRemittance = totalEpf + totalEEpf;
  const totalEsiRemittance = totalEsiOnly + totalEEsi;
  const totalComplianceFund = totalEpfRemittance + totalEsiRemittance + (hasTds ? totalTds : 0) + adminCharge;

  if (finalY + 95 < pageHeight) {
    // Left summary: Salary Breakdown
    (doc as any).autoTable({
      head: [[ { content: 'Salary Breakdown Summary', styles: { fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } }, { content: 'Amount (INR)', styles: { fillColor: TEAL, textColor: WHITE, fontStyle: 'bold', halign: 'right' } }]],
      body: [
        ['Aggregate Gross Salary', totalGross.toLocaleString('en-IN')],
        ['EPF Admin Charges (EPF / 24)', adminCharge.toLocaleString('en-IN')],
        ['Grand Institutional Cost', (totalGross + adminCharge).toLocaleString('en-IN')],
      ],
      startY: finalY,
      tableWidth: 240,
      theme: 'grid',
      styles: { fontSize: 7.5 * densityScale, cellPadding: 3 * densityScale, lineColor: [180, 210, 210], lineWidth: 0.3 },
      headStyles: { fontSize: 7.5 * densityScale },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });

    // Right summary: Funds to Submit
    (doc as any).autoTable({
      head: [[ { content: 'Funds to Submit (EPF/ESI/TDS)', styles: { fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } }, { content: 'Amount (INR)', styles: { fillColor: TEAL, textColor: WHITE, fontStyle: 'bold', halign: 'right' } }]],
      body: [
        [`Total EPF Remittance (EPF Ded + Admin)`, totalEpfRemittance.toLocaleString('en-IN')],
        [`Total ESI Remittance (ESI Ded.)`, totalEsiRemittance.toLocaleString('en-IN')],
        ...(hasTds && totalTds > 0 ? [['Total TDS Remittance (194C)', totalTds.toLocaleString('en-IN')]] : []),
        ['Total Compliance Fund', totalComplianceFund.toLocaleString('en-IN')],
      ],
      startY: finalY,
      margin: { left: 290 },
      tableWidth: 260,
      theme: 'grid',
      styles: { fontSize: 7.5 * densityScale, cellPadding: 3 * densityScale, lineColor: [180, 210, 210], lineWidth: 0.3 },
      headStyles: { fontSize: 7.5 * densityScale },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  // â”€â”€â”€ Signature Block â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const sigY = pageHeight - 38;
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.5);

  const sigPositions = [60, pageWidth / 2, pageWidth - 90];
  const sigLabels = options.statusType === 'Draft'
    ? ['Prepared By (Branch Accountant)', 'Checked By (Office Suptd.)', 'Forwarded By (Branch Head)']
    : options.statusType === 'Submitted'
    ? ['Submitted By (Branch Accountant)', 'Verified By (Branch Head)', 'Audit Review (SGPC Directorate)']
    : ['Accountant', 'Principal', 'Secretary Education'];

  sigPositions.forEach((x, i) => {
    const align = i === 0 ? 'left' : i === 1 ? 'center' : 'right';
    doc.line(i === 0 ? x : (i === 1 ? x - 75 : x - 130), sigY - 8, i === 0 ? x + 130 : (i === 1 ? x + 75 : x), sigY - 8);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_DARK);
    doc.text(sigLabels[i], x, sigY, { align });
  });

  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(120, 120, 120);
  const footNote = options.statusType === 'Draft'
    ? '* Preliminary draft â€” subject to Central Directorate audit clearance and formal disbursal sanction.'
    : options.statusType === 'Submitted'
    ? '* Formally submitted. Registered in central audit queue awaiting final sanction order.'
    : '* Officially audited and sanctioned for bank disbursal under SGPC Service Rules.';
  doc.text(footNote, pageWidth / 2, sigY + 14, { align: 'center' });

  // â”€â”€â”€ QR Code on all pages + Security footer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (options.includeQrCode && qrDataUrl) {
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      if (i > 1) {
        // Re-draw teal bar on subsequent pages
        doc.setFillColor(...TEAL);
        doc.rect(0, 0, pageWidth, 20, 'F');
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...WHITE);
        doc.text(`${institution}  â€”  ${billLabel}  (Page ${i}/${pageCount})`, pageWidth / 2, 13, { align: 'center' });
        doc.addImage(qrDataUrl, 'PNG', pageWidth - 65, 4, 14, 14);
      }
      // Security footer
      doc.setFontSize(6);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`SGPC SECURE DOC ID: ${docId}  |  STATUS: [${options.statusType.toUpperCase()}]  |  DATE: ${dateStr}  |  Page ${i}/${pageCount}`, 18, pageHeight - 6);
    }

    // â”€â”€â”€ Firestore + API Registration â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    try {
      const checksumString = `${docId}|${options.title||'Salary Register'}|${timestamp}|${options.userId||'system'}|${options.branchId||'central'}`;
      const checksum = await generateChecksum(checksumString);
      const logData: SecureDocumentLog = {
        id: docId, type: 'PDF',
        title: options.title || 'Salary Disbursement Register',
        generatedBy: options.userId || 'system',
        creatorName: options.branchName || 'SGPC Authority',
        branchId: options.branchId || 'central',
        branchName: options.branchName || 'SGPC Payroll Desk',
        timestamp, checksum,
        approvalStatus: 'Approved', isApproved: true,
        approverName: options.branchName || 'Central Authority',
        approverRole: 'Director / Secretary Education',
        signatoryAuthority: 'SGPC Institutional Authority',
        approvalRemarks: `Sanctioned salary register: ${salaries.length} records.`,
      };
      if (firestore) {
        try { await setDoc(firestoreDoc(firestore, 'secure_documents', docId), logData); } catch {}
      }
      try {
        if (typeof window !== 'undefined') {
          await fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ logData }) });
        }
      } catch {}
    } catch {}
  }

  const safeFilename = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
  doc.save(safeFilename);
  return doc;
}

/**
 * Exports a single employee's approved salary as an individual payslip-style PDF.
 * Used for the per-row "Download PDF" button in the Approved ledger.
 */
export async function exportSingleSalaryToPdf(
  salary: Salary,
  employees: Employee[],
  employeeGroups: EmployeeGroup[],
  options: {
    periodText: string;
    branchName?: string;
    filename?: string;
  }
): Promise<any> {
  const processed = processSalariesForExport([salary], employees, employeeGroups);
  const r = processed[0];
  if (!r) return null;

  const layoutSettings = getSalaryPdfLayoutSettings();
  const densityScale = getSalaryPdfDensityScale(layoutSettings.density);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: layoutSettings.pageSize });
  const pageWidth = doc.internal.pageSize.getWidth();

  const TEAL: [number, number, number] = [0, 128, 128];
  const SLATE_DARK: [number, number, number] = [15, 23, 42];
  const GREEN_DARK: [number, number, number] = [4, 120, 87];
  const WHITE: [number, number, number] = [255, 255, 255];

  const institution = (options.branchName || 'S.G.P.C. INSTITUTIONAL PAYROLL').toUpperCase();
  const dateStr = format(new Date(), 'dd-MMM-yyyy HH:mm:ss');

  // Header band
  const headerH = 78;
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, pageWidth, headerH, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(institution, pageWidth / 2, 26, { align: 'center' });
  doc.setFontSize(10);
  doc.text('APPROVED SALARY SLIP (SANCTIONED & DISBURSED)', pageWidth / 2, 42, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`PERIOD: ${options.periodText}  |  STATUS: [APPROVED]  |  DATE: ${dateStr}`, pageWidth / 2, 56, { align: 'center' });
  doc.text(`${r.name}  |  ${r.designation}  |  ${r.period}`, pageWidth / 2, 68, { align: 'center' });

  (doc as any).autoTable({
    startY: headerH + 14,
    margin: { left: 40, right: 40 },
    tableWidth: pageWidth - 80,
    theme: 'grid',
    styles: { fontSize: 9 * densityScale, cellPadding: 5 * densityScale, textColor: SLATE_DARK, lineColor: [180, 210, 210], lineWidth: 0.4 },
    head: [[{ content: 'APPROVED SALARY SLIP', colSpan: 2, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold', fontSize: 10 * densityScale } }]],
    body: [
      ['Employee', `${r.name}  (${r.empSrNo})`],
      ['Designation / Department', `${r.designation} / ${r.department}`],
      ['Contract / Period', `${r.contract} / ${r.period}`],
      ['Payable Days', `${r.payableDays}  (Total ${r.totalDays}, LWP ${r.lwp})`],
      ['Base Amount / Revised', `${r.baseAmount.toLocaleString('en-IN')} / ${r.revisedBase.toLocaleString('en-IN')}`],
      ['Prorated Basic', r.basicSalary.toLocaleString('en-IN')],
      ['HRA / DA / Medical', `${r.hra.toLocaleString('en-IN')} / ${r.da.toLocaleString('en-IN')} / ${r.medical.toLocaleString('en-IN')}`],
      ['Employer EPF', r.employerEpf.toLocaleString('en-IN')],
      ['Employer ESI', r.employerEsi.toLocaleString('en-IN')],
      ['Other Earnings', r.otherEarnings.toLocaleString('en-IN')],
      ['Gross Salary', r.grossSalary.toLocaleString('en-IN')],
      ['EPF Deduction', r.epfDeduction.toLocaleString('en-IN')],
      ['ESI Deduction', r.esiDeduction.toLocaleString('en-IN')],
      ...(r.tdsDeduction > 0 ? [['TDS Deduction', r.tdsDeduction.toLocaleString('en-IN')]] : []),
      ...(r.profTax > 0 ? [['Professional Tax', r.profTax.toLocaleString('en-IN')]] : []),
      ...(r.recovery > 0 ? [['Recovery', r.recovery.toLocaleString('en-IN')]] : []),
      ...(r.advance > 0 ? [['Advance', r.advance.toLocaleString('en-IN')]] : []),
      ['Total Deductions', r.totalDeductions.toLocaleString('en-IN')],
      [{ content: 'Net Payable Salary', styles: { fontStyle: 'bold' } }, { content: r.netSalary.toLocaleString('en-IN'), styles: { fontStyle: 'bold', textColor: GREEN_DARK } }],
      ['Payment Mode / Bank', `${r.paymentMode} / ${r.bankAccount}`],
    ],
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 170 }, 1: { halign: 'right' } },
  });

  // Signature block
  const sigY = doc.internal.pageSize.getHeight() - 60;
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.5);
  const sigPositions = [60, pageWidth / 2, pageWidth - 60];
  const sigLabels = ['Accountant', 'Principal', 'Secretary Education'];
  sigPositions.forEach((x, i) => {
    const align = i === 0 ? 'left' : i === 1 ? 'center' : 'right';
    doc.line(i === 0 ? x : (i === 1 ? x - 75 : x - 130), sigY - 8, i === 0 ? x + 130 : (i === 1 ? x + 75 : x), sigY - 8);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_DARK);
    doc.text(sigLabels[i], x, sigY, { align });
  });

  const safeFilename = options.filename || `Salary_Slip_${String(r.empSrNo).replace(/[^a-zA-Z0-9_-]/g, '_')}_${r.period.replace(/\s+/g, '_')}`;
  doc.save(safeFilename.endsWith('.pdf') ? safeFilename : `${safeFilename}.pdf`);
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
