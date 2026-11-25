/**
 * Shared receipt summary for Fee Counter and Cash in Hand.
 *
 * This is a read-only client preview. The Cash in Hand API independently
 * verifies authoritative Firestore student_receipts before creating custody
 * records. Do NOT create a receipt, journal or deposit from this function.
 */
export interface CounterReceipt {
  id?: string;
  branchId?: string;
  status?: string;
  mode?: string;
  paymentMode?: string;
  receiptDate?: string;
  transactionDate?: string;
  receivedOn?: string;
  amountPaid?: number;
  amount?: number;
}
export function summarizeFeeCounterReceipts<T extends CounterReceipt>(
  receipts: readonly T[],
  branchId: string,
  collectionDate: string
): {
  receipts: T[];
  cashReceipts: T[];
  onlineReceipts: T[];
  chequeReceipts: T[];
  cashAmount: number;
  onlineAmount: number;
  chequeAmount: number;
  totalAmount: number;
} {
  const deduped = new Map<string, T>();
  for (const [index, row] of (receipts || []).entries()) {
    if (!branchId || row.branchId !== branchId) continue;
    if ((row as any).isDeleted || (row as any).deleted || ['cancelled', 'deleted', 'void', 'reversed'].includes(String(row.status || '').toLowerCase())) continue;
    const date = String(row.receiptDate || row.transactionDate || row.receivedOn || '').slice(0, 10);
    if (date !== collectionDate) continue;
    // Same receipt id may arrive from more than one client-side subscription.
    deduped.set(String(row.id || `anonymous-${index}`), row);
  }
  const validReceipts = [...deduped.values()];
  const mode = (row: T) => String(row.mode || row.paymentMode || '').trim().toLowerCase();
  const cashReceipts = validReceipts.filter(row => mode(row) === 'cash');
  const onlineReceipts = validReceipts.filter(row =>
    ['upi', 'online', 'card', 'qr', 'neft', 'razorpay'].includes(mode(row))
  );
  const chequeReceipts = validReceipts.filter(row =>
    ['cheque', 'dd', 'bank'].includes(mode(row))
  );
  const amount = (rows: T[]) => rows.reduce((sum, row) =>
    sum + (Number(row.amountPaid || row.amount || 0) || 0), 0);
  const cashAmount = amount(cashReceipts);
  const onlineAmount = amount(onlineReceipts);
  const chequeAmount = amount(chequeReceipts);
  return {
    receipts: validReceipts, cashReceipts, onlineReceipts, chequeReceipts,
    cashAmount, onlineAmount, chequeAmount,
    totalAmount: cashAmount + onlineAmount + chequeAmount,
  };
}
