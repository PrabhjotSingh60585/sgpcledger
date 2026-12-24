/**
 * SGPC Ledger — Admin Bill Management 2.0 financial safety & policy controls.
 *
 * Framework-free for direct node:test verification.
 */

export const EXECUTIVE_APPROVAL_THRESHOLD_INR = 5000;
export const COMPETITIVE_QUOTATION_THRESHOLD_INR = 25000;

export function resolveThresholdEvaluationAmount(po: {
  items?: Array<{ estimatedAmount?: number | null }>;
  purchaseDetails?: { totalBillAmount?: number | null; items?: Array<{ quantity?: number | null; rate?: number | null }> } | null;
  branchTaxDetails?: { totalBillAmount?: number | null; netPayableAmount?: number | null } | null;
}): number {
  const estimatedTotal = (po.items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
  const taxGross = Number(po.branchTaxDetails?.totalBillAmount ?? po.purchaseDetails?.totalBillAmount ?? 0);
  const qtyRateTotal = (po.purchaseDetails?.items || []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.rate) || 0),
    0
  );
  return Math.max(
    Number.isFinite(estimatedTotal) ? estimatedTotal : 0,
    Number.isFinite(taxGross) ? taxGross : 0,
    Number.isFinite(qtyRateTotal) ? qtyRateTotal : 0
  );
}

export function requiresFullExecutiveApproval(amount: number): boolean {
  return Number.isFinite(amount) && amount >= EXECUTIVE_APPROVAL_THRESHOLD_INR;
}

export function requiresCompetitiveQuotations(amount: number): boolean {
  return Number.isFinite(amount) && amount > COMPETITIVE_QUOTATION_THRESHOLD_INR;
}

export function resolveCanonicalPayableAmount(po: {
  branchTaxDetails?: { netPayableAmount?: number | null; totalBillAmount?: number | null } | null;
  purchaseDetails?: { totalBillAmount?: number | null; items?: Array<{ quantity?: number | null; rate?: number | null }> } | null;
  items?: Array<{ estimatedAmount?: number | null }>;
}): number {
  const net = Number(po.branchTaxDetails?.netPayableAmount);
  if (po.branchTaxDetails?.netPayableAmount !== undefined && po.branchTaxDetails?.netPayableAmount !== null && Number.isFinite(net) && net >= 0) {
    return Math.round(net * 100) / 100;
  }
  const billTotal = Number(po.branchTaxDetails?.totalBillAmount ?? po.purchaseDetails?.totalBillAmount);
  if (Number.isFinite(billTotal) && billTotal > 0) {
    return Math.round(billTotal * 100) / 100;
  }
  const qtyRateTotal = (po.purchaseDetails?.items || []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.rate) || 0),
    0
  );
  if (Number.isFinite(qtyRateTotal) && qtyRateTotal > 0) {
    return Math.round(qtyRateTotal * 100) / 100;
  }
  return 0;
}

export function validatePoSettlementInput(params: {
  branchId: string | null | undefined;
  mode: 'Cash' | 'Bank' | 'Cheque';
  bankAccountId?: string | null;
  transactionRef?: string | null;
  payableAmount: number;
}): { ok: boolean; error?: string; evidenceType?: 'cash_custody' | 'utr_confirmed' | 'cheque_issued' } {
  const b = String(params.branchId || '').trim();
  if (!b || b === 'main') {
    return { ok: false, error: 'A valid institution branchId is required before settlement.' };
  }
  if (!Number.isFinite(params.payableAmount) || params.payableAmount <= 0) {
    return { ok: false, error: 'Canonical payable invoice amount must be greater than zero.' };
  }
  if (!String(params.transactionRef || '').trim()) {
    return { ok: false, error: 'A verified payment reference / cheque number is required.' };
  }
  if ((params.mode === 'Bank' || params.mode === 'Cheque') && !String(params.bankAccountId || '').trim()) {
    return { ok: false, error: 'Select a valid institutional bank account before posting payment.' };
  }
  return {
    ok: true,
    evidenceType:
      params.mode === 'Cheque' ? 'cheque_issued' : params.mode === 'Cash' ? 'cash_custody' : 'utr_confirmed',
  };
}
