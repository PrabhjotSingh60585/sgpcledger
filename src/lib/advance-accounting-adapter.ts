/**
 * SGPC Ledger - Staff Advance Accounting Adapter
 * 
 * Controls advance lifecycle transactions:
 * 1. Advance Disbursement:
 *    Debit: Staff Advance Receivable (Asset Account)
 *    Credit: Bank Account or Cash
 * 
 * 2. Advance Settlement (Expense Voucher Adjustment):
 *    Debit: Approved Operating Expense Head
 *    Credit: Staff Advance Receivable (Asset Account)
 * 
 * 3. Advance Recovery (Payroll Deduction):
 *    Handled atomically in verified-payroll-accounting.ts via advanceReceivableAccountId credit.
 */

import { createHash } from 'crypto';
import type { AccountingJournalLine } from '@/lib/accounting-integration';

export interface AdvanceDisbursementInput {
  advanceId: string;
  advanceNumber: string;
  branchId: string;
  employeeId: string;
  employeeName: string;
  disbursementDate: string;
  amount: number;
  paymentMode: 'BANK' | 'CHEQUE' | 'CASH';
  bankAccountId: string;
  advanceReceivableAccountId: string;
  referenceNo?: string;
  narration?: string;
}

export interface AdvanceSettlementInput {
  settlementId: string;
  advanceId: string;
  advanceNumber: string;
  branchId: string;
  employeeId: string;
  employeeName: string;
  settlementDate: string;
  settledAmount: number;
  expenseAccountId: string;
  advanceReceivableAccountId: string;
  billReference?: string;
  narration?: string;
}

/**
 * Builds the Advance Disbursement Journal Voucher.
 */
export function buildAdvanceDisbursementEntry(
  input: AdvanceDisbursementInput
): {
  eventId: string;
  accountingDate: string;
  amount: number;
  lines?: AccountingJournalLine[];
  error?: string;
} {
  const eventId = `adv_disburse_${createHash('sha256').update(String(input.advanceId)).digest('hex').slice(0, 32)}`;
  const amount = Number(input.amount);

  if (!input.advanceId || !input.branchId || !Number.isFinite(amount) || amount <= 0) {
    return { eventId, accountingDate: '', amount: 0, error: 'Disbursement requires advance ID, branch, and positive amount.' };
  }

  if (!input.bankAccountId?.trim() || !input.advanceReceivableAccountId?.trim()) {
    return { eventId, accountingDate: '', amount, error: 'Both Bank/Cash account and Advance Receivable account are required.' };
  }

  const lines: AccountingJournalLine[] = [
    {
      accountId: input.advanceReceivableAccountId.trim(),
      debit: Number(amount.toFixed(2)),
      credit: 0,
      narration: `Staff advance disbursed to ${input.employeeName} (${input.advanceNumber})`,
    },
    {
      accountId: input.bankAccountId.trim(),
      debit: 0,
      credit: Number(amount.toFixed(2)),
      narration: `Disbursement via ${input.paymentMode} for advance ${input.advanceNumber} ${input.referenceNo ? `(Ref: ${input.referenceNo})` : ''}`,
    },
  ];

  return {
    eventId,
    accountingDate: input.disbursementDate || new Date().toISOString().slice(0, 10),
    amount: Number(amount.toFixed(2)),
    lines,
  };
}

/**
 * Builds the Advance Expense Settlement Journal Voucher.
 */
export function buildAdvanceSettlementEntry(
  input: AdvanceSettlementInput
): {
  eventId: string;
  accountingDate: string;
  amount: number;
  lines?: AccountingJournalLine[];
  error?: string;
} {
  const eventId = `adv_settle_${createHash('sha256').update(String(input.settlementId)).digest('hex').slice(0, 32)}`;
  const amount = Number(input.settledAmount);

  if (!input.settlementId || !input.branchId || !Number.isFinite(amount) || amount <= 0) {
    return { eventId, accountingDate: '', amount: 0, error: 'Settlement requires settlement ID, branch, and positive amount.' };
  }

  if (!input.expenseAccountId?.trim() || !input.advanceReceivableAccountId?.trim()) {
    return { eventId, accountingDate: '', amount, error: 'Both Expense account and Advance Receivable account are required.' };
  }

  const lines: AccountingJournalLine[] = [
    {
      accountId: input.expenseAccountId.trim(),
      debit: Number(amount.toFixed(2)),
      credit: 0,
      narration: `Expense adjustment against advance ${input.advanceNumber} by ${input.employeeName} ${input.billReference ? `(Bill: ${input.billReference})` : ''}`,
    },
    {
      accountId: input.advanceReceivableAccountId.trim(),
      debit: 0,
      credit: Number(amount.toFixed(2)),
      narration: `Advance recovery/settlement for ${input.employeeName} (${input.advanceNumber})`,
    },
  ];

  return {
    eventId,
    accountingDate: input.settlementDate || new Date().toISOString().slice(0, 10),
    amount: Number(amount.toFixed(2)),
    lines,
  };
}

