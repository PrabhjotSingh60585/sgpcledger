export type ValidatedFeeAllocation = {
  headId: string;
  headName: string;
  dueAmount: number;
  paidAmount: number;
};

/** Validate existing allocations without inventing heads or reallocating money. */
export function validateFeeAllocations(value: unknown, amount: number): ValidatedFeeAllocation[] {
  const totalPaise = Math.round(amount * 100);
  if (!Number.isFinite(amount) || !Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    throw new Error('A positive, finite payment amount is required.');
  }
  if (!Array.isArray(value) || !value.length) {
    throw new Error('Fee-head allocation is missing. Resolve the payment allocation before confirmation.');
  }
  const heads = new Set<string>();
  let allocatedPaise = 0;
  const items = value.map(item => {
    if (!item || typeof item.headId !== 'string' || !item.headId.trim() ||
        typeof item.headName !== 'string' || !item.headName.trim() || heads.has(item.headId) ||
        typeof item.paidAmount !== 'number' || !Number.isFinite(item.paidAmount) || item.paidAmount < 0 ||
        typeof item.dueAmount !== 'number' || !Number.isFinite(item.dueAmount) || item.dueAmount < 0) {
      throw new Error('Fee allocations require unique head IDs and finite nonnegative amounts.');
    }
    const paise = Math.round(item.paidAmount * 100);
    if (!Number.isSafeInteger(paise) || paise > Math.round(item.dueAmount * 100)) {
      throw new Error('Fee allocation exceeds its approved head balance.');
    }
    allocatedPaise += paise;
    heads.add(item.headId);
    return { headId: item.headId, headName: item.headName, dueAmount: item.dueAmount, paidAmount: item.paidAmount };
  });
  if (!Number.isSafeInteger(allocatedPaise) || allocatedPaise !== totalPaise) {
    throw new Error('Fee-head allocations must equal the bank payment amount.');
  }
  return items;
}
