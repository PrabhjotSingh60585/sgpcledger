'use client';

import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';
import { format, parseISO, isValid, getDaysInMonth } from 'date-fns';
import type { Salary, Employee, EmployeeGroup, SecureDocumentLog, PdfSettings } from '@/lib/types';
import { firestore } from '@/firebase/firebase';
import { doc as firestoreDoc, setDoc } from 'firebase/firestore';
import { generateChecksum } from '@/lib/secure-export';
import { getSalaryPdfDensityScale, getSalaryPdfLayoutSettings } from '@/lib/salary-pdf-settings';
import { ensureGurmukhiPdfFonts, getGurmukhiFontName } from '@/lib/pdf-gurmukhi-fonts';

export interface SalaryExportOptions {
  title: string;
  subtitle?: string;
  filename: string;
  periodText: string;
  branchName?: string;
  groupName?: string;
  branchAddress?: string;
  branchCode?: string;
  branchPhone?: string;
  branchEmail?: string;
  statusType: 'Draft' | 'Submitted' | 'Approved' | 'All';
  showRemarks?: boolean;
  includeQrCode?: boolean;
  userId?: string;
  branchId?: string;
  pdfSettings?: PdfSettings;
  orientation?: 'portrait' | 'landscape';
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
  const rawDate = emp.contractEndDate || emp.endOfContractDate;
  if (!rawDate) return contract.toUpperCase();
  try {
    let parsedDate = parseISO(rawDate);
    if (!isValid(parsedDate)) {
      parsedDate = new Date(rawDate);
    }
    if (isValid(parsedDate)) {
      return `${contract.toUpperCase()} · ENDS ${format(parsedDate, 'dd-MM-yyyy')}`;
    }
  } catch (e) {}
  return contract.toUpperCase();
};

export interface ProcessedSalaryRow {
  srNo: number;
  empSrNo: string | number;
  empCode: string;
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
    const advance = Math.max(Math.round(getActualAmount(s, 'advance', false)), Math.round(Number(s.advanceDeduction) || 0));
    const otherDeductions = Math.round(Number(s.otherDeductions) || 0);

    const totalDeductions = Math.round(
      epfDeduction + esiDeduction + tdsDeduction + profTax + recovery + advance + otherDeductions
    );
    const netSalary = Math.round(grossSalary - totalDeductions);

    return {
      srNo: index + 1,
      empSrNo: emp?.srNo || index + 1,
      empCode: String(emp?.empCode || emp?.employeeId || ''),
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
 * Dynamic Column Visibility Rule:
 * - Show a structure column if at least one employee has that structure applied.
 * - If a structure is applied to only one employee, show the column for all employees, displaying 0 for those without it.
 * - Hide a structure column if no employee in the selected salary sheet has that structure applied.
 * - If all employees share the same structure, show that column normally, without unnecessary zero-value columns for unrelated structures.
 */
export interface DynamicStructureColumn {
  id: string;
  header: string;
  shortHeader: string;
  category: 'allowance' | 'employer' | 'deduction';
  getValue: (salary: Salary, row: ProcessedSalaryRow) => number;
}

export function getDynamicStructureColumns(salaries: Salary[], rows: ProcessedSalaryRow[]): DynamicStructureColumn[] {
  const activeCols: DynamicStructureColumn[] = [];

  // 1. Increment & Revised Base
  const hasIncrement = rows.some(r => r.increment !== 0);
  if (hasIncrement) {
    activeCols.push({
      id: 'increment',
      header: 'Increment (₹)',
      shortHeader: 'INC',
      category: 'allowance',
      getValue: (_, r) => r.increment,
    });
    activeCols.push({
      id: 'revisedBase',
      header: 'Revised Base (₹)',
      shortHeader: 'REV BASE',
      category: 'allowance',
      getValue: (_, r) => r.revisedBase,
    });
  }

  // 2. Allowances: HRA
  if (rows.some(r => r.hra > 0)) {
    activeCols.push({
      id: 'hra',
      header: 'HRA (₹)',
      shortHeader: 'HRA',
      category: 'allowance',
      getValue: (_, r) => r.hra,
    });
  }

  // DA
  if (rows.some(r => r.da > 0)) {
    activeCols.push({
      id: 'da',
      header: 'DA (₹)',
      shortHeader: 'DA',
      category: 'allowance',
      getValue: (_, r) => r.da,
    });
  }

  // Medical Allowance
  if (rows.some(r => r.medical > 0)) {
    activeCols.push({
      id: 'medical',
      header: 'Medical (₹)',
      shortHeader: 'MED',
      category: 'allowance',
      getValue: (_, r) => r.medical,
    });
  }

  // Transport / Conveyance Allowance
  const hasTransport = salaries.some(s => {
    return (s.earnings || []).some(e => {
      const n = (e.name || '').toLowerCase();
      return (n.includes('transport') || n.includes('conveyance')) && (Number(e.value) || 0) > 0;
    });
  });
  if (hasTransport) {
    activeCols.push({
      id: 'transport',
      header: 'Transport Allowance (₹)',
      shortHeader: 'TRANS',
      category: 'allowance',
      getValue: (s) => {
        const item = (s.earnings || []).find(e => {
          const n = (e.name || '').toLowerCase();
          return n.includes('transport') || n.includes('conveyance');
        });
        return Math.round(Number(item?.value) || 0);
      },
    });
  }

  // Other Custom Earnings: include every distinct earning head with a non-zero value
  const exactHandledEarningKeys = new Set([
    'basic salary', 'basic', 'hra', 'da', 'medical allowance', 'medical',
    'transport', 'transport allowance', 'conveyance', 'conveyance allowance',
    'employer epf', 'employer esi',
  ]);
  const customEarningNames = new Set<string>();
  salaries.forEach(s => {
    (s.earnings || []).forEach(e => {
      const n = (e.name || '').trim();
      const nLower = n.toLowerCase();
      const amount = Number(e.value ?? (e as any).amount ?? 0);
      if (n && amount > 0 && !exactHandledEarningKeys.has(nLower)) {
        customEarningNames.add(n);
      }
    });
  });
  customEarningNames.forEach(name => {
    activeCols.push({
      id: `earning_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      header: `${name} (₹)`,
      shortHeader: name.length > 10 ? name.substring(0, 8).toUpperCase() : name.toUpperCase(),
      category: 'allowance',
      getValue: (s) => {
        const item = (s.earnings || []).find(e => (e.name || '').trim().toLowerCase() === name.toLowerCase());
        return Math.round(Number(item?.value ?? (item as any)?.amount ?? 0));
      },
    });
  });
  if (customEarningNames.size === 0 && rows.some(r => r.otherEarnings > 0)) {
    activeCols.push({
      id: 'otherEarnings',
      header: 'Other Allowances (₹)',
      shortHeader: 'OTHER+',
      category: 'allowance',
      getValue: (_, r) => r.otherEarnings,
    });
  }

  // Employer Share: EPF & ESI
  if (rows.some(r => r.employerEpf > 0)) {
    activeCols.push({
      id: 'employerEpf',
      header: 'Employer EPF (₹)',
      shortHeader: 'E-EPF',
      category: 'employer',
      getValue: (_, r) => r.employerEpf,
    });
  }
  if (rows.some(r => r.employerEsi > 0)) {
    activeCols.push({
      id: 'employerEsi',
      header: 'Employer ESI (₹)',
      shortHeader: 'E-ESI',
      category: 'employer',
      getValue: (_, r) => r.employerEsi,
    });
  }

  // 3. Deductions: EPF
  if (rows.some(r => r.epfDeduction > 0)) {
    activeCols.push({
      id: 'epfDeduction',
      header: 'EPF Deduction (₹)',
      shortHeader: 'EPF',
      category: 'deduction',
      getValue: (_, r) => r.epfDeduction,
    });
  }

  // ESI
  if (rows.some(r => r.esiDeduction > 0)) {
    activeCols.push({
      id: 'esiDeduction',
      header: 'ESI Deduction (₹)',
      shortHeader: 'ESI',
      category: 'deduction',
      getValue: (_, r) => r.esiDeduction,
    });
  }

  // TDS
  if (rows.some(r => r.tdsDeduction > 0)) {
    activeCols.push({
      id: 'tdsDeduction',
      header: 'TDS Deduction (₹)',
      shortHeader: 'TDS',
      category: 'deduction',
      getValue: (_, r) => r.tdsDeduction,
    });
  }

  // Professional Tax
  if (rows.some(r => r.profTax > 0)) {
    activeCols.push({
      id: 'profTax',
      header: 'Prof Tax (₹)',
      shortHeader: 'P-TAX',
      category: 'deduction',
      getValue: (_, r) => r.profTax,
    });
  }

  // Recovery
  if (rows.some(r => r.recovery > 0)) {
    activeCols.push({
      id: 'recovery',
      header: 'Recovery (₹)',
      shortHeader: 'REC',
      category: 'deduction',
      getValue: (_, r) => r.recovery,
    });
  }

  // Advance
  if (rows.some(r => r.advance > 0)) {
    activeCols.push({
      id: 'advance',
      header: 'Advance (₹)',
      shortHeader: 'ADV',
      category: 'deduction',
      getValue: (_, r) => r.advance,
    });
  }

  // Other Custom Deductions: include every distinct deduction head with a non-zero value
  const exactHandledDeductionKeys = new Set([
    'epf', 'epf deduction', 'pf', 'esi', 'esi deduction', 'tds',
    'professional tax', 'prof tax', 'p-tax', 'recovery', 'advance', 'advance deduction',
  ]);
  const customDeductionNames = new Set<string>();
  salaries.forEach(s => {
    (s.deductions || []).forEach(d => {
      const n = (d.name || '').trim();
      const nLower = n.toLowerCase();
      const amount = Number(d.value ?? (d as any).amount ?? 0);
      if (n && amount > 0 && !exactHandledDeductionKeys.has(nLower)) {
        customDeductionNames.add(n);
      }
    });
  });
  customDeductionNames.forEach(name => {
    activeCols.push({
      id: `deduction_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      header: `${name} (₹)`,
      shortHeader: name.length > 10 ? name.substring(0, 8).toUpperCase() : name.toUpperCase(),
      category: 'deduction',
      getValue: (s) => {
        const item = (s.deductions || []).find(d => (d.name || '').trim().toLowerCase() === name.toLowerCase());
        return Math.round(Number(item?.value ?? (item as any)?.amount ?? 0));
      },
    });
  });
  if (customDeductionNames.size === 0 && salaries.some(s => Number(s.otherDeductions) > 0)) {
    activeCols.push({
      id: 'otherDeductions',
      header: 'Other Deductions (₹)',
      shortHeader: 'OTHER-',
      category: 'deduction',
      getValue: (s) => Math.round(Number(s.otherDeductions) || 0),
    });
  }

  return activeCols;
}

/**
 * Exports processed salary list to an Excel (.xlsx) file with dynamic structure columns and totals.
 */
export function exportSalariesToExcel(
  salaries: Salary[],
  employees: Employee[],
  employeeGroups: EmployeeGroup[],
  options: SalaryExportOptions
): void {
  const processed = processSalariesForExport(salaries, employees, employeeGroups);
  const dynamicCols = getDynamicStructureColumns(salaries, processed);
  const allowanceCols = dynamicCols.filter(c => c.category === 'allowance');
  const employerCols = dynamicCols.filter(c => c.category === 'employer');
  const deductionCols = dynamicCols.filter(c => c.category === 'deduction');

  const institutionTitle = 'SHIROMANI GURDWARA PARBANDHAK COMMITTEE (S.G.P.C.)';
  const branchDetails = [
    options.branchName ? `School / Branch: ${options.branchName}` : 'Central Payroll Register',
    options.branchCode ? `Code: ${options.branchCode}` : '',
    options.branchAddress ? `Address: ${options.branchAddress}` : '',
  ].filter(Boolean).join('  |  ');
  const branchText = branchDetails;
  const contactText = [options.branchPhone ? `Phone: ${options.branchPhone}` : '', options.branchEmail ? `Email: ${options.branchEmail}` : ''].filter(Boolean).join('  |  ');
  const subtitle = `${options.title.toUpperCase()}  |  PERIOD: ${options.periodText}  |  STATUS: [${options.statusType.toUpperCase()}]`;
  const generatedOn = `Generated On: ${format(new Date(), 'dd-MMM-yyyy HH:mm:ss')}  |  Total Records: ${processed.length}${contactText ? `  |  ${contactText}` : ''}`;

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
    'Prorated Basic (₹)',
    ...allowanceCols.map(c => c.header),
    ...employerCols.map(c => c.header),
    'Gross Salary (₹)',
    ...deductionCols.map(c => c.header),
    'Total Deductions (₹)',
    'Net Payable Salary (₹)',
    'Payment Mode',
    'Bank Account',
    'Status',
    'Remarks'
  ];

  const toColLetter = (colIdx: number): string => {
    let letter = '';
    let temp = colIdx;
    while (temp >= 0) {
      letter = String.fromCharCode((temp % 26) + 65) + letter;
      temp = Math.floor(temp / 26) - 1;
    }
    return letter;
  };

  const dataRows: any[][] = processed.map((r, idx) => {
    const s = salaries[idx];
    const allowanceVals = allowanceCols.map(c => c.getValue(s, r));
    const employerVals = employerCols.map(c => c.getValue(s, r));
    const deductionVals = deductionCols.map(c => c.getValue(s, r));

    const splitText = s?.splitSalary?.enabled && s.splitSalary.splits.length > 0
      ? `[Splits (${s.splitSalary.splits.length}): ${s.splitSalary.splits.map(sp => `${sp.purpose || sp.bankName || 'A/C'}: ₹${sp.amount}`).join('; ')}]`
      : '';
    const combinedRemarks = [r.remarks, splitText].filter(Boolean).join(' ');

    return [
      r.srNo,
      r.empCode,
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
      r.basicSalary,
      ...allowanceVals,
      ...employerVals,
      r.grossSalary,
      ...deductionVals,
      r.totalDeductions,
      r.netSalary,
      r.paymentMode,
      r.bankAccount,
      r.status,
      combinedRemarks
    ];
  });

  // Compute Totals
  const totalBase = processed.reduce((sum, r) => sum + r.baseAmount, 0);
  const totalBasic = processed.reduce((sum, r) => sum + r.basicSalary, 0);
  const totalGross = processed.reduce((sum, r) => sum + r.grossSalary, 0);
  const totalDed = processed.reduce((sum, r) => sum + r.totalDeductions, 0);
  const totalNet = processed.reduce((sum, r) => sum + r.netSalary, 0);

  const totalAllowanceVals = allowanceCols.map(c => processed.reduce((sum, r, idx) => sum + c.getValue(salaries[idx], r), 0));
  const totalEmployerVals = employerCols.map(c => processed.reduce((sum, r, idx) => sum + c.getValue(salaries[idx], r), 0));
  const totalDeductionVals = deductionCols.map(c => processed.reduce((sum, r, idx) => sum + c.getValue(salaries[idx], r), 0));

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
    totalBasic,
    ...totalAllowanceVals,
    ...totalEmployerVals,
    totalGross,
    ...totalDeductionVals,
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
    [],
    headers,
    ...dataRows,
    totalRow
  ];

  const ws = XLSX.utils.aoa_to_sheet(fullSheetData);

  // Apply functional Excel formulas to main salary worksheet
  if (dataRows.length > 0) {
    const wsFirstDataRow = 7;
    const wsLastDataRow = wsFirstDataRow + dataRows.length - 1;
    const wsTotalRow = wsFirstDataRow + dataRows.length;
    const grossColIdx = 13 + allowanceCols.length + employerCols.length;
    const grossLetter = toColLetter(grossColIdx);
    const lastEarningLetter = toColLetter(grossColIdx - 1);
    const firstDedColIdx = grossColIdx + 1;
    const lastDedColIdx = firstDedColIdx + deductionCols.length - 1;
    const totDedColIdx = lastDedColIdx + 1;
    const totDedLetter = toColLetter(totDedColIdx);
    const netColIdx = totDedColIdx + 1;
    const netLetter = toColLetter(netColIdx);

    processed.forEach((r, idx) => {
      const rowNum = wsFirstDataRow + idx;
      ws[`${grossLetter}${rowNum}`] = {
        t: 'n',
        f: `SUM(M${rowNum}:${lastEarningLetter}${rowNum})`,
        v: r.grossSalary,
      };
      if (deductionCols.length > 0) {
        ws[`${totDedLetter}${rowNum}`] = {
          t: 'n',
          f: `SUM(${toColLetter(firstDedColIdx)}${rowNum}:${toColLetter(lastDedColIdx)}${rowNum})`,
          v: r.totalDeductions,
        };
      }
      ws[`${netLetter}${rowNum}`] = {
        t: 'n',
        f: `${grossLetter}${rowNum}-${totDedLetter}${rowNum}`,
        v: r.netSalary,
      };
    });

    // Totals row formulas
    for (let c = 11; c <= netColIdx; c++) {
      const cLetter = toColLetter(c);
      const cellVal = totalRow[c];
      if (typeof cellVal === 'number') {
        ws[`${cLetter}${wsTotalRow}`] = {
          t: 'n',
          f: `SUM(${cLetter}${wsFirstDataRow}:${cLetter}${wsLastDataRow})`,
          v: cellVal,
        };
      }
    }
  }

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
    { wch: 15 }, // Basic
    ...allowanceCols.map(() => ({ wch: 14 })),
    ...employerCols.map(() => ({ wch: 14 })),
    { wch: 16 }, // Gross
    ...deductionCols.map(() => ({ wch: 14 })),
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

  // Compact payroll bill matching the submitted reference layout. Earnings and
  // deductions come from the saved payroll records; formulas only total them.
  const billHeaders = ['SR.', 'STAFF NAME', 'DESIGNATION', 'CONTRACT TYPE', 'BASIC SALARY', 'INCREMENT', 'REVISED BASIC', 'PAYABLE DAYS', 'PRORATED SALARY', 'EMPLOYER EPF', 'EMPLOYER ESI', 'GROSS SALARY', 'EMPLOYEE EPF', 'EMPLOYEE ESI / TDS / OTHER DEDUCTIONS', 'TOTAL DEDUCTIONS', 'NET PAY'];
  const billRows = processed.map((row, index) => {
    return [row.srNo, row.name, row.designation, row.contract, row.baseAmount, row.increment,
      null, row.payableDays, row.grossSalary - row.employerEpf - row.employerEsi,
      row.employerEpf, row.employerEsi, null, row.epfDeduction,
      Math.max(0, row.totalDeductions - row.epfDeduction), null, null];
  });
  const billTotalRow: any[] = ['TOTAL', `COUNT: ${processed.length}`, '', '', 0, 0, null, '', '', 0, 0, null, 0, 0, null, null];
  const billData: any[][] = [
    [institutionTitle],
    [branchText],
    [`SALARY BILL | PERIOD: ${options.periodText} | STATUS: ${options.statusType.toUpperCase()}`],
    [generatedOn],
    [],
    billHeaders,
    ...billRows,
    billTotalRow,
  ];
  const billWs = XLSX.utils.aoa_to_sheet(billData);
  const firstDataRow = 7;
  const lastDataRow = firstDataRow + billRows.length - 1;
  const totalRowNumber = firstDataRow + billRows.length;
  processed.forEach((row, index) => {
    const rowNumber = firstDataRow + index;
    billWs[`G${rowNumber}`] = { t: 'n', f: `E${rowNumber}+F${rowNumber}`, v: row.revisedBase };
    billWs[`L${rowNumber}`] = { t: 'n', f: `SUM(I${rowNumber}:K${rowNumber})`, v: row.grossSalary };
    billWs[`O${rowNumber}`] = { t: 'n', f: `SUM(M${rowNumber}:N${rowNumber})`, v: row.totalDeductions };
    billWs[`P${rowNumber}`] = { t: 'n', f: `L${rowNumber}-O${rowNumber}`, v: row.netSalary };
  });
  if (billRows.length) {
    for (const col of ['E', 'F', 'I', 'J', 'K', 'M', 'N']) {
      const values = processed.map(row => col === 'E' ? row.baseAmount : col === 'F' ? row.increment : col === 'I' ? row.grossSalary - row.employerEpf - row.employerEsi : col === 'J' ? row.employerEpf : col === 'K' ? row.employerEsi : col === 'M' ? row.epfDeduction : row.totalDeductions - row.epfDeduction);
      const total = values.reduce((sum, value) => sum + value, 0);
      billWs[`${col}${totalRowNumber}`] = { t: 'n', f: `SUM(${col}${firstDataRow}:${col}${lastDataRow})`, v: total };
    }
    billWs[`G${totalRowNumber}`] = { t: 'n', f: `SUM(G${firstDataRow}:G${lastDataRow})`, v: processed.reduce((sum, row) => sum + row.revisedBase, 0) };
    billWs[`L${totalRowNumber}`] = { t: 'n', f: `SUM(L${firstDataRow}:L${lastDataRow})`, v: totalGross };
    billWs[`O${totalRowNumber}`] = { t: 'n', f: `SUM(O${firstDataRow}:O${lastDataRow})`, v: totalDed };
    billWs[`P${totalRowNumber}`] = { t: 'n', f: `SUM(P${firstDataRow}:P${lastDataRow})`, v: totalNet };
  }
  const summaryStart = totalRowNumber + 2;
  billWs[`A${summaryStart}`] = { v: 'Aggregate Gross Salary' };
  billWs[`B${summaryStart}`] = { t: 'n', f: `L${totalRowNumber}`, v: totalGross };
  billWs[`A${summaryStart + 1}`] = { v: 'EPF Admin Charges (EPF / 24)' };
  const totalEmployeeEpf = processed.reduce((sum, row) => sum + row.epfDeduction, 0);
  billWs[`B${summaryStart + 1}`] = { t: 'n', f: `ROUND(M${totalRowNumber}/24,0)`, v: Math.round(totalEmployeeEpf / 24) };
  billWs[`A${summaryStart + 2}`] = { v: 'Grand Institutional Cost' };
  billWs[`B${summaryStart + 2}`] = { t: 'n', f: `ROUND(B${summaryStart}+B${summaryStart + 1},0)`, v: totalGross + Math.round(totalEmployeeEpf / 24) };
  billWs['!cols'] = [6, 25, 22, 22, 15, 12, 15, 12, 16, 15, 15, 16, 15, 27, 17, 16].map(wch => ({ wch }));
  billWs['!autofilter'] = { ref: `A6:P${totalRowNumber}` };
  billWs['!merges'] = [0, 1, 2, 3].map(row => ({ s: { r: row, c: 0 }, e: { r: row, c: 15 } }));
  billWs['!freeze'] = { xSplit: 4, ySplit: 6, topLeftCell: 'E7', activePane: 'bottomRight', state: 'frozen' };
  billWs['!pageSetup'] = { orientation: 'landscape', fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  billWs['!margins'] = { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };
  for (let row = 7; row <= totalRowNumber; row += 1) {
    for (const col of ['E', 'F', 'G', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P']) {
      const cell = billWs[`${col}${row}`];
      if (cell) cell.z = '#,##0;[Red](#,##0);-';
    }
  }
  XLSX.utils.book_append_sheet(wb, billWs, 'Consolidated Salary Bill');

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
  const userPdfSettings = options.pdfSettings;
  const effectiveFontSize = userPdfSettings?.fontSize || 7 * densityScale;
  const effectiveCellPadding = userPdfSettings?.cellPadding !== undefined 
    ? { top: userPdfSettings.cellPadding, bottom: userPdfSettings.cellPadding, left: Math.max(1.5, userPdfSettings.cellPadding * 0.8), right: Math.max(1.5, userPdfSettings.cellPadding * 0.8) }
    : { top: 3 * densityScale, bottom: 3 * densityScale, left: 2.5 * densityScale, right: 2.5 * densityScale };
  const effectiveLineWidth = userPdfSettings?.lineWidth !== undefined ? userPdfSettings.lineWidth : 0.3;
  const isHeaderBold = userPdfSettings?.isHeaderBold !== false;
  const isAllTextBold = !!userPdfSettings?.isAllTextBold;

  const doc = new jsPDF({ orientation: options.orientation || 'landscape', unit: 'pt', format: layoutSettings.pageSize });
  const hasGurmukhi = await ensureGurmukhiPdfFonts(doc);
  const fontMain = hasGurmukhi ? getGurmukhiFontName(doc) : 'helvetica';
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
  const docId = uuidv4();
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
  const dateStr = format(new Date(), 'dd/MM/yyyy, h:mm:ss a');
  const institution = (options.branchName || 'S.G.P.C. INSTITUTIONAL PAYROLL').toUpperCase();
  const institutionFont = /[\u0A00-\u0A7F]/.test(institution) ? fontMain : 'helvetica';
  const groupLabel = `GROUP: ${options.groupName || 'All Groups'}`;
  const groupFont = /[\u0A00-\u0A7F]/.test(groupLabel) ? fontMain : 'helvetica';
  const schoolMetaLine = [
    options.branchAddress,
    options.branchCode ? `Code: ${options.branchCode}` : '',
    options.branchPhone ? `Ph: ${options.branchPhone}` : '',
    options.branchEmail,
  ].filter(Boolean).join(' · ');

  // â”€â”€â”€ Header Band â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const headerH = schoolMetaLine ? 78 : 74;
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, pageWidth, headerH, 'F');

  // Left: SGPC doc info
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...WHITE);
  const qrLeft = 12;
  const textLeft = qrLeft + (qrDataUrl ? 58 : 0);
  doc.text(`SGPC SECURE DOC ID: ${docId.substring(0,8).toUpperCase()}-${docId.substring(9,13).toUpperCase()}-...`, qrLeft, 13);
  doc.setFont(institutionFont, 'normal');
  doc.text(`BRANCH: ${institution}`, qrLeft, 22);
  doc.setFont('helvetica', 'normal');
  doc.text(`STATUS: [${options.statusType.toUpperCase()}]   |   DATE: ${dateStr}`, qrLeft, 31);

  // Center: Institution Name + Bill Type
  const centerX = pageWidth / 2;
  doc.setFontSize(14);
  doc.setFont(institutionFont, 'bold');
  doc.setTextColor(...WHITE);
  doc.text(institution, centerX, 22, { align: 'center' });
  if (schoolMetaLine) {
    doc.setFontSize(7.5);
    doc.setFont(/[\u0A00-\u0A7F]/.test(schoolMetaLine) ? fontMain : 'helvetica', 'normal');
    doc.text(schoolMetaLine.slice(0, 110), centerX, 31, { align: 'center' });
  }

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
  doc.setFont(groupFont, 'normal');
  doc.text(groupLabel, centerX, 61, { align: 'center', maxWidth: pageWidth - 140 });

  // Right: QR Code
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', pageWidth - 65, 6, 56, 56);
  }

  // â”€â”€â”€ Table Setup â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // ─── Dynamic Structure Columns for PDF (Rules identical to Excel) ───
  const dynamicCols = getDynamicStructureColumns(salaries, processed);
  const allowanceCols = dynamicCols.filter(c => c.category === 'allowance');
  const employerCols = dynamicCols.filter(c => c.category === 'employer');
  const deductionCols = dynamicCols.filter(c => c.category === 'deduction');

  const headCol1: any[] = [
    { content: 'EMPLOYEE DETAILS', colSpan: 5, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } },
    { content: 'SALARY MATRIX', colSpan: 3 + allowanceCols.length, styles: { halign: 'center', fillColor: TEAL_LIGHT, textColor: SLATE_DARK, fontStyle: 'bold' } },
    ...(employerCols.length > 0 ? [{ content: 'EMPLOYER SHARE', colSpan: employerCols.length, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } }] : []),
    { content: 'GROSS', colSpan: 1, styles: { halign: 'center', fillColor: TEAL_LIGHT, textColor: SLATE_DARK, fontStyle: 'bold' } },
    ...(deductionCols.length > 0 ? [{ content: 'DEDUCTIONS', colSpan: deductionCols.length, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } }] : []),
    { content: 'TOTAL DED', colSpan: 1, styles: { halign: 'center', fillColor: TEAL_LIGHT, textColor: SLATE_DARK, fontStyle: 'bold' } },
    { content: 'NET PAY', colSpan: 1, styles: { halign: 'center', fillColor: TEAL, textColor: WHITE, fontStyle: 'bold' } },
  ];

  const headCol2: string[] = [
    'SR.', 'EMP. CODE', 'NAME', 'DESIG', 'CONTRACT',
    'BASIC', 'PAYABLE DAYS', 'PRORATED',
    ...allowanceCols.map(c => c.shortHeader),
    ...employerCols.map(c => c.shortHeader),
    'GROSS',
    ...deductionCols.map(c => c.shortHeader),
    'TOTAL DED',
    'NET PAY',
  ];

  const head = [headCol1, headCol2];

  const body: any[] = processed.map((r, idx) => {
    const s = salaries[idx];
    const allowanceVals = allowanceCols.map(c => c.getValue(s, r));
    const employerVals = employerCols.map(c => c.getValue(s, r));
    const deductionVals = deductionCols.map(c => c.getValue(s, r));

    const totalDays = Number(r.totalDays) || 30;
    const lwp = Number(r.lwp) || 0;
    const breakDays = Number((s as any)?.breakDays) || 0;
    const payableDays = (r.payableDays !== undefined && r.payableDays !== null && Number(r.payableDays) > 0)
      ? Number(r.payableDays)
      : Math.max(0, totalDays - lwp - breakDays);

    return [
      r.empSrNo,
      r.empCode,
      r.name,
      r.designation,
      r.contract,
      r.baseAmount || 0,
      payableDays,
      r.basicSalary || 0,
      ...allowanceVals,
      ...employerVals,
      r.grossSalary,
      ...deductionVals,
      r.totalDeductions,
      r.netSalary,
    ];
  });

  // Totals
  const totalBase  = processed.reduce((s, r) => s + r.baseAmount, 0);
  const totalBasic = processed.reduce((s, r) => s + r.basicSalary, 0);
  const totalGross = processed.reduce((s, r) => s + r.grossSalary, 0);
  const totalDed   = processed.reduce((s, r) => s + r.totalDeductions, 0);
  const totalNet   = processed.reduce((s, r) => s + r.netSalary, 0);
  const totalEEpf  = processed.reduce((s, r) => s + r.employerEpf, 0);
  const totalEEsi  = processed.reduce((s, r) => s + r.employerEsi, 0);
  const totalEpf   = processed.reduce((s, r) => s + r.epfDeduction, 0);
  const totalEsiOnly = processed.reduce((s, r) => s + r.esiDeduction, 0);
  const totalTds   = processed.reduce((s, r) => s + r.tdsDeduction, 0);
  const hasTds     = totalTds > 0;

  const totalAllowanceVals = allowanceCols.map(c => processed.reduce((sum, r, idx) => sum + c.getValue(salaries[idx], r), 0));
  const totalEmployerVals = employerCols.map(c => processed.reduce((sum, r, idx) => sum + c.getValue(salaries[idx], r), 0));
  const totalDeductionVals = deductionCols.map(c => processed.reduce((sum, r, idx) => sum + c.getValue(salaries[idx], r), 0));

  const totalRow: any[] = [
    { content: `TOTAL`, colSpan: 1, styles: { fontStyle: 'bold', halign: 'center', fillColor: SLATE_LIGHT } },
    { content: '', colSpan: 4, styles: { fontStyle: 'bold', halign: 'left', fillColor: SLATE_LIGHT } },
    { content: totalBase, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: '-', styles: { fontStyle: 'bold', halign: 'center', fillColor: SLATE_LIGHT } },
    { content: totalBasic, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    ...totalAllowanceVals.map(val => ({ content: val, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } })),
    ...totalEmployerVals.map(val => ({ content: val, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } })),
    { content: totalGross, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    ...totalDeductionVals.map(val => ({ content: val, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } })),
    { content: totalDed, styles: { fontStyle: 'bold', halign: 'right', fillColor: SLATE_LIGHT } },
    { content: totalNet, styles: { fontStyle: 'bold', halign: 'right', fillColor: [209, 250, 229] } },
  ];
  body.push(totalRow);

  const columnStyles: Record<number, any> = {
    0: { halign: 'center' },
    1: { halign: 'left' },
    2: { halign: 'left' },
    3: { halign: 'left' },
  };
  for (let c = 4; c < headCol2.length; c++) {
    columnStyles[c] = { halign: 'right' };
  }
  // Payable days column centered
  columnStyles[5] = { halign: 'center', fontStyle: 'bold' };

  (doc as any).autoTable({
    head,
    body,
    startY: headerH + 4,
    theme: 'grid',
    styles: {
      fontSize: effectiveFontSize,
      cellPadding: effectiveCellPadding,
      lineWidth: effectiveLineWidth,
      lineColor: [180, 210, 210],
      textColor: SLATE_DARK,
      font: fontMain,
      fontStyle: isAllTextBold ? 'bold' : 'normal',
      minCellHeight: userPdfSettings?.minCellHeight || 0,
    },
    headStyles: {
      font: fontMain,
      fontStyle: isHeaderBold ? 'bold' : 'normal',
      halign: 'center',
      textColor: SLATE_DARK,
      fontSize: effectiveFontSize,
    },
    columnStyles,
    didParseCell: (data: any) => {
      // Keep the Punjabi typeface for Gurmukhi names, but render English labels,
      // names and numeric cells with Helvetica. Raavi fallback builds can lack
      // Latin glyphs, which otherwise leaves the most important PDF columns
      // (including employee names and headers) visually blank.
      const rawCell = data.cell.raw;
      const cellText = String(
        rawCell && typeof rawCell === 'object' && 'content' in rawCell
          ? rawCell.content
          : rawCell ?? (Array.isArray(data.cell.text) ? data.cell.text.join(' ') : data.cell.text ?? '')
      );
      data.cell.styles.font = /[\u0A00-\u0A7F]/.test(cellText) ? fontMain : 'helvetica';

      // Alternate row tinting
      if (data.section === 'body' && data.row.index < processed.length) {
        if (data.row.index % 2 === 0) {
          data.cell.styles.fillColor = WHITE;
        } else {
          data.cell.styles.fillColor = [240, 253, 250]; // very light teal
        }
      }
    },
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
    groupName?: string;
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
    groupName: options.groupName || 'All Groups',
    statusType: 'Approved',
    includeQrCode: true,
    userId: options.userId,
    branchId: options.branchId,
  });
}
