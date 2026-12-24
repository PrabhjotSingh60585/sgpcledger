/**
 * SGPC Ledger — Accounting Management 2.0 (Phase P2)
 * Unified Module Source-Event Adapters
 *
 * Produces deterministic, idempotent `AccountingSourceEvent` payloads for:
 * - Expense Booking (`expense_booking`)
 * - Restricted Grant Receipt (`grant_receipt`)
 * - Purchase Settlement (`purchase_payment`, preventing double expense recognition)
 * - Advance Disbursement (`advance_disbursement`, asset receivable, never expense)
 *
 * All outputs feed into `POST /api/accounting/post` (no second journal).
 */

import type { AccountingSourceEvent } from '@/lib/accounting-integration';
import { toPaise, fromPaise } from './finance-integrity-v5';

function makeEventId(sourceModule: string, branchId: string, sourceRecordId: string): string {
  const clean = (s: string) => String(s || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${clean(sourceModule)}__${clean(branchId)}__${clean(sourceRecordId)}`;
}

function normalizePositiveRupees(amount: number, label: string): number {
  const paise = toPaise(amount);
  if (!Number.isFinite(paise) || paise <= 0) {
    throw new Error(`${label} must be a positive INR amount.`);
  }
  return fromPaise(paise);
}

export function buildExpenseBookingEvent(input: {
  expenseId: string;
  branchId: string;
  accountingDate: string;
  amount: number;
  expenseAccountId: string;
  creditAccountId: string;
  narration?: string;
  requiredApprovals?: string[];
  completedApprovals?: string[];
}): AccountingSourceEvent {
  const amt = normalizePositiveRupees(input.amount, 'Expense amount');
  const eventId = makeEventId('expense_booking', input.branchId, input.expenseId);
  return {
    id: eventId,
    eventId,
    sourceModule: 'expense_booking',
    sourceRecordId: input.expenseId,
    branchId: input.branchId,
    accountingDate: input.accountingDate,
    currency: 'INR',
    narration: input.narration || `Expense booking ${input.expenseId}`,
    status: 'approved',
    amount: amt,
    requiredApprovals: input.requiredApprovals,
    completedApprovals: input.completedApprovals,
    lines: [
      { accountId: input.expenseAccountId, debit: amt, credit: 0, narration: input.narration },
      { accountId: input.creditAccountId, debit: 0, credit: amt, narration: input.narration },
    ],
  };
}

export function buildGrantReceiptEvent(input: {
  grantId: string;
  branchId: string;
  accountingDate: string;
  amount: number;
  bankAccountId: string;
  restrictedGrantAccountId: string;
  purpose: string;
  narration?: string;
}): AccountingSourceEvent {
  const amt = normalizePositiveRupees(input.amount, 'Grant receipt amount');
  const eventId = makeEventId('grant_receipt', input.branchId, input.grantId);
  return {
    id: eventId,
    eventId,
    sourceModule: 'grant_receipt',
    sourceRecordId: input.grantId,
    branchId: input.branchId,
    accountingDate: input.accountingDate,
    currency: 'INR',
    narration: input.narration || `Restricted grant (${input.purpose}): ${input.grantId}`,
    status: 'approved',
    amount: amt,
    lines: [
      { accountId: input.bankAccountId, debit: amt, credit: 0, narration: `Grant received: ${input.purpose}` },
      { accountId: input.restrictedGrantAccountId, debit: 0, credit: amt, narration: `Restricted fund: ${input.purpose}` },
    ],
  };
}

export function buildPurchasePaymentEvent(input: {
  paymentId: string;
  branchId: string;
  accountingDate: string;
  amount: number;
  bankAccountId: string;
  vendorPayableOrAssetAccountId: string;
  alreadyAccruedOnInvoice: boolean;
  narration?: string;
  requiredApprovals?: string[];
  completedApprovals?: string[];
}): AccountingSourceEvent {
  if (!input.alreadyAccruedOnInvoice && !input.vendorPayableOrAssetAccountId) {
    throw new Error('Purchase payment requires a valid vendor payable or asset accountId.');
  }
  const amt = normalizePositiveRupees(input.amount, 'Purchase payment amount');
  const eventId = makeEventId('purchase_payment', input.branchId, input.paymentId);
  return {
    id: eventId,
    eventId,
    sourceModule: 'purchase_payment',
    sourceRecordId: input.paymentId,
    branchId: input.branchId,
    accountingDate: input.accountingDate,
    currency: 'INR',
    narration: input.narration || `Purchase settlement ${input.paymentId}`,
    status: 'approved',
    amount: amt,
    requiredApprovals: input.requiredApprovals,
    completedApprovals: input.completedApprovals,
    lines: [
      {
        accountId: input.vendorPayableOrAssetAccountId,
        debit: amt,
        credit: 0,
        narration: input.alreadyAccruedOnInvoice ? 'Settle accrued vendor payable' : 'Direct purchase asset/expense',
      },
      { accountId: input.bankAccountId, debit: 0, credit: amt, narration: input.narration },
    ],
  };
}

export function buildAdvanceDisbursementEvent(input: {
  advanceId: string;
  branchId: string;
  accountingDate: string;
  amount: number;
  advanceReceivableAccountId: string;
  bankOrCashAccountId: string;
  employeeName: string;
  narration?: string;
}): AccountingSourceEvent {
  const amt = normalizePositiveRupees(input.amount, 'Advance disbursement amount');
  const eventId = makeEventId('advance_disbursement', input.branchId, input.advanceId);
  return {
    id: eventId,
    eventId,
    sourceModule: 'advance_disbursement',
    sourceRecordId: input.advanceId,
    branchId: input.branchId,
    accountingDate: input.accountingDate,
    currency: 'INR',
    narration: input.narration || `Advance receivable disbursed to ${input.employeeName}`,
    status: 'approved',
    amount: amt,
    lines: [
      {
        accountId: input.advanceReceivableAccountId,
        debit: amt,
        credit: 0,
        narration: `Staff advance asset (${input.employeeName})`,
      },
      {
        accountId: input.bankOrCashAccountId,
        debit: 0,
        credit: amt,
        narration: `Bank/cash paid for advance ${input.advanceId}`,
      },
    ],
  };
}
