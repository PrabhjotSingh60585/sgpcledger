import * as XLSX from 'xlsx';
import type { Employee, Salary } from './types';

export const DRAFT_WORKBOOK_SHEET = 'Salary Draft Inputs';
export const DRAFT_WORKBOOK_DETAILS_SHEET = 'School Details';
export const DRAFT_WORKBOOK_HEADERS = [
  'Salary ID', 'Employee ID', 'Employee', 'Period', 'ERP version', 'Basic basis', 'Calculation days',
  'Break days', 'LWP days', 'Payable days', 'Gross salary', 'Total deductions', 'Net salary', 'Description',
] as const;

export type DraftWorkbookRow = {
  id: string; employeeId: string; employee: string; period: string; version: string;
  basis: number; days: number; breaks: number; lwp: number; payable: number; gross: number; deductions: number;
  net: number; description: string;
  rule: { source: 'daily' | 'monthly'; decimals: 0 | 2 } | null;
};

export function recalculateBasicDraft(row: Pick<DraftWorkbookRow, 'basis' | 'days' | 'breaks' | 'rule'>, lwp: number) {
  if (!row.rule) throw new Error('This draft uses institution-specific payroll inputs.');
  const payable = Math.max(0, row.days - row.breaks - lwp);
  const exact = row.rule.source === 'daily' ? row.basis * payable : row.basis / row.days * payable;
  const amount = row.rule.decimals === 0 ? Math.round(exact) : Number(exact.toFixed(2));
  return { payable, amount };
}

export function buildDraftWorkbookRow(salary: Salary, employee: Employee, version: string): DraftWorkbookRow {
  const deductions = salary.totalDeductions ?? salary.deductions?.reduce((sum, item) => sum + item.value, 0) ?? 0;
  const row: DraftWorkbookRow = {
    id: salary.id, employeeId: salary.employeeId, employee: employee.name,
    period: `${salary.year}-${String(salary.month).padStart(2, '0')}`, version,
    basis: salary.baseAmount ?? 0, days: salary.totalDays ?? 0, breaks: salary.breakDays ?? 0,
    lwp: salary.lwp ?? 0, payable: salary.payableDays ?? 0, gross: salary.grossSalary,
    deductions, net: salary.netSalary, description: salary.description || '', rule: null,
  };
  const monetaryAdjustments = [
    deductions, salary.hra, salary.da, salary.medicalAllowance, salary.otherAllowances, salary.employerEpf, salary.employerEsi,
    salary.epfDeduction, salary.esiDeduction, salary.tdsDeduction, salary.professionalTax, salary.advance,
    salary.recovery, salary.otherDeductions, salary.advanceDeduction, salary.arrearsAmount, salary.adminCharge,
    ...(salary.earnings || []).map((item) => item.value), ...(salary.deductions || []).map((item) => item.value),
  ];
  if (
    employee.salaryStructureId || employee.salaryStructureAssignments?.length ||
    !['Basic Salary', 'Daily Wage'].includes(employee.calculationSource || '') ||
    salary.splitSalary?.enabled || salary.fleetBreakdown?.length || salary.salaryAdjustment || salary.forceZeroSalary ||
    salary.isHistoricalImport || salary.calculationRoundingDecimals == null ||
    monetaryAdjustments.some((amount) => amount !== undefined && amount !== 0) ||
    ![row.basis, row.days, row.breaks, row.lwp, row.payable, row.gross, row.net].every((value) => Number.isFinite(value) && value >= 0) ||
    row.days <= 0 || row.days > 31 || row.lwp + row.breaks > row.days ||
    row.basis !== employee.amount || row.gross !== row.net || row.gross !== salary.basicSalary ||
    (salary.netPayable != null && salary.netPayable !== row.net) ||
    (salary.totalEarnings != null && salary.totalEarnings !== row.gross)
  ) return row;

  const rule: NonNullable<DraftWorkbookRow['rule']> = {
    source: employee.calculationSource === 'Daily Wage' ? 'daily' : 'monthly',
    decimals: salary.calculationRoundingDecimals,
  };
  const result = recalculateBasicDraft({ ...row, rule }, row.lwp);
  if (result.payable === row.payable && result.amount === row.gross) row.rule = rule;
  return row;
}

export function draftRowFormulas(row: DraftWorkbookRow, index: number) {
  const address = index + 2;
  const formulas: Record<string, string> = {};
  if (row.rule) {
    formulas.J = `MAX(0,G${address}-H${address}-I${address})`;
    const basic = `F${address}${row.rule.source === 'daily' ? '' : `/G${address}`}*J${address}`;
    formulas.K = `ROUND(${basic},${row.rule.decimals})`;
  }
  if (Math.abs(row.net - (row.gross - row.deductions)) < 0.000_001) formulas.M = `ROUND(K${address}-L${address},2)`;
  return formulas;
}

export function draftRowValues(row: DraftWorkbookRow) {
  return [row.id, row.employeeId, row.employee, row.period, row.version, row.basis, row.days, row.breaks, row.lwp,
    row.payable, row.gross, row.deductions, row.net, row.description];
}

export function buildSalaryDraftWorkbook(rows: DraftWorkbookRow[], schoolName?: string) {
  const sheet = XLSX.utils.aoa_to_sheet([[...DRAFT_WORKBOOK_HEADERS], ...rows.map(draftRowValues)]);
  const editable: string[] = [];
  rows.forEach((row, index) => {
    const number = index + 2;
    editable.push(`N${number}`);
    if (row.rule) editable.push(`I${number}`);
    for (const [column, formula] of Object.entries(draftRowFormulas(row, index))) {
      sheet[`${column}${number}`].f = formula;
    }
  });
  sheet['!cols'] = DRAFT_WORKBOOK_HEADERS.map((header, index) => ({ wch: index < 2 || index === 4 ? 26 : header.length + 4 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, DRAFT_WORKBOOK_SHEET);
  if (schoolName) {
    const details = XLSX.utils.aoa_to_sheet([
      ['School / Institution', schoolName],
      ['Payroll Periods', [...new Set(rows.map((row) => row.period))].sort().join(', ')],
      ['Draft Records', rows.length],
    ]);
    details['!cols'] = [{ wch: 22 }, { wch: Math.min(72, Math.max(28, schoolName.length + 4)) }];
    XLSX.utils.book_append_sheet(workbook, details, DRAFT_WORKBOOK_DETAILS_SHEET);
  }
  return { workbook, editableCells: { [DRAFT_WORKBOOK_SHEET]: editable } };
}
