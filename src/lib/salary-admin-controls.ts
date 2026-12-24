/**
 * SGPC Ledger — Admin Salary Desk P0 financial safety & role-tab controls.
 *
 * Framework-free for direct node:test verification.
 */

export interface ScopedSalaryRow {
  id: string;
  branchId?: string | null;
  month?: number | string | null;
  year?: number | string | null;
  netSalary?: number | null;
  grossSalary?: number | null;
  status?: string | null;
}

export function resolveSafeNetSalary(row: { netSalary?: unknown; grossSalary?: unknown }): number {
  const raw = row.netSalary;
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, raw);
  const parsed = Number(raw);
  if (raw !== undefined && raw !== null && raw !== '' && Number.isFinite(parsed)) {
    return Math.max(0, parsed);
  }
  return 0;
}

export function validateScopedBulkApproval(rows: ScopedSalaryRow[]): {
  ok: boolean;
  error?: string;
  branchId?: string;
  month?: number;
  year?: number;
  ids: string[];
} {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: 'Select at least one submitted salary record.', ids: [] };
  }
  const branches = new Set(rows.map((r) => String(r.branchId || '').trim()).filter(Boolean));
  const months = new Set(rows.map((r) => Number(r.month)).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12));
  const years = new Set(rows.map((r) => Number(r.year)).filter((y) => Number.isInteger(y) && y >= 2000));

  if (branches.size !== 1) {
    return {
      ok: false,
      error: 'Batch approval requires filtering to one single institution/branch.',
      ids: [],
    };
  }
  if (months.size !== 1 || years.size !== 1) {
    return {
      ok: false,
      error: 'Batch approval requires filtering to one single payroll month and year.',
      ids: [],
    };
  }
  return {
    ok: true,
    branchId: [...branches][0],
    month: [...months][0],
    year: [...years][0],
    ids: rows.map((r) => r.id),
  };
}

export function buildSalaryHoldPatch(reason: string): { pendingReason: string; isHeld: true } {
  return {
    pendingReason: String(reason || '').trim(),
    isHeld: true,
  };
}

export function validateSettlementPrerequisites(params: {
  branchId: string | null | undefined;
  month: number;
  year: number;
  bankAccountId: string | null | undefined;
  payableAccountId: string | null | undefined;
  verifiedCount: number;
}): { ok: boolean; error?: string } {
  const b = String(params.branchId || '').trim();
  if (!b || b === 'main') {
    return { ok: false, error: 'Select a specific valid institution branch before posting disbursement.' };
  }
  if (!Number.isInteger(params.month) || params.month < 1 || params.month > 12 || !Number.isInteger(params.year) || params.year < 2000) {
    return { ok: false, error: 'Select a valid payroll month and year.' };
  }
  if (!params.bankAccountId || !params.payableAccountId) {
    return { ok: false, error: 'Configure valid Bank and Salary Payable ledger accounts in Chart of Accounts before posting.' };
  }
  if (params.verifiedCount <= 0) {
    return { ok: false, error: 'Only independently verified bank transfers can be posted.' };
  }
  return { ok: true };
}
