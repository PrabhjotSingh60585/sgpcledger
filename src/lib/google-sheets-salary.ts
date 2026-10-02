'use client';

import { Employee, Salary, EarningComponent, DeductionComponent, SalaryStructure, Advance, BiometricRecord } from '@/lib/types';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';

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
  appliedStructureName?: string;
  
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

  // Active Advance Balance Tracking
  outstandingAdvanceBalance?: number;
  balanceAdvanceAfterSalary?: number;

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
 * Converts 0-based column index to Excel column letter (0 -> A, 27 -> AB)
 */
export function getColLetter(colIdx: number): string {
  let letter = '';
  let temp = colIdx;
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

/**
 * Find active approved advances and remaining unadjusted balance for an employee
 */
export function findActiveAdvancesForEmployee(emp: Employee, advances?: Advance[]): {
  activeAdvances: Advance[];
  totalApproved: number;
  totalAdjusted: number;
  outstandingBalance: number;
} {
  if (!advances || advances.length === 0 || !emp) {
    return { activeAdvances: [], totalApproved: 0, totalAdjusted: 0, outstandingBalance: 0 };
  }

  const cleanEmpName = normalizeText(emp.name);
  const matched = advances.filter(a => {
    if (a.status !== 'Approved') return false;
    const total = Number(a.approvedAmount ?? a.amount ?? 0);
    const adjusted = Number(a.adjustedAmount ?? 0);
    if (total - adjusted <= 0) return false;

    // Check partyId, userId, or employee id match
    if (a.partyId && (a.partyId === emp.id || a.partyId === (emp as any).userId)) return true;
    if (a.userId && (a.userId === emp.id || a.userId === (emp as any).userId)) return true;

    // Check description containing employee name
    if (a.description) {
      const normDesc = normalizeText(a.description);
      if (cleanEmpName && (normDesc.includes(cleanEmpName) || cleanEmpName.includes(normDesc))) return true;
    }
    return false;
  });

  let totalApproved = 0;
  let totalAdjusted = 0;
  matched.forEach(a => {
    totalApproved += Number(a.approvedAmount ?? a.amount ?? 0);
    totalAdjusted += Number(a.adjustedAmount ?? 0);
  });

  return {
    activeAdvances: matched,
    totalApproved,
    totalAdjusted,
    outstandingBalance: Math.max(0, totalApproved - totalAdjusted),
  };
}

/**
 * Validates and parses raw Google Sheet JSON rows against the branch employee roster.
 * Implements strict controls against missing employees, duplicate employees, invalid values, and changed columns.
 */
export function validateAndParseGoogleSheetRows(
  rawRows: any[],
  employees: Employee[],
  month: number,
  year: number,
  advances?: Advance[],
  salaryStructures?: SalaryStructure[]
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

    // Earnings Components (Preserve exact sheet formulas with locked basic)
    const masterBase = matchedEmployee?.amount;
    const sheetBase = parseNum(
      cleanRow.basic || cleanRow.basicsalary || cleanRow.baseamount || cleanRow.basicpay,
      masterBase || 0
    );
    // Institutional Rule: Basic salary is locked to Employee Master record
    const baseAmount = masterBase !== undefined && masterBase > 0 ? masterBase : sheetBase;
    if (masterBase && Math.abs(sheetBase - masterBase) > 1) {
      rowWarnings.push(
        `Staff "${name || matchedEmployee?.name}": Sheet basic (₹${sheetBase}) differed from locked master basic (₹${masterBase}). Locked master rate enforced.`
      );
    }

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

    // Structure lookup for statutory deductions
    const empStructId = matchedEmployee?.salaryStructureId;
    const foundStruct = empStructId && salaryStructures ? salaryStructures.find(s => s.id === empStructId) : null;
    const hasAppliedStructure = Boolean(foundStruct);
    const hasEpfInStruct = hasAppliedStructure && Boolean(
      (foundStruct?.deductions || []).some(d => d.name.toLowerCase().includes('epf')) ||
      (foundStruct?.earnings || []).some(e => e.name.toLowerCase().includes('epf'))
    );
    const hasEsiInStruct = hasAppliedStructure && Boolean(
      (foundStruct?.deductions || []).some(d => d.name.toLowerCase().includes('esi')) ||
      (foundStruct?.earnings || []).some(e => e.name.toLowerCase().includes('esi'))
    );

    // Deductions Components (Institutional Rule: If no structure applied, employee salary MUST NOT have EPF/ESI!)
    const rawEpf = parseNum(cleanRow.epf || cleanRow.epfdeduction || cleanRow.pf, 0);
    const rawEsi = parseNum(cleanRow.esi || cleanRow.esideduction, 0);

    const epfDeduction = hasEpfInStruct ? rawEpf : 0;
    const esiDeduction = hasEsiInStruct ? rawEsi : 0;
    const tdsDeduction = parseNum(cleanRow.tds || cleanRow.tdsdeduction || cleanRow.incometax, 0);
    const professionalTax = parseNum(cleanRow.pt || cleanRow.professionaltax, 0);

    if (!hasAppliedStructure && (rawEpf > 0 || rawEsi > 0)) {
      rowWarnings.push(
        `Staff "${name || matchedEmployee?.name}": No salary structure applied. EPF and ESI deductions overridden to ₹0.`
      );
    }

    // Robust mapping for "RECOVERY / ADVANCE" and advance recovery fields
    const rawRecovery = parseNum(cleanRow.recovery, 0);
    const rawAdvance = parseNum(
      cleanRow.advance ||
      cleanRow.salaryadvance ||
      cleanRow.advancededuction ||
      cleanRow.recoveryadvance ||
      cleanRow.advancerecovery ||
      cleanRow.advancerecoveryamount,
      0
    );
    const advanceDeduction = Math.max(rawRecovery, rawAdvance);
    const otherDeductions = parseNum(cleanRow.otherdeductions || cleanRow.deductions, 0);

    const totalDeductions = parseNum(
      cleanRow.totaldeductions || cleanRow.totdeductions,
      epfDeduction + esiDeduction + tdsDeduction + professionalTax + advanceDeduction + otherDeductions
    );

    // Employer Welfare (0 if no structure applied)
    const employerEpf = hasEpfInStruct ? parseNum(cleanRow.employerepf || cleanRow.epfemployer, 0) : 0;
    const employerEsi = hasEsiInStruct ? parseNum(cleanRow.employeresi || cleanRow.esiemployer, 0) : 0;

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

    // Active advance tracking
    let outstandingAdv = 0;
    if (matchedEmployee) {
      const advInfo = findActiveAdvancesForEmployee(matchedEmployee, advances);
      outstandingAdv = advInfo.outstandingBalance;
    }
    const remAdvBalance = Math.max(0, outstandingAdv - advanceDeduction);

    // Applied Structure lookup
    let appliedStructureName = foundStruct ? foundStruct.name : (matchedEmployee?.salaryStructureId || 'Direct Pay (No Structure)');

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
      ...(advanceDeduction > 0 ? [{ id: 'advance', name: 'Salary Advance Recovery', isCustom: false, calculationType: 'Fixed' as const, value: advanceDeduction, isAttendanceBased: false }] : []),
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
      appliedStructureName,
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
      recovery: advanceDeduction,
      advance: advanceDeduction,
      otherDeductions,
      deductions: deductionsList,
      totalDeductions,
      outstandingAdvanceBalance: outstandingAdv,
      balanceAdvanceAfterSalary: remAdvBalance,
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

export interface GenerateLiveSalarySheetOptions {
  employees: Employee[];
  salaryStructures: SalaryStructure[];
  advances?: Advance[];
  salaries?: Salary[];
  biometricRecords?: BiometricRecord[];
  month: number;
  year: number;
  getGroupName?: (id?: string) => string;
}

/**
 * Generates an Excel / Google Sheets workbook populated with CURRENT salary & active advance data,
 * complete with live, working formulas tailored to the applied salary structures.
 */
export function generateLiveSalaryGoogleSheetWorkbook({
  employees,
  salaryStructures,
  advances = [],
  salaries = [],
  biometricRecords = [],
  month,
  year,
  getGroupName,
}: GenerateLiveSalarySheetOptions): XLSX.WorkBook {
  const totalDays = new Date(year, month, 0).getDate();
  const staffToExport = (employees || []).filter(e => !e.status || e.status === 'Active');

  // Map existing salary by employeeId for this month/year if already calculated/saved
  const existingSalaryByEmpId = new Map<string, Salary>();
  salaries.forEach(s => {
    if (s.employeeId && s.month === month && s.year === year) {
      existingSalaryByEmpId.set(s.employeeId, s);
    }
  });

  // Collect relevant structures
  const relevantStructureIds = new Set<string>();
  staffToExport.forEach(emp => {
    if (emp.salaryStructureId) relevantStructureIds.add(emp.salaryStructureId);
  });
  const activeStructures = (salaryStructures || []).filter(s => relevantStructureIds.has(s.id));

  // Determine which components are applied
  const hasEmployerEpf = staffToExport.some(emp => {
    if (emp.calculationSource === 'Monthly Rent') return false;
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    if (struct) {
      return (struct.earnings || []).some(
        e => e.name.toLowerCase().includes('epf') && e.isApplicable !== false
      );
    }
    return Number(emp.amount || 0) > 0;
  });

  const hasEmployerEsi = staffToExport.some(emp => {
    if (emp.calculationSource === 'Monthly Rent') return false;
    const base = Number(emp.amount || 0);
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    if (struct) {
      return (struct.earnings || []).some(
        e => e.name.toLowerCase().includes('esi') && e.isApplicable !== false
      );
    }
    return base <= 21000 && base > 0;
  });

  const hasHra = staffToExport.some(emp => {
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    return struct
      ? (struct.earnings || []).some(
          e => e.name.toLowerCase().includes('hra') && e.isApplicable !== false && Number(e.value) > 0
        )
      : false;
  });

  const hasDa = staffToExport.some(emp => {
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    return struct
      ? (struct.earnings || []).some(
          e => e.name.toLowerCase().includes('da') && e.isApplicable !== false && Number(e.value) > 0
        )
      : false;
  });

  const hasMedical = staffToExport.some(emp => {
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    return struct
      ? (struct.earnings || []).some(
          e => e.name.toLowerCase().includes('medical') && e.isApplicable !== false && Number(e.value) > 0
        )
      : false;
  });

  const hasOtherAllowances = staffToExport.some(emp => {
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    return struct
      ? (struct.earnings || []).some(
          e =>
            !['employer epf', 'employer esi', 'hra', 'da', 'medical', 'basic salary'].some(k =>
              e.name.toLowerCase().includes(k)
            ) &&
            e.isApplicable !== false &&
            Number(e.value) > 0
        )
      : false;
  });

  const hasEmployeeEpf =
    hasEmployerEpf ||
    staffToExport.some(emp => {
      if (emp.calculationSource === 'Monthly Rent') return false;
      const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
      return struct
        ? (struct.deductions || []).some(
            d => d.name.toLowerCase().includes('epf') && d.isApplicable !== false
          )
        : Number(emp.amount || 0) > 0;
    });

  const hasEmployeeEsi =
    hasEmployerEsi ||
    staffToExport.some(emp => {
      if (emp.calculationSource === 'Monthly Rent') return false;
      const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
      return struct
        ? (struct.deductions || []).some(
            d => d.name.toLowerCase().includes('esi') && d.isApplicable !== false
          )
        : Number(emp.amount || 0) <= 21000 && Number(emp.amount || 0) > 0;
    });

  const hasTds = staffToExport.some(emp => {
    if (emp.calculationSource === 'Monthly Rent') return true;
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    return struct
      ? (struct.deductions || []).some(
          d => d.name.toLowerCase().includes('tds') && d.isApplicable !== false
        )
      : false;
  });

  const hasProfessionalTax = staffToExport.some(emp => {
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);
    return struct
      ? (struct.deductions || []).some(
          d =>
            (d.name.toLowerCase().includes('professional') || d.name.toLowerCase().includes('pt')) &&
            d.isApplicable !== false &&
            Number(d.value) > 0
        )
      : false;
  });

  // Dynamic active columns definition
  type ColDef = { id: string; header: string; width: number };
  const activeCols: ColDef[] = [
    { id: 'sr', header: 'SR.', width: 6 },
    { id: 'empId', header: 'STAFF ID', width: 14 },
    { id: 'name', header: 'STAFF NAME*', width: 26 },
    { id: 'designation', header: 'DESIGNATION*', width: 20 },
    { id: 'group', header: 'DEPARTMENT / GROUP', width: 22 },
    { id: 'contract', header: 'CONTRACT TYPE*', width: 18 },
    { id: 'contractUpto', header: 'CONTRACT UPTO', width: 16 },
    { id: 'base', header: 'BASIC SALARY (LOCKED)*', width: 22 },
    { id: 'increment', header: 'INCREMENT', width: 12 },
    { id: 'totalDays', header: 'TOTAL DAYS', width: 12 },
    { id: 'cl', header: 'CL', width: 8 },
    { id: 'ml', header: 'ML', width: 8 },
    { id: 'breakDays', header: 'BREAK DAYS', width: 12 },
    { id: 'lwp', header: 'LWP', width: 8 },
    { id: 'payableDays', header: 'PAYABLE DAYS*', width: 15 },
    { id: 'prorated', header: 'PRORATED SALARY', width: 18 },
  ];

  if (hasEmployerEpf) activeCols.push({ id: 'employerEpf', header: 'EMPLOYER EPF', width: 15 });
  if (hasEmployerEsi) activeCols.push({ id: 'employerEsi', header: 'EMPLOYER ESI @ 3.25%', width: 18 });
  if (hasHra) activeCols.push({ id: 'hra', header: 'HRA', width: 12 });
  if (hasDa) activeCols.push({ id: 'da', header: 'DA', width: 12 });
  if (hasMedical) activeCols.push({ id: 'medical', header: 'MEDICAL ALLOWANCE', width: 18 });
  if (hasOtherAllowances) activeCols.push({ id: 'otherAllowances', header: 'OTHER ALLOWANCES', width: 18 });

  // Gross Salary column
  activeCols.push({ id: 'gross', header: 'GROSS SALARY', width: 16 });

  // Deductions
  if (hasEmployeeEpf) activeCols.push({ id: 'employeeEpf', header: 'EMPLOYEE EPF', width: 15 });
  if (hasEmployeeEsi) activeCols.push({ id: 'employeeEsi', header: 'EMPLOYEE ESI @ 0.75%', width: 18 });
  if (hasTds) activeCols.push({ id: 'tds', header: 'TDS DEDUCTION', width: 15 });
  if (hasProfessionalTax) activeCols.push({ id: 'professionalTax', header: 'PROFESSIONAL TAX', width: 16 });

  // ALWAYS INCLUDE RECOVERY / ADVANCE & OTHER DEDUCTIONS
  activeCols.push(
    { id: 'recovery', header: 'RECOVERY / ADVANCE', width: 20 },
    { id: 'otherDeductions', header: 'OTHER DEDUCTIONS', width: 18 },
    { id: 'totalDeductions', header: 'TOTAL DEDUCTIONS', width: 18 },
    { id: 'net', header: 'NET PAY', width: 16 },
    { id: 'outstandingAdv', header: 'ACTIVE ADVANCE BALANCE', width: 22 },
    { id: 'remAdvBalance', header: 'BALANCE AFTER SALARY', width: 22 },
    { id: 'structure', header: 'APPLIED SALARY STRUCTURE', width: 24 },
    { id: 'remarks', header: 'REMARKS', width: 32 }
  );

  const colRef = (id: string, r: number): string => {
    const idx = activeCols.findIndex(c => c.id === id);
    if (idx === -1) return '';
    return `${getColLetter(idx)}${r}`;
  };

  const grossIdx = activeCols.findIndex(c => c.id === 'gross');
  const totDedIdx = activeCols.findIndex(c => c.id === 'totalDeductions');

  const headers = activeCols.map(c => c.header);
  const dataRows: any[] = [];

  staffToExport.forEach((emp, i) => {
    const r = i + 2; // Row index in spreadsheet (1-based, row 1 is header)
    const existing = existingSalaryByEmpId.get(emp.id);

    // Current basic pay: from existing salary or employee master
    const base = Math.round(Number(existing?.baseAmount || emp.amount) || 25000);
    const isDailyWage = emp.calculationSource === 'Daily Wage';
    const isRent = emp.calculationSource === 'Monthly Rent';
    const struct = activeStructures.find(s => s.id === emp.salaryStructureId);

    // Active advance info
    const advInfo = findActiveAdvancesForEmployee(emp, advances);
    const outstandingAdvance = advInfo.outstandingBalance;

    // Days & Attendance (computed from biometric punches if available, or existing record)
    let empCl = Number(existing?.cl || 0);
    let empMl = Number(existing?.ml || 0);
    let empBreakDays = Number(existing?.breakDays || 0);
    let empLwp = Number(existing?.lwp || 0);
    let empPayableDays = existing?.payableDays !== undefined ? Number(existing.payableDays) : undefined;

    if (biometricRecords && biometricRecords.length > 0) {
      const empPunches = biometricRecords.filter(r => {
        const matchesEmp =
          r.employeeId === emp.id ||
          (r as any).biometricId === emp.biometricId ||
          (emp.biometricId && String(r.employeeId) === String(emp.biometricId));
        if (!matchesEmp) return false;
        if (!r.date) return false;
        const [yStr, mStr] = r.date.split('-');
        return Number(yStr) === year && Number(mStr) === month;
      });

      if (empPunches.length > 0) {
        let lwpCount = 0;
        let absentCount = 0;
        empPunches.forEach(p => {
          if (p.status === 'LWP') lwpCount++;
          else if (p.status === 'A') absentCount++;
          else if (p.status === 'CL') empCl++;
          else if (p.status === 'ML') empMl++;
        });
        empLwp = lwpCount + absentCount;
        if (empPayableDays === undefined) {
          empPayableDays = Math.max(0, totalDays - empBreakDays - empLwp);
        }
      }
    }
    if (empPayableDays === undefined) {
      empPayableDays = Math.max(0, totalDays - empBreakDays - empLwp);
    }

    // Prorated Basic initial
    const proratedInitial = isDailyWage
      ? base * empPayableDays
      : Math.round((base * empPayableDays) / totalDays);

    // Strict Institutional Rule: If no structure applied to employee, NO EPF and NO ESI!
    const hasAppliedStructure = Boolean(struct);
    const structEpfEarning = (struct?.earnings || []).find(e => e.name.toLowerCase().includes('epf'));
    const structEpfDed = (struct?.deductions || []).find(d => d.name.toLowerCase().includes('epf'));
    const hasEpfInStruct = hasAppliedStructure && Boolean(structEpfDed || structEpfEarning);

    const structEsiEarning = (struct?.earnings || []).find(e => e.name.toLowerCase().includes('esi'));
    const structEsiDed = (struct?.deductions || []).find(d => d.name.toLowerCase().includes('esi'));
    const hasEsiInStruct = hasAppliedStructure && Boolean(structEsiDed || structEsiEarning);

    const epfCeiling = structEpfDed?.ceilingCap || structEpfEarning?.ceilingCap || 15000;
    const epfMax = Math.round(epfCeiling * 0.12);
    const epfDedMax = Math.round(epfCeiling * 0.24);

    const esiCeiling = structEsiDed?.ceilingCap || structEsiEarning?.ceilingCap || 21000;

    const epfInitial = hasEpfInStruct && !isRent && base > 0 ? Math.round(Math.min(base, epfCeiling) * 0.12) : 0;
    const esiInitial = hasEsiInStruct && !isRent && base <= esiCeiling ? Math.round(base * 0.0325) : 0;

    let hraInitial = existing?.hra !== undefined ? Number(existing.hra) : 0;
    if (hasHra && struct && existing?.hra === undefined) {
      const c = (struct.earnings || []).find(e => e.name.toLowerCase().includes('hra'));
      if (c && c.isApplicable !== false) {
        hraInitial = c.calculationType === 'Percentage' ? Math.round(base * (c.value / 100)) : Math.round(c.value);
      }
    }

    let daInitial = existing?.da !== undefined ? Number(existing.da) : 0;
    if (hasDa && struct && existing?.da === undefined) {
      const c = (struct.earnings || []).find(e => e.name.toLowerCase().includes('da'));
      if (c && c.isApplicable !== false) {
        daInitial = c.calculationType === 'Percentage' ? Math.round(base * (c.value / 100)) : Math.round(c.value);
      }
    }

    let medicalInitial = existing?.medicalAllowance !== undefined ? Number(existing.medicalAllowance) : 0;
    if (hasMedical && struct && existing?.medicalAllowance === undefined) {
      const c = (struct.earnings || []).find(e => e.name.toLowerCase().includes('medical'));
      if (c && c.isApplicable !== false) {
        medicalInitial = c.calculationType === 'Percentage' ? Math.round(base * (c.value / 100)) : Math.round(c.value);
      }
    }

    let otherAllowancesInitial = existing?.otherAllowances !== undefined ? Number(existing.otherAllowances) : 0;

    const grossInitial =
      proratedInitial +
      epfInitial +
      esiInitial +
      hraInitial +
      daInitial +
      medicalInitial +
      otherAllowancesInitial;

    // Deductions Initial (0 if no structure applied)
    const empEpfInitial = hasEpfInStruct ? epfInitial * 2 : 0;
    const empEsiInitial = hasEsiInStruct && !isRent && base <= 21000 ? Math.round(base * 0.0075) : 0;
    const tdsInitial = isRent ? Math.round(base * 0.01) : (existing?.tdsDeduction || 0);
    const profTaxInitial = existing?.professionalTax || 0;

    // Recovery / Advance Initial
    let recoveryInitial = 0;
    if (existing?.advance !== undefined && existing.advance > 0) {
      recoveryInitial = Number(existing.advance);
    } else if (existing?.recovery !== undefined && existing.recovery > 0) {
      recoveryInitial = Number(existing.recovery);
    } else if (outstandingAdvance > 0) {
      // Suggest installment: min of outstanding advance or 25% of basic
      recoveryInitial = Math.min(outstandingAdvance, Math.max(1000, Math.round(base * 0.25)));
    }

    const otherDedInitial = existing?.otherDeductions || 0;
    const totalDedInitial =
      empEpfInitial + empEsiInitial + tdsInitial + profTaxInitial + recoveryInitial + otherDedInitial;
    const netInitial = Math.max(0, grossInitial - totalDedInitial);

    const rowCells: any[] = [];

    activeCols.forEach(col => {
      switch (col.id) {
        case 'sr':
          rowCells.push(emp.srNo || i + 1);
          break;
        case 'empId':
          rowCells.push(emp.id || emp.biometricId || '');
          break;
        case 'name':
          rowCells.push(emp.name);
          break;
        case 'designation':
          rowCells.push(emp.designation || 'Staff');
          break;
        case 'group':
          rowCells.push(getGroupName ? getGroupName(emp.groupId) : ((emp as any).groupName || 'General'));
          break;
        case 'contract':
          rowCells.push(emp.contractType || 'Regular');
          break;
        case 'contractUpto':
          rowCells.push(emp.endOfContractDate || emp.contractEndDate || (emp.contractType === '89 Days' ? '89 Days Upto' : '-') || '-');
          break;
        case 'base':
          rowCells.push({
            t: 'n',
            v: base,
            s: { locked: true },
          });
          break;
        case 'increment':
          rowCells.push(0);
          break;
        case 'totalDays':
          rowCells.push(totalDays);
          break;
        case 'cl':
          rowCells.push(empCl);
          break;
        case 'ml':
          rowCells.push(empMl);
          break;
        case 'breakDays':
          rowCells.push(empBreakDays);
          break;
        case 'lwp':
          rowCells.push(empLwp);
          break;
        case 'payableDays':
          rowCells.push({
            t: 'n',
            f: `MAX(0, ${colRef('totalDays', r)}-${colRef('breakDays', r)}-${colRef('lwp', r)})`,
            v: empPayableDays,
          });
          break;
        case 'prorated':
          rowCells.push({
            t: 'n',
            f: isDailyWage
              ? `ROUND((${colRef('base', r)}+${colRef('increment', r)})*${colRef('payableDays', r)}, 0)`
              : `ROUND((${colRef('base', r)}+${colRef('increment', r)})*(${colRef('payableDays', r)}/${colRef('totalDays', r)}), 0)`,
            v: proratedInitial,
          });
          break;
        case 'employerEpf':
          rowCells.push({
            t: 'n',
            f: (!hasEpfInStruct || isRent)
              ? '0'
              : `IF(${colRef('base', r)}>=${epfCeiling}, ${epfMax}, ROUND(${colRef('prorated', r)}*0.12, 0))`,
            v: epfInitial,
          });
          break;
        case 'employerEsi':
          rowCells.push({
            t: 'n',
            f: (!hasEsiInStruct || isRent || base > esiCeiling)
              ? '0'
              : `IF(${colRef('base', r)}<=${esiCeiling}, ROUND(${colRef('prorated', r)}*0.0325, 0), 0)`,
            v: esiInitial,
          });
          break;
        case 'hra':
          rowCells.push(hraInitial);
          break;
        case 'da':
          rowCells.push(daInitial);
          break;
        case 'medical':
          rowCells.push(medicalInitial);
          break;
        case 'otherAllowances':
          rowCells.push(otherAllowancesInitial);
          break;
        case 'gross': {
          const firstEarningCol = colRef('prorated', r);
          const lastEarningCol = getColLetter(grossIdx - 1) + r;
          rowCells.push({
            t: 'n',
            f: `SUM(${firstEarningCol}:${lastEarningCol})`,
            v: grossInitial,
          });
          break;
        }
        case 'employeeEpf':
          rowCells.push({
            t: 'n',
            f: (!hasEpfInStruct || isRent)
              ? '0'
              : hasEmployerEpf
              ? `IF(${colRef('employerEpf', r)}>0, ${colRef('employerEpf', r)}*2, 0)`
              : `IF(${colRef('base', r)}>=${epfCeiling}, ${epfDedMax}, ROUND(${colRef('prorated', r)}*0.24, 0))`,
            v: empEpfInitial,
          });
          break;
        case 'employeeEsi':
          rowCells.push({
            t: 'n',
            f: (!hasEsiInStruct || isRent || base > esiCeiling)
              ? '0'
              : hasEmployerEsi
              ? `IF(${colRef('employerEsi', r)}>0, ROUND(${colRef('prorated', r)}*0.0075, 0), 0)`
              : `IF(${colRef('base', r)}<=${esiCeiling}, ROUND(${colRef('prorated', r)}*0.0075, 0), 0)`,
            v: empEsiInitial,
          });
          break;
        case 'tds':
          rowCells.push(
            isRent
              ? { t: 'n', f: `ROUND(${colRef('prorated', r)}*0.01, 0)`, v: tdsInitial }
              : tdsInitial
          );
          break;
        case 'professionalTax':
          rowCells.push(profTaxInitial);
          break;
        case 'recovery':
          if (outstandingAdvance > 0) {
            // Live formula capped at outstanding advance
            rowCells.push({
              t: 'n',
              f: `MIN(${outstandingAdvance}, ${recoveryInitial})`,
              v: recoveryInitial,
            });
          } else {
            rowCells.push(recoveryInitial);
          }
          break;
        case 'otherDeductions':
          rowCells.push(otherDedInitial);
          break;
        case 'totalDeductions': {
          const firstDedCol = getColLetter(grossIdx + 1) + r;
          const lastDedCol = getColLetter(totDedIdx - 1) + r;
          rowCells.push({
            t: 'n',
            f: `SUM(${firstDedCol}:${lastDedCol})`,
            v: totalDedInitial,
          });
          break;
        }
        case 'net':
          rowCells.push({
            t: 'n',
            f: `${colRef('gross', r)}-${colRef('totalDeductions', r)}`,
            v: netInitial,
          });
          break;
        case 'outstandingAdv':
          rowCells.push(outstandingAdvance);
          break;
        case 'remAdvBalance':
          rowCells.push({
            t: 'n',
            f: `MAX(0, ${colRef('outstandingAdv', r)}-${colRef('recovery', r)})`,
            v: Math.max(0, outstandingAdvance - recoveryInitial),
          });
          break;
        case 'structure':
          rowCells.push(struct ? struct.name : 'No Structure (Direct Pay - No EPF/ESI)');
          break;
        case 'remarks':
          rowCells.push(
            `Contract: ${emp.contractType || 'Regular'}${emp.endOfContractDate ? ` (Upto: ${emp.endOfContractDate})` : ''}${outstandingAdvance > 0 ? ` | Active Advance: ₹${outstandingAdvance}` : ''}`
          );
          break;
        default:
          rowCells.push('');
      }
    });

    dataRows.push(rowCells);
  });

  const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  ws['!cols'] = activeCols.map(c => ({ wch: c.width }));

  const wb = XLSX.utils.book_new();
  const monthName = format(new Date(year, month - 1), 'MMM_yyyy');
  XLSX.utils.book_append_sheet(wb, ws, `Salary_${monthName}`);

  return wb;
}

export function downloadLiveSalaryGoogleSheet(options: GenerateLiveSalarySheetOptions): void {
  const wb = generateLiveSalaryGoogleSheetWorkbook(options);
  const monthName = format(new Date(options.year, options.month - 1), 'MMM_yyyy');
  XLSX.writeFile(wb, `SGPC_Salary_LiveSync_${monthName}.xlsx`);
}

