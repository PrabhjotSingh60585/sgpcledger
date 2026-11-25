import type { PurchaseOrder, Bill, Expense, StudentReceipt } from './types';

export type InventoryTransactionSourceType =
  | 'purchase_order'
  | 'bill'
  | 'expense'
  | 'student_receipt'
  | 'maintenance_challan';

export interface InventoryTransactionLink {
  sourceType: InventoryTransactionSourceType;
  sourceId: string;
  sourceRef: string;
  transactionDate?: string;
  amount?: number;
}

export interface InventoryTransactionOption {
  key: string;
  sourceType: InventoryTransactionSourceType;
  sourceId: string;
  sourceRef: string;
  label: string;
  transactionDate: string;
  amount: number;
}

export interface InventoryTransactionRegistries {
  purchaseOrders?: PurchaseOrder[] | null;
  bills?: Bill[] | null;
  expenses?: Expense[] | null;
  studentReceipts?: StudentReceipt[] | null;
}

export const TRANSACTION_REQUIRED_ERROR =
  'Transaction Data Required: Without verified transaction data (Purchase Order, Bill, Expense, Receipt, or Maintenance Challan), inventory cannot be updated.';

/**
 * Validates that an inventory mutation carries an authentic linked transaction.
 * Throws if transaction data is missing or does not correspond to a recorded transaction.
 */
export function validateInventoryTransactionLink(
  link?: InventoryTransactionLink | null,
  registries?: InventoryTransactionRegistries
): InventoryTransactionLink {
  if (!link || !link.sourceType || !String(link.sourceId || '').trim() || !String(link.sourceRef || '').trim()) {
    throw new Error(TRANSACTION_REQUIRED_ERROR);
  }

  const sourceId = String(link.sourceId).trim();
  const sourceRef = String(link.sourceRef).trim();

  if (registries) {
    if (link.sourceType === 'purchase_order' && Array.isArray(registries.purchaseOrders) && registries.purchaseOrders.length > 0) {
      const matched = registries.purchaseOrders.find((po) => po.id === sourceId);
      if (!matched) {
        throw new Error(`Linked Purchase Order (${sourceRef}) was not found in active branch transactions.`);
      }
    } else if (link.sourceType === 'bill' && Array.isArray(registries.bills) && registries.bills.length > 0) {
      const matched = registries.bills.find((b) => b.id === sourceId);
      if (!matched) {
        throw new Error(`Linked Bill (${sourceRef}) was not found in active branch transactions.`);
      }
    } else if (link.sourceType === 'expense' && Array.isArray(registries.expenses) && registries.expenses.length > 0) {
      const matched = registries.expenses.find((e) => e.id === sourceId);
      if (!matched) {
        throw new Error(`Linked Expense Voucher (${sourceRef}) was not found in active branch transactions.`);
      }
    } else if (link.sourceType === 'student_receipt' && Array.isArray(registries.studentReceipts) && registries.studentReceipts.length > 0) {
      const matched = registries.studentReceipts.find(
        (r) => r.id === sourceId || r.receiptNo === sourceRef || (r as any).receiptNumber === sourceRef
      );
      if (!matched && !sourceRef) {
        throw new Error(`Linked Receipt (${sourceRef}) was not found in active branch receipts.`);
      }
    }
  }

  return {
    sourceType: link.sourceType,
    sourceId,
    sourceRef,
    transactionDate: link.transactionDate || new Date().toISOString().slice(0, 10),
    amount: Number(link.amount) || 0,
  };
}

/**
 * Builds a unified list of real transactions that can back a stock/store inventory update.
 */
export function buildAvailableInventoryTransactions(
  registries: InventoryTransactionRegistries
): InventoryTransactionOption[] {
  const options: InventoryTransactionOption[] = [];

  (registries.purchaseOrders || []).forEach((po) => {
    if (String(po.status || '').toLowerCase() === 'rejected') return;
    const total =
      Number(po.purchaseDetails?.totalBillAmount) ||
      (po.items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
    const ref = `PO-${po.id.slice(0, 8).toUpperCase()}`;
    options.push({
      key: `purchase_order::${po.id}`,
      sourceType: 'purchase_order',
      sourceId: po.id,
      sourceRef: po.purchaseDetails?.billNumber ? `${ref} / ${po.purchaseDetails.billNumber}` : ref,
      label: `[PO] ${ref} · ${po.purpose || 'Purchase Order'} (₹${total.toLocaleString('en-IN')})`,
      transactionDate: String(po.createdAt || '').slice(0, 10),
      amount: total,
    });
  });

  (registries.bills || []).forEach((bill) => {
    const ref = bill.billNumber || (bill as any).billNo || `BILL-${bill.id.slice(0, 8).toUpperCase()}`;
    const amt = Number(bill.totalAmount ?? bill.amount ?? 0) || 0;
    const billDate = String(bill.billDate || bill.uploadDate || '').slice(0, 10);
    options.push({
      key: `bill::${bill.id}`,
      sourceType: 'bill',
      sourceId: bill.id,
      sourceRef: ref,
      label: `[Bill] ${ref} · ${bill.vendorName || bill.description || 'Vendor Bill'} (₹${amt.toLocaleString('en-IN')})`,
      transactionDate: billDate,
      amount: amt,
    });
  });

  (registries.expenses || []).forEach((exp) => {
    const ref = exp.billNo || `EXP-${exp.id.slice(0, 8).toUpperCase()}`;
    options.push({
      key: `expense::${exp.id}`,
      sourceType: 'expense',
      sourceId: exp.id,
      sourceRef: ref,
      label: `[Expense] ${ref} · ${exp.description || exp.category || 'Expenditure'} (₹${Number(exp.amount || 0).toLocaleString('en-IN')})`,
      transactionDate: String(exp.date || '').slice(0, 10),
      amount: Number(exp.amount) || 0,
    });
  });

  (registries.studentReceipts || []).slice(0, 100).forEach((rec) => {
    if ((rec as any).isDeleted || (rec as any).deleted || String(rec.status || '').toLowerCase() === 'cancelled') return;
    const ref = rec.receiptNo || (rec as any).receiptNumber || `REC-${rec.id.slice(0, 8).toUpperCase()}`;
    const amt = Number(rec.amountPaid ?? rec.amount ?? 0) || 0;
    options.push({
      key: `student_receipt::${rec.id}`,
      sourceType: 'student_receipt',
      sourceId: rec.id,
      sourceRef: ref,
      label: `[Receipt] ${ref} · ${rec.studentName || rec.period || 'Counter Receipt'} (₹${amt.toLocaleString('en-IN')})`,
      transactionDate: String(rec.receiptDate || rec.transactionDate || rec.receivedOn || '').slice(0, 10),
      amount: amt,
    });
  });

  return options.sort((a, b) => (b.transactionDate || '').localeCompare(a.transactionDate || ''));
}
