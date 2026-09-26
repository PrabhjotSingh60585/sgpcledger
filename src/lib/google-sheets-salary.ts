'use client';

import { Employee, Salary, EarningComponent, DeductionComponent } from '@/lib/types';
import * as XLSX from 'xlsx';

export interface GoogleSheetConfig {
  sheetUrl: string;
  sheetId?: string;
  gid?: string;
  sheetName?: string;
  lastSyncedAt?: string;
  lastSyncCount?: number;
}

export interface ValidatedSalaryRecord {
  rowIndex: number;
  srNo?: number;
  employeeId?: string;
  name: string;
  designation?: string;
  contractType?: string;
  groupName?: string;
  
  // Attendance & Days
  totalDays: number;
  payableDays: number;
  cl: number;
  ml: number;
  lwp: number;
  breakDays: number;

  // Earnings
  baseAmount: number; // Basic Salary
  increment: number;
  proratedBasic: number;
  hra: number;
  da: number;
  medicalAllowance: number;
  otherAllowances: number;
  earnings: EarningComponent[];
  grossSalary: number;

  // Deductions
  epfDeduction: number;
  esiDeduction: number;
  tdsDeduction: number;
  professionalTax: number;
  recovery: number;
  advance: number; // Salary advance deduction
  otherDeductions: number;
  deductions: DeductionComponent[];
  totalDeductions: number;

  // Employer Welfare
  employerEpf: number;
  employerEsi: number;

  // Net Pay
  netSalary: number;

  // Matching & Validation
  matchedEmployee?: Employee;
  isMatched: boolean;
  isValid: boolean;
  errors: string[];
  warnings: string[];
  rawRow: Record<string, any>;
}

export interface SheetValidationReport {
  isValid: boolean;
  hasErrors: boolean;
  totalRows: number;
  validRowsCount: number;
  errorRowsCount: number;
  warningRowsCount: number;
  errors: string[];
  warnings: string[];
  records: ValidatedSalaryRecord[];
  missingEmployeesInApp: string[];
  duplicateEmployeesInSheet: string[];
}

const STORAGE_KEY_GOOGLE_SHEET = 'sgpc_salary_google_sheet_config';

/**
 * Get saved Google Sheet configuration from localStorage
 */
export function getSavedGoogleSheetConfig(): GoogleSheetConfig {
  if (typeof window === 'undefined') {
    return { sheetUrl: '' };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GOOGLE_SHEET);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { sheetUrl: '' };
}

/**
 * Save Google Sheet configuration
 */
export function saveGoogleSheetConfig(config: GoogleSheetConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_GOOGLE_SHEET, JSON.stringify(config));
  } catch {}
}

/**
 * Extracts Google Spreadsheet ID and GID from any valid Google Sheets URL
 */
export function parseGoogleSheetUrl(url: string): { sheetId: string | null; gid: string | null } {
  if (!url || typeof url !== 'string') return { sheetId: null, gid: null };
  const trimmed = url.trim();

  // Pattern 1: https://docs.google.com/spreadsheets/d/{SHEET_ID}/...
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const sheetId = idMatch ? idMatch[1] : null;

  // Pattern 2: gid={GID}
  const gidMatch = trimmed.match(/[#&?]gid=([0-9]+)/);
  const gid = gidMatch ? gidMatch[1] : '0';

  return { sheetId, gid };
}

/**
 * Build CSV export URL for Google Sheet
 */
export function buildGoogleSheetCsvUrl(sheetId: string, gid: string = '0'): string {
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

/**
 * Helper to normalize string for comparison
 */
export function normalizeText(text: any): string {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(/^(mr\.|mrs\.|ms\.|dr\.|sardar|s\.|bhai|bibi|master|prof\.)\s+/i, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Match a sheet row against branch employees
 */
export function matchSheetRowToEmployee(
  rowEmpId: string | undefined,
  rowSr: number | undefined,
  rowName: string | undefined,
  rowAccount: string | undefined,
  employees: Employee[]
): Employee | undefined {
  if (!employees || employees.length === 0) return undefined;

  // 1. Match by Employee ID / Biometric ID
  if (rowEmpId) {
    const cleanId = String(rowEmpId).trim();
    const match = employees.find(
      e => e.id === cleanId || (e.biometricId && String(e.biometricId).trim() === cleanId)
    );
    if (match) return match;
  }

  // 2. Match by Serial Number
  if (rowSr && !isNaN(rowSr)) {
    const match = employees.find(e => Number(e.srNo) === rowSr);
    if (match) return match;
  }

  // 3. Match by Normalized Name
  if (rowName) {
    const normInput = normalizeText(rowName);
    if (normInput) {
      const match = employees.find(e => normalizeText(e.name) === normInput);
      if (match) return match;

      // Substring fuzzy matching
      const partialMatch = employees.find(e => {
        const normEmp = normalizeText(e.name);
        return normEmp && (normEmp.includes(normInput) || normInput.includes(normEmp));
      });
      if (partialMatch) return partialMatch;
    }
  }

  // 4. Match by Account Number
  if (rowAccount) {
    const cleanAcc = rowAccount.replace(/\s+/g, '');
    const match = employees.find(e => e.accountNumber && e.accountNumber.replace(/\s+/g, '') === cleanAcc);
    if (match) return match;
  }

  return undefined;
}

/**
 * Safe numeric parser
 */
function parseNum(val: any, fallback: number = 0): number {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  const cleaned = String(val).replace(/,/g, '').replace(/[₹$]/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? fallback : num;
}

/**
 * Validates and parses raw Google Sheet JSON rows against the branch employee roster.
 * Implements strict controls against missing employees, duplicate employees, invalid values, and changed columns.
 */
export function validateAndParseGoogleSheetRows(
  rawRows: any[],
  employees: Employee[],
  month: number,
  year: number
): SheetValidationReport {
  const records: ValidatedSalaryRecord[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingEmployeesInApp: string[] = [];
  const duplicateEmployeesInSheet: string[] = [];

  const daysInMonth = new Date(year, month, 0).getDate();
  const seenEmpIdentifiers = new Map<string, number>(); // identifier -> rowIndex

  if (!rawRows || rawRows.length === 0) {
    return {
      isValid: false,
      hasErrors: true,
      totalRows: 0,
      validRowsCount: 0,
      errorRowsCount: 0,
      warningRowsCount: 0,
      errors: ['The Google Sheet contains no data rows.'],
      warnings: [],
      records: [],
      missingEmployeesInApp: [],
      duplicateEmployeesInSheet: [],
    };
  }

  // Check required column existence by inspecting first row
  const firstRow = rawRows[0] || {};
  const cleanedKeys = Object.keys(firstRow).map(k =>
    k.toLowerCase().replace(/[*#]/g, '').replace(/[\/\-_]/g, '').replace(/\s+/g, '')
  );

  const hasNameColumn = cleanedKeys.some(k =>
    k.includes('name') || k.includes('staff') || k.includes('employee')
  );
  const hasSalaryColumn = cleanedKeys.some(k =>
    k.includes('basic') || k.includes('salary') || k.includes('gross') || k.includes('net')
  );

  if (!hasNameColumn && !hasSalaryColumn) {
    errors.push('Required salary columns missing. Ensure sheet has Employee/Name and Salary columns.');
  }

  rawRows.forEach((row, idx) => {
    const rowNum = idx + 2; // Row number in spreadsheet (accounting for 1-indexed and header)

    // Skip summary or total rows
    const firstVal = String(Object.values(row)[0] || '').trim().toUpperCase();
    if (firstVal === 'TOTAL' || firstVal === 'GRAND TOTAL' || firstVal === 'SUMMARY' || firstVal.startsWith('TOTAL')) {
      return;
    }

    // Clean keys for robust field lookup
    const cleanRow: Record<string, any> = {};
    Object.keys(row).forEach(k => {
      const cleanKey = k
        .trim()
        .toLowerCase()
        .replace(/[*#]/g, '')
        .replace(/[\/\-_]/g, '')
        .replace(/\s+/g, '');
      cleanRow[cleanKey] = row[k];
    });

    // Extract basic fields
    const srNo = cleanRow.sr || cleanRow['sr.'] || cleanRow.srno || cleanRow.serialno;
    const name =
      cleanRow.name ||
      cleanRow.staffname ||
      cleanRow.employeename ||
      cleanRow.employee ||
      cleanRow.identityname;
    const empId =
      cleanRow.empid ||
      cleanRow.employeeid ||
      cleanRow.biometricid ||
      cleanRow.code ||
      cleanRow.id;
    const designation = cleanRow.designation || cleanRow.desig || cleanRow.post || cleanRow.role;
    const contractType = cleanRow.contracttype || cleanRow.contract || cleanRow.type;
    const groupName = cleanRow.department || cleanRow.group || cleanRow.departmentgroup;
    const accountNo = cleanRow.accountnumber || cleanRow.accountno || cleanRow.acno;

    if (!name && !srNo && !empId) {
      return; // Skip empty row
    }

    const rowErrors: string[] = [];
    const rowWarnings: string[] = [];

    // Match employee
    const matchedEmployee = matchSheetRowToEmployee(
      empId,
      srNo ? Number(srNo) : undefined,
      name,
      accountNo,
      employees
    );

    const isMatched = Boolean(matchedEmployee);
    if (!isMatched) {
      const identifier = name || empId || `Row ${rowNum}`;
      missingEmployeesInApp.push(identifier);
      rowErrors.push(`Staff member "${identifier}" not found in branch employee records.`);
    }

    // Duplicate detection
    const uniqueKey = matchedEmployee ? matchedEmployee.id : normalizeText(name);
    if (uniqueKey) {
      if (seenEmpIdentifiers.has(uniqueKey)) {
        const prevRow = seenEmpIdentifiers.get(uniqueKey);
        const dupName = name || matchedEmployee?.name || uniqueKey;
        duplicateEmployeesInSheet.push(dupName);
        rowErrors.push(`Duplicate employee entry: "${dupName}" already appears in row ${prevRow}.`);
      } else {
        seenEmpIdentifiers.set(uniqueKey, rowNum);
      }
    }

    // Days & Attendance
    const totalDays = parseNum(cleanRow.totaldays || cleanRow.monthdays || cleanRow.days, daysInMonth);
    const payableDays = parseNum(cleanRow.payabledays || cleanRow.paiddays || cleanRow.presentdays, totalDays);
    const cl = parseNum(cleanRow.cl, 0);
    const ml = parseNum(cleanRow.ml, 0);
    const lwp = parseNum(cleanRow.lwp, 0);
    const breakDays = parseNum(cleanRow.breakdays, 0);

    if (payableDays > totalDays) {
      rowWarnings.push(`Payable days (${payableDays}) exceed total days in month (${totalDays}).`);
    }
    if (payableDays < 0) {
      rowErrors.push(`Invalid payable days (${payableDays}). Cannot be negative.`);
    }

    // Earnings Components (Preserve exact sheet formulas)
    const baseAmount = parseNum(
      cleanRow.basic || cleanRow.basicsalary || cleanRow.baseamount || cleanRow.basicpay,
      matchedEmployee?.amount || 0
    );
    const increment = parseNum(cleanRow.increment || cleanRow.annualincrement, 0);
    const proratedBasic = parseNum(
      cleanRow.proratedbasic || cleanRow.calculatedbasic,
      totalDays > 0 ? Math.round((baseAmount * payableDays) / totalDays) : baseAmount
    );
    const hra = parseNum(cleanRow.hra || cleanRow.houserentallowance, 0);
    const da = parseNum(cleanRow.da || cleanRow.dearnessallowance, 0);
    const medicalAllowance = parseNum(cleanRow.medical || cleanRow.medicalallowance, 0);
    const otherAllowances = parseNum(cleanRow.otherallowances || cleanRow.allowances || cleanRow.specialallowance, 0);

    const grossSalary = parseNum(
      cleanRow.gross || cleanRow.grosssalary || cleanRow.grosspay || cleanRow.totalearnings,
      proratedBasic + hra + da + medicalAllowance + otherAllowances
    );

    // Deductions Components
    const epfDeduction = parseNum(cleanRow.epf || cleanRow.epfdeduction || cleanRow.pf, 0);
    const esiDeduction = parseNum(cleanRow.esi || cleanRow.esideduction, 0);
    const tdsDeduction = parseNum(cleanRow.tds || cleanRow.tdsdeduction || cleanRow.incometax, 0);
    const professionalTax = parseNum(cleanRow.pt || cleanRow.professionaltax, 0);
    const recovery = parseNum(cleanRow.recovery, 0);
    const advance = parseNum(cleanRow.advance || cleanRow.salaryadvance || cleanRow.advancededuction, 0);
    const otherDeductions = parseNum(cleanRow.otherdeductions || cleanRow.deductions, 0);

    const totalDeductions = parseNum(
      cleanRow.totaldeductions || cleanRow.totdeductions,
      epfDeduction + esiDeduction + tdsDeduction + professionalTax + recovery + advance + otherDeductions
    );

    // Employer Welfare
    const employerEpf = parseNum(cleanRow.employerepf || cleanRow.epfemployer, 0);
    const employerEsi = parseNum(cleanRow.employeresi || cleanRow.esiemployer, 0);

    // Net Salary
    const netSalary = parseNum(
      cleanRow.net || cleanRow.netsalary || cleanRow.netpay || cleanRow.takehome,
      Math.max(0, grossSalary - totalDeductions)
    );

    if (baseAmount < 0 || grossSalary < 0 || netSalary < 0) {
      rowErrors.push('Negative salary figures detected. Values must be non-negative.');
    }

    // Formula Consistency Check (Auditing Google Sheet computed values)
    const expectedGross = proratedBasic + hra + da + medicalAllowance + otherAllowances;
    if (Math.abs(grossSalary - expectedGross) > 5 && expectedGross > 0) {
      rowWarnings.push(
        `Gross Salary in sheet (₹${grossSalary}) differs from sum of basic + allowances (₹${expectedGross}). Preserving sheet formula value.`
      );
    }

    const expectedNet = Math.max(0, grossSalary - totalDeductions);
    if (Math.abs(netSalary - expectedNet) > 5 && expectedNet > 0) {
      rowWarnings.push(
        `Net Salary in sheet (₹${netSalary}) differs from Gross - Deductions (₹${expectedNet}). Preserving sheet formula value.`
      );
    }

    const earningsList: EarningComponent[] = [
      { id: 'basic', name: 'Basic Salary', isCustom: false, calculationType: 'Fixed', value: baseAmount, isAttendanceBased: true },
      ...(hra > 0 ? [{ id: 'hra', name: 'HRA', isCustom: false, calculationType: 'Fixed' as const, value: hra, isAttendanceBased: false }] : []),
      ...(da > 0 ? [{ id: 'da', name: 'DA', isCustom: false, calculationType: 'Fixed' as const, value: da, isAttendanceBased: false }] : []),
      ...(medicalAllowance > 0 ? [{ id: 'medical', name: 'Medical Allowance', isCustom: false, calculationType: 'Fixed' as const, value: medicalAllowance, isAttendanceBased: false }] : []),
      ...(otherAllowances > 0 ? [{ id: 'other', name: 'Other Allowances', isCustom: true, calculationType: 'Fixed' as const, value: otherAllowances, isAttendanceBased: false }] : []),
    ];

    const deductionsList: DeductionComponent[] = [
      ...(epfDeduction > 0 ? [{ id: 'epf', name: 'EPF', isCustom: false, calculationType: 'Fixed' as const, value: epfDeduction, isAttendanceBased: false }] : []),
      ...(esiDeduction > 0 ? [{ id: 'esi', name: 'ESI', isCustom: false, calculationType: 'Fixed' as const, value: esiDeduction, isAttendanceBased: false }] : []),
      ...(tdsDeduction > 0 ? [{ id: 'tds', name: 'TDS (Income Tax)', isCustom: false, calculationType: 'Fixed' as const, value: tdsDeduction, isAttendanceBased: false }] : []),
      ...(professionalTax > 0 ? [{ id: 'pt', name: 'Professional Tax', isCustom: false, calculationType: 'Fixed' as const, value: professionalTax, isAttendanceBased: false }] : []),
      ...(advance > 0 ? [{ id: 'advance', name: 'Salary Advance Recovery', isCustom: false, calculationType: 'Fixed' as const, value: advance, isAttendanceBased: false }] : []),
      ...(recovery > 0 ? [{ id: 'recovery', name: 'Recovery', isCustom: true, calculationType: 'Fixed' as const, value: recovery, isAttendanceBased: false }] : []),
      ...(otherDeductions > 0 ? [{ id: 'other_ded', name: 'Other Deductions', isCustom: true, calculationType: 'Fixed' as const, value: otherDeductions, isAttendanceBased: false }] : []),
    ];

    const isRowValid = rowErrors.length === 0;

    records.push({
      rowIndex: rowNum,
      srNo: srNo ? Number(srNo) : matchedEmployee?.srNo,
      employeeId: matchedEmployee?.id || empId,
      name: matchedEmployee?.name || name || 'Unknown',
      designation: designation || matchedEmployee?.designation,
      contractType: contractType || matchedEmployee?.contractType,
      groupName: groupName || (matchedEmployee as any)?.groupName,
      totalDays,
      payableDays,
      cl,
      ml,
      lwp,
      breakDays,
      baseAmount,
      increment,
      proratedBasic,
      hra,
      da,
      medicalAllowance,
      otherAllowances,
      earnings: earningsList,
      grossSalary,
      epfDeduction,
      esiDeduction,
      tdsDeduction,
      professionalTax,
      recovery,
      advance,
      otherDeductions,
      deductions: deductionsList,
      totalDeductions,
      employerEpf,
      employerEsi,
      netSalary,
      matchedEmployee,
      isMatched,
      isValid: isRowValid,
      errors: rowErrors,
      warnings: rowWarnings,
      rawRow: row,
    });
  });

  const validRowsCount = records.filter(r => r.isValid).length;
  const errorRowsCount = records.filter(r => !r.isValid).length;
  const warningRowsCount = records.filter(r => r.warnings.length > 0).length;

  if (missingEmployeesInApp.length > 0) {
    errors.push(
      `${missingEmployeesInApp.length} employee(s) in the sheet do not match any staff in the app database.`
    );
  }
  if (duplicateEmployeesInSheet.length > 0) {
    errors.push(
      `${duplicateEmployeesInSheet.length} duplicate employee row(s) detected in the Google Sheet.`
    );
  }

  return {
    isValid: errors.length === 0 && errorRowsCount === 0,
    hasErrors: errors.length > 0 || errorRowsCount > 0,
    totalRows: records.length,
    validRowsCount,
    errorRowsCount,
    warningRowsCount,
    errors,
    warnings,
    records,
    missingEmployeesInApp,
    duplicateEmployeesInSheet,
  };
}
