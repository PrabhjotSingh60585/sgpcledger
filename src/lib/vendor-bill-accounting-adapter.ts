/**
 * SGPC Ledger - Vendor Bill & Payment Accounting Adapter
 * 
 * Implements two-stage institutional accrual accounting:
 * Stage 1 (Bill Recognition / Accrual upon Approval):
 *   Debit: Operating Expense or Fixed Asset Head
 *   Credit: Vendor Payable Liability Account
 * 
 * Stage 2 (Settlement / Bill Payment):
 *   Debit: Vendor Payable Liability Account
 *   Credit: Bank Account or Cash
 * 
 * Note: Purchase Orders remain commitment records and do NOT generate journal vouchers
 * until physical delivery / bill recognition occurs.
 */

import { createHash } from 'crypto';
import type { AccountingJournalLine } from '@/lib/accounting-integration';

export interface VendorBillAccountingInput {
  billId: string;
  billNumber: string;
  branchId: string;
  vendorId?: string;
  vendorName: string;
  billDate: string;
  dueDate?: string;
  amount: number;
  taxAmount?: number;
  tdsDeduction?: number;
  status: 'approved' | 'paid' | string;
  expenseAccountId: string;
  vendorPayableAccountId?: string;
  tdsPayableAccountId?: string;
  narration?: string;
}

export interface VendorBillPaymentInput {
  paymentId: string;
  billId: string;
  branchId: string;
  paymentDate: string;
  amount: number;
  paymentMode: 'BANK' | 'CHEQUE' | 'RTGS' | 'NEFT' | 'CASH';
  bankAccountId: string;
  vendorPayableAccountId: string;
  referenceNo?: string;
  narration?: string;
}

/**
 * Builds the Stage 1 Accrual Journal Voucher for an Approved Vendor Bill.
 */
export function buildVendorBillAccrualEntry(
  bill: VendorBillAccountingInput,
  defaultPayableAccountId: string = 'vendor_payable_liability'
): {
  eventId: string;
  accountingDate: string;
  amount: number;
  lines?: AccountingJournalLine[];
  error?: string;
} {
  const eventId = `bill_accrual_${createHash('sha256').update(String(bill.billId)).digest('hex').slice(0, 32)}`;
  const amount = Number(bill.amount);
  const tds = Number(bill.tdsDeduction || 0);

  if (!bill.billId || !bill.branchId || bill.status.toLowerCase() !== 'approved') {
    return { eventId, accountingDate: '', amount: 0, error: 'Only an approved vendor bill can be accrued in the accounts.' };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return { eventId, accountingDate: '', amount: 0, error: 'Bill amount must be a positive number.' };
  }

  if (!bill.expenseAccountId?.trim()) {
    return { eventId, accountingDate: '', amount, error: 'Expense or Asset account mapping is required for bill accrual.' };
  }

  const payableAccountId = bill.vendorPayableAccountId?.trim() || defaultPayableAccountId;
  const netPayable = Number((amount - tds).toFixed(2));

  const lines: AccountingJournalLine[] = [
    {
      accountId: bill.expenseAccountId.trim(),
      debit: Number(amount.toFixed(2)),
      credit: 0,
      narration: `Vendor bill recognition: ${bill.vendorName} (Bill #${bill.billNumber})`,
    },
    {
      accountId: payableAccountId,
      debit: 0,
      credit: netPayable,
      narration: `Net payable to vendor: ${bill.vendorName}`,
    },
  ];

  if (tds > 0) {
    const tdsAccountId = bill.tdsPayableAccountId?.trim() || 'tds_payable_liability';
    lines.push({
      accountId: tdsAccountId,
      debit: 0,
      credit: Number(tds.toFixed(2)),
      narration: `TDS withheld on bill #${bill.billNumber} from ${bill.vendorName}`,
    });
  }

  return {
    eventId,
    accountingDate: bill.billDate || new Date().toISOString().slice(0, 10),
    amount: Number(amount.toFixed(2)),
    lines,
  };
}

/**
 * Builds the Stage 2 Settlement Journal Voucher for Vendor Bill Payment.
 */
export function buildVendorBillPaymentEntry(
  payment: VendorBillPaymentInput
): {
  eventId: string;
  accountingDate: string;
  amount: number;
  lines?: AccountingJournalLine[];
  error?: string;
} {
  const eventId = `bill_payment_${createHash('sha256').update(String(payment.paymentId)).digest('hex').slice(0, 32)}`;
  const amount = Number(payment.amount);

  if (!payment.paymentId || !payment.branchId || !Number.isFinite(amount) || amount <= 0) {
    return { eventId, accountingDate: '', amount: 0, error: 'Payment requires valid ID, branch and positive amount.' };
  }

  if (!payment.bankAccountId?.trim() || !payment.vendorPayableAccountId?.trim()) {
    return { eventId, accountingDate: '', amount, error: 'Both Bank/Cash account and Vendor Payable account are required.' };
  }

  const lines: AccountingJournalLine[] = [
    {
      accountId: payment.vendorPayableAccountId.trim(),
      debit: Number(amount.toFixed(2)),
      credit: 0,
      narration: `Vendor bill settlement for Bill #${payment.billId} ${payment.referenceNo ? `(Ref: ${payment.referenceNo})` : ''}`,
    },
    {
      accountId: payment.bankAccountId.trim(),
      debit: 0,
      credit: Number(amount.toFixed(2)),
      narration: `Bank/Cash disbursement via ${payment.paymentMode} for Bill #${payment.billId}`,
    },
  ];

  return {
    eventId,
    accountingDate: payment.paymentDate || new Date().toISOString().slice(0, 10),
    amount: Number(amount.toFixed(2)),
    lines,
  };
}

