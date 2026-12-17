/** Shared Report Designer PDF/Excel zero-balance filter. Keep behavior identical across exports. */
export function isZeroBalanceRow(row: Record<string, unknown>): boolean {
  const balanceKeys = Object.keys(row).filter((key) => /balance|outstanding|availablefunds|closingfunds/i.test(key.replace(/[ _-]/g, '')));
  if (balanceKeys.length === 0) return false;
  return balanceKeys.every((key) => {
    const value = row[key];
    if (value === null || value === undefined || value === '') return true;
    const numeric = typeof value === 'number' ? value : Number(String(value).replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, ''));
    return Number.isFinite(numeric) && numeric === 0;
  });
}
