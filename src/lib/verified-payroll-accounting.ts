import { createHash } from 'crypto';
import type { AccountingJournalLine } from '@/lib/accounting-integration';

export type ApprovedSalaryAccountingInput = {
  id: string;
  branchId: string;
  status: string;
  month: number;
  year: number;
  grossSalary: number;
  netSalary: number;
  netPayable?: number;
  employerEpf?: number;
  employerEsi?: number;
  epfDeduction?: number;
  esiDeduction?: number;
  tdsDeduction?: number;
  professionalTax?: number;
  recovery?: number;
  advanceDeduction?: number;
  otherDeductions?: number;
};

export type PayrollAccountingMapping = {
  salaryExpenseAccountId?: string;
  salaryPayableAccountId?: string;
  epfPayableAccountId?: string;
  esiPayableAccountId?: string;
  tdsPayableAccountId?: string;
  professionalTaxPayableAccountId?: string;
  advanceReceivableAccountId?: string;
  otherDeductionsPayableAccountId?: string;
};

export function buildApprovedSalaryAccrual(
  salary: ApprovedSalaryAccountingInput,
  mapping: PayrollAccountingMapping
): { eventId: string; accountingDate: string; amount: number; lines?: AccountingJournalLine[]; error?: string } {
  const eventId = `payroll_accrual_${createHash('sha256').update(String(salary.id)).digest('hex').slice(0, 40)}`;
  const month = Number(salary.month);
  const year = Number(salary.year);
  if (!salary.id || !salary.branchId || String(salary.status).toLowerCase() !== 'approved') {
    return { eventId, accountingDate: '', amount: 0, error: 'Only an approved salary record with a branch can be accrued.' };
  }
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2200) {
    return { eventId, accountingDate: '', amount: 0, error: 'Salary month/year is invalid.' };
  }
  const accountingDate = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const gross = Number(salary.grossSalary);
  const net = Number(salary.netPayable ?? salary.netSalary);
  const employerEpf = Number(salary.employerEpf || 0);
  const employerEsi = Number(salary.employerEsi || 0);
  const deductions = {
    epf: Number(salary.epfDeduction || 0),
    esi: Number(salary.esiDeduction || 0),
    tds: Number(salary.tdsDeduction || 0),
    professionalTax: Number(salary.professionalTax || 0),
    advance: Number(salary.recovery || 0) + Number(salary.advanceDeduction || 0),
    other: Number(salary.otherDeductions || 0),
  };
  const allAmounts = [gross, net, employerEpf, employerEsi, ...Object.values(deductions)];
  if (allAmounts.some(value => !Number.isFinite(value) || value < 0) || gross <= 0 || net <= 0) {
    return { eventId, accountingDate, amount: 0, error: 'Salary amounts must be finite non-negative values with positive gross and net.' };
  }
  const totalDeductions = Object.values(deductions).reduce((sum, value) => sum + value, 0);
  if (Math.abs(gross - net - totalDeductions) > 0.005) {
    return { eventId, accountingDate, amount: gross + employerEpf + employerEsi, error: 'Gross salary does not reconcile to net payable plus employee deductions; verify payroll calculations before accounting.' };
  }
  const requiredMappings: Array<[keyof PayrollAccountingMapping, number, string]> = [
    ['salaryExpenseAccountId', gross + employerEpf + employerEsi, 'salary expense'],
    ['salaryPayableAccountId', net, 'net salary payable'],
    ['epfPayableAccountId', deductions.epf + employerEpf, 'EPF payable'],
    ['esiPayableAccountId', deductions.esi + employerEsi, 'ESI payable'],
    ['tdsPayableAccountId', deductions.tds, 'TDS payable'],
    ['professionalTaxPayableAccountId', deductions.professionalTax, 'professional tax payable'],
    ['advanceReceivableAccountId', deductions.advance, 'advance recovery'],
    ['otherDeductionsPayableAccountId', deductions.other, 'other deductions payable'],
  ];
  const missing = requiredMappings.filter(([key, value]) => value > 0 && !String(mapping[key] || '').trim()).map(([, , label]) => label);
  if (!String(mapping.salaryExpenseAccountId || '').trim() || !String(mapping.salaryPayableAccountId || '').trim()) {
    missing.unshift('salary expense and salary payable accounts');
  }
  if (missing.length) {
    return { eventId, accountingDate, amount: gross + employerEpf + employerEsi, error: `Payroll account mapping is missing: ${[...new Set(missing)].join(', ')}.` };
  }
  const lines: AccountingJournalLine[] = [
    { accountId: String(mapping.salaryExpenseAccountId).trim(), debit: Number((gross + employerEpf + employerEsi).toFixed(2)), credit: 0, narration: 'Gross salary and employer statutory contributions' },
    { accountId: String(mapping.salaryPayableAccountId).trim(), debit: 0, credit: Number(net.toFixed(2)), narration: 'Net salary payable to employees' },
  ];
  const addCredit = (accountId: string | undefined, value: number, narration: string) => {
    if (value > 0) lines.push({ accountId: String(accountId).trim(), debit: 0, credit: Number(value.toFixed(2)), narration });
  };
  addCredit(mapping.epfPayableAccountId, deductions.epf + employerEpf, 'EPF statutory payable');
  addCredit(mapping.esiPayableAccountId, deductions.esi + employerEsi, 'ESI statutory payable');
  addCredit(mapping.tdsPayableAccountId, deductions.tds, 'TDS payable');
  addCredit(mapping.professionalTaxPayableAccountId, deductions.professionalTax, 'Professional tax payable');
  addCredit(mapping.advanceReceivableAccountId, deductions.advance, 'Staff advance recovery');
  addCredit(mapping.otherDeductionsPayableAccountId, deductions.other, 'Other payroll deductions payable');
  const amount = Number((gross + employerEpf + employerEsi).toFixed(2));
  const credits = Number(lines.reduce((sum, line) => sum + line.credit, 0).toFixed(2));
  if (Math.abs(credits - amount) > 0.005) {
    return { eventId, accountingDate, amount, error: 'Payroll journal does not balance. No accounting event was posted.' };
  }
  return { eventId, accountingDate, amount, lines };
}
