/**
 * Live ERP App Data Context & Local Q&A Engine for SGPC Ledger Assistant.
 * Uses only already-loaded, permission-filtered collections from `useData()`.
 * Strictly read-only and never exposes sensitive PII (emails, PAN, bank account numbers).
 */

export interface AppDataSnapshotInput {
  portal?: string | null;
  branchId?: string | null;
  branches?: unknown[];
  employees?: unknown[];
  students?: unknown[];
  feeReceipts?: unknown[];
  salaries?: unknown[];
  expenses?: unknown[];
  advances?: unknown[];
  budgets?: unknown[];
  grants?: unknown[];
  inventoryItems?: unknown[];
  vehicles?: unknown[];
  leaves?: unknown[];
  vouchers?: unknown[];
}

export interface AppDataSummary {
  portal: string;
  scopeLabel: string;
  branchesCount: number;
  staffCount: number;
  studentsCount: number;
  activeStudentsCount: number;
  feeReceiptsCount: number;
  feeCollectedTotal: number;
  salariesCount: number;
  salaryTotal: number;
  expensesCount: number;
  expensesTotal: number;
  pendingExpensesCount: number;
  advancesCount: number;
  advancesTotal: number;
  pendingAdvancesCount: number;
  budgetsCount: number;
  grantsCount: number;
  inventoryCount: number;
  vehiclesCount: number;
  leavesCount: number;
  pendingLeavesCount: number;
  vouchersCount: number;
}

function asArray(val: unknown): Record<string, unknown>[] {
  return Array.isArray(val) ? (val as Record<string, unknown>[]) : [];
}

function num(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function isPendingStatus(row: Record<string, unknown>): boolean {
  const s = String(row.status || row.approvalStatus || '').toLowerCase();
  return s === 'pending' || s === 'submitted' || s === 'in_review' || s === 'under_review';
}

export function buildAppDataSummary(input: AppDataSnapshotInput): AppDataSummary {
  const branches = asArray(input.branches);
  const employees = asArray(input.employees);
  const students = asArray(input.students);
  const feeReceipts = asArray(input.feeReceipts);
  const salaries = asArray(input.salaries);
  const expenses = asArray(input.expenses);
  const advances = asArray(input.advances);
  const budgets = asArray(input.budgets);
  const grants = asArray(input.grants);
  const inventory = asArray(input.inventoryItems);
  const vehicles = asArray(input.vehicles);
  const leaves = asArray(input.leaves);
  const vouchers = asArray(input.vouchers);

  const activeStudentsCount = students.filter((s) => {
    const st = String(s.status || 'active').toLowerCase();
    return st === 'active' || st === 'enrolled' || st === 'studying';
  }).length;

  const feeCollectedTotal = feeReceipts.reduce(
    (sum, r) => sum + num(r.amountPaid ?? r.netAmount ?? r.amount ?? r.totalAmount),
    0
  );
  const salaryTotal = salaries.reduce(
    (sum, s) => sum + num(s.netSalary ?? s.grossSalary ?? s.amount),
    0
  );
  const expensesTotal = expenses.reduce((sum, e) => sum + num(e.amount ?? e.totalAmount), 0);
  const pendingExpensesCount = expenses.filter(isPendingStatus).length;

  const advancesTotal = advances.reduce((sum, a) => sum + num(a.amount ?? a.requestedAmount), 0);
  const pendingAdvancesCount = advances.filter(isPendingStatus).length;
  const pendingLeavesCount = leaves.filter(isPendingStatus).length;

  const portal = String(input.portal || 'user').toLowerCase().trim();
  const branchId = String(input.branchId || '').trim();

  return {
    portal,
    scopeLabel: branchId ? `Branch ${branchId}` : 'Active Portal Scope',
    branchesCount: branches.length,
    staffCount: employees.length,
    studentsCount: students.length,
    activeStudentsCount,
    feeReceiptsCount: feeReceipts.length,
    feeCollectedTotal,
    salariesCount: salaries.length,
    salaryTotal,
    expensesCount: expenses.length,
    expensesTotal,
    pendingExpensesCount,
    advancesCount: advances.length,
    advancesTotal,
    pendingAdvancesCount,
    budgetsCount: budgets.length,
    grantsCount: grants.length,
    inventoryCount: inventory.length,
    vehiclesCount: vehicles.length,
    leavesCount: leaves.length,
    pendingLeavesCount,
    vouchersCount: vouchers.length,
  };
}

/** Formats a compact, privacy-safe summary for Vercel AI Gateway system context. */
export function buildGatewayAppDataContext(summary: AppDataSummary): string {
  return [
    `Scope: ${summary.scopeLabel} (portal=${summary.portal})`,
    `Branches: ${summary.branchesCount}`,
    `Staff/Employees: ${summary.staffCount}`,
    `Students: ${summary.studentsCount} (active: ${summary.activeStudentsCount})`,
    `Fee Receipts: ${summary.feeReceiptsCount} (${formatInr(summary.feeCollectedTotal)})`,
    `Salaries: ${summary.salariesCount} (${formatInr(summary.salaryTotal)})`,
    `Expenses/Bills: ${summary.expensesCount} (${formatInr(summary.expensesTotal)}, pending: ${summary.pendingExpensesCount})`,
    `Advances: ${summary.advancesCount} (${formatInr(summary.advancesTotal)}, pending: ${summary.pendingAdvancesCount})`,
    `Vouchers: ${summary.vouchersCount}`,
    `Budgets: ${summary.budgetsCount}, Grants: ${summary.grantsCount}`,
    `Inventory Items: ${summary.inventoryCount}, Vehicles: ${summary.vehiclesCount}`,
    `Leaves: ${summary.leavesCount} (pending: ${summary.pendingLeavesCount})`,
  ].join(' | ');
}

/**
 * Answers common live app-data questions deterministically from the loaded ERP snapshot
 * (works instantly offline or even if AI Gateway is temporarily unavailable).
 */
export function answerAppDataQuestion(prompt: string, summary: AppDataSummary): string | null {
  const q = String(prompt || '').toLowerCase().trim();
  if (!q) return null;

  // Guard: only treat clearly informational/question prompts as data Q&A
  const isQuestion =
    /\b(how many|total|count|summary|overview|status|stats|statistics|what is|tell me|give me|number of|pending)\b/i.test(q) ||
    q.endsWith('?');
  if (!isQuestion) return null;

  if (/\b(summary|overview|stats|statistics|everything|all data|app data|snapshot)\b/i.test(q)) {
    return [
      `Live ERP Snapshot (${summary.scopeLabel}):`,
      `• Staff: ${summary.staffCount} | Students: ${summary.studentsCount} (${summary.activeStudentsCount} active) | Branches: ${summary.branchesCount}`,
      `• Fees collected: ${formatInr(summary.feeCollectedTotal)} (${summary.feeReceiptsCount} receipts)`,
      `• Salaries: ${formatInr(summary.salaryTotal)} (${summary.salariesCount} records)`,
      `• Expenses/Bills: ${formatInr(summary.expensesTotal)} (${summary.pendingExpensesCount} pending)`,
      `• Advances: ${formatInr(summary.advancesTotal)} (${summary.pendingAdvancesCount} pending)`,
      `• Vouchers: ${summary.vouchersCount} | Inventory: ${summary.inventoryCount} | Fleet: ${summary.vehiclesCount} | Pending Leaves: ${summary.pendingLeavesCount}`,
    ].join('\n');
  }

  if (/\bstudent/i.test(q)) {
    return `There are ${summary.studentsCount} student records in your current scope (${summary.activeStudentsCount} active).`;
  }
  if (/\b(staff|employee|teacher)/i.test(q)) {
    return `There are ${summary.staffCount} staff/employee records loaded in your current scope.`;
  }
  if (/\b(branch|school|institution)/i.test(q)) {
    return `There are ${summary.branchesCount} institution/branch records in your current scope.`;
  }
  if (/\b(fee|receipt|collection)/i.test(q)) {
    return `Fee summary: ${summary.feeReceiptsCount} receipts loaded totaling ${formatInr(summary.feeCollectedTotal)}.`;
  }
  if (/\b(salary|payroll)/i.test(q)) {
    return `Salary summary: ${summary.salariesCount} records loaded totaling ${formatInr(summary.salaryTotal)}.`;
  }
  if (/\b(expense|bill|purchase)/i.test(q)) {
    return `Expenses & Bills: ${summary.expensesCount} records totaling ${formatInr(summary.expensesTotal)} (${summary.pendingExpensesCount} pending approval/review).`;
  }
  if (/\badvance/i.test(q)) {
    return `Advances: ${summary.advancesCount} records totaling ${formatInr(summary.advancesTotal)} (${summary.pendingAdvancesCount} pending).`;
  }
  if (/\bleave/i.test(q)) {
    return `Leaves: ${summary.leavesCount} records loaded (${summary.pendingLeavesCount} pending).`;
  }
  if (/\b(vehicle|bus|fleet|transport)/i.test(q)) {
    return `Transport & Fleet: ${summary.vehiclesCount} vehicle records loaded in your current scope.`;
  }
  if (/\b(inventory|stock|asset)/i.test(q)) {
    return `Inventory: ${summary.inventoryCount} item records loaded in your current scope.`;
  }
  if (/\bbudget/i.test(q)) {
    return `Budgets: ${summary.budgetsCount} budget records loaded in your current scope.`;
  }
  if (/\bgrant/i.test(q)) {
    return `Grants: ${summary.grantsCount} grant records loaded in your current scope.`;
  }
  if (/\bvoucher/i.test(q)) {
    return `Accounting Vouchers: ${summary.vouchersCount} voucher records loaded in your current scope.`;
  }

  return null;
}
