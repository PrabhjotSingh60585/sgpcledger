import { addDays, addMonths, differenceInCalendarDays, endOfMonth, format, isValid, parseISO, startOfMonth, startOfYear } from 'date-fns';
import type { useData } from '@/context/data-context';
import { getFinancialYearBounds } from '@/context/financial-year-context';
import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { findSlideById } from '@/lib/central-permission-registry';
import { SGPC_GATEWAY_COMMANDS, isCommandAuthorizedForPortal } from '@/lib/desktop-command-registry';
import { checkGranularPermission } from '@/lib/granular-permissions';
import { hasPermission } from '@/lib/permission-presets';
import { resolvePortalId } from '@/lib/portal-registry';
import { safeParseDate } from '@/lib/safe-date';

type BranchData = ReturnType<typeof useData>;
export type BranchDashboardAccess = BranchData['permissionSettingsStatus'];

const slides = {
  advances: { feature: 'advance', alias: 'advances', module: 'finance', sub: 'advances', duty: 'canManageAdvances', path: findSlideById('advances')?.primaryRoute },
  expenses: { feature: 'procurement', alias: 'expenses', module: 'procurement', sub: 'expenses', duty: 'canManageBills', path: findSlideById('procurement')?.features.find(({ id }) => id === 'expenses')?.route },
  purchaseOrders: { feature: 'procurement', alias: 'purchase_orders', module: 'procurement', sub: 'purchase_orders', duty: 'canAccessPurchaseWorkflow', path: findSlideById('procurement')?.primaryRoute },
  salaries: { feature: 'salary', alias: 'salary', module: 'salary', sub: 'ledger', duty: 'canManageSalary', path: findSlideById('salary')?.primaryRoute },
  studentReceipts: { feature: 'fee', alias: 'feeManagement', module: 'fees', sub: 'counter', duty: 'canManageFees', path: findSlideById('fee')?.primaryRoute },
  stockLedgerEntries: { feature: 'inventory', alias: 'inventory', module: 'inventory', sub: 'ledger', duty: 'canManageStock', path: findSlideById('inventory')?.primaryRoute },
  fiscalBudgets: { feature: 'budgets', alias: 'budget', module: 'finance', sub: 'budgets', duty: 'canManageBudgets', path: SGPC_GATEWAY_COMMANDS.find((command) => command.code === 'BP' && isCommandAuthorizedForPortal(command, 'branch'))?.path },
} as const;

export type BranchDashboardSlide = keyof typeof slides;
export const branchDashboardSlides = Object.keys(slides) as BranchDashboardSlide[];

export function getBranchDashboardSlidePath(data: BranchData, id: BranchDashboardSlide): string | undefined {
  const { currentUser, currentUserRole, currentUserProfile: profile, currentBranchId } = data;
  if (!currentUser || !profile || !currentBranchId || resolvePortalId(currentUserRole, profile.role) !== 'branch') return;
  if ((profile.id !== currentUser.uid && profile.uid !== currentUser.uid) || profile.status === 'suspended' || profile.status === 'deleted') return;

  const { feature, alias, module, sub, duty, path } = slides[id];
  const keys = [feature, alias];
  if (!path || keys.some((key) => data.enabledFeatures[key] === false || data.rolePermissions.branch?.[key] === false)) return;

  const userKeys = [currentUser.uid, profile.uid, profile.linkedEmployeeDocId, profile.employeeId];
  const denies = [...keys, ...keys.map((key) => `${key}__read`), `${module}.${sub}__read`];
  if (userKeys.some((key) => key && denies.some((permission) => data.userPermissionOverrides[key]?.[permission] === false))) return;

  const parentPath = id === 'expenses' ? slides.purchaseOrders.path : path;
  if (data.keyboardShortcuts.some((shortcut) => shortcut.disabled && (shortcut.path === path || shortcut.path === parentPath))) return;
  if (!hasPermission(duty, 'branch', profile.assignedDuties)) return;

  const branchKeys = [currentUser.uid, profile.uid, currentBranchId, profile.branchId, profile.branchCode, profile.email, currentUser.email];
  for (const key of branchKeys) {
    if (!key) continue;
    const boundary = data.branchPermissionBoundaries[key];
    if (!boundary) continue;
    const moduleBoundary = boundary[module] ?? boundary[feature] ?? boundary[alias];
    if (moduleBoundary && !checkGranularPermission({
      moduleId: module,
      subModuleId: sub,
      action: 'read',
      userRole: 'branch',
      branchBoundaries: { [module]: moduleBoundary },
    })) return;
  }

  const userModule = profile.granularPermissions?.[module] ?? profile.granularPermissions?.[feature] ?? profile.granularPermissions?.[alias];
  if (userModule?.[sub]?.read === false || (userModule && !Object.values(userModule).some((permission) => permission.read))) return;
  return path;
}

export type BranchDashboardPeriod = { start: string | null; end: string | null };

export function getBranchDashboardPeriod(preset: string, start: string, end: string): BranchDashboardPeriod | null {
  if (preset === 'all-time') return { start: null, end: null };
  return isCalendarDay(start) && isCalendarDay(end) && start <= end ? { start, end } : null;
}

function isCalendarDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000') && isValid(parseISO(value));
}

function dayKey(value: unknown): string | null {
  if (typeof value === 'string') {
    const raw = value.trim();
    if (/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(raw)) {
      if (!isCalendarDay(raw.slice(0, 10))) return null;
      if (raw.length === 10) return raw;
    }
  }
  const date = safeParseDate(value);
  return date ? format(date, 'yyyy-MM-dd') : null;
}

function overlaps(period: BranchDashboardPeriod, start: string, end = start) {
  return (!period.start || end >= period.start) && (!period.end || start <= period.end);
}

function belongsToBranch(row: { branchId?: string; userId?: string }, keys: Set<string>, userCollection: boolean) {
  // The nested collections have legacy rows stamped with only their owning user ID.
  // Top-level collections always need an explicit branch ID, even if the creator is local.
  const owner = String(row.branchId ?? '').trim() || (userCollection ? String(row.userId ?? '').trim() : undefined);
  return Boolean(owner && (keys.has(owner) || keys.has(owner.toLowerCase())));
}

export type PurchaseStage = 'draft' | 'inProgress' | 'approved' | 'completed' | 'returned' | 'other';

function purchaseStage(status: string): PurchaseStage {
  switch (status) {
    case 'Draft': return 'draft';
    case 'Approved by Branch':
    case 'Approved': return 'approved';
    case 'Paid':
    case 'Closed': return 'completed';
    case 'Rejected by Admin':
    case 'Rejected by Branch':
    case 'Returned for Correction': return 'returned';
    case 'Submitted':
    case 'With Branch Manager':
    case 'With Purchase Committee':
    case 'Pending Branch Tax Entry':
    case 'With Store':
    case 'Pending Final Branch Verification':
    case 'Pending Bill Review':
    case 'Awaiting Final Approval': return 'inProgress';
    default: return 'other';
  }
}

function monetaryValue(value: unknown) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

type DatedRow = { date: string };

function datedBranchRows<T extends { branchId?: string; userId?: string }>(
  rows: T[],
  branchKeys: Set<string>,
  period: BranchDashboardPeriod,
  getDate: (row: T) => unknown,
  userCollection = false,
) {
  return rows.flatMap((row) => {
    if (!belongsToBranch(row, branchKeys, userCollection)) return [];
    const date = dayKey(getDate(row));
    return date && overlaps(period, date) ? [{ row, date }] : [];
  });
}

function getBranchKeys(data: BranchData) {
  const branchKeys = resolveBranchKeys(data.currentBranchId, { branches: data.branches });
  const profile = data.currentUserProfile;
  for (const key of [profile?.branchId, profile?.branchCode, profile?.uid, data.currentUser?.uid]) {
    if (key) for (const alias of resolveBranchKeys(key)) branchKeys.add(alias);
  }
  for (const key of ['central', 'all', 'ALL', 'all_branches', 'ALL_BRANCHES']) branchKeys.delete(key);
  return branchKeys;
}

export function getBranchDashboardJournal(data: BranchData, period: BranchDashboardPeriod) {
  const canReadAdvances = getBranchDashboardSlidePath(data, 'advances');
  const canReadExpenses = getBranchDashboardSlidePath(data, 'expenses');
  const canReadPurchases = getBranchDashboardSlidePath(data, 'purchaseOrders');
  if (!canReadAdvances && !canReadExpenses) return null;

  const branchKeys = getBranchKeys(data);
  const advances = canReadAdvances ? datedBranchRows(data.advances, branchKeys, period, (row) => row.date, true).flatMap(({ row, date }) => {
    if (row.status !== 'Approved') return [];
    return [{ id: row.id, date, partyId: row.partyId, userId: row.userId, description: row.budget, amount: monetaryValue(row.approvedAmount ?? row.amount), type: row.type === 'manual_credit' ? 'credit' as const : 'advance' as const }];
  }) : [];
  const expenses = canReadExpenses ? datedBranchRows(data.expenses, branchKeys, period, (row) => row.date, true).flatMap(({ row, date }) => {
    if (row.poId && !canReadPurchases) return [];
    return [{ id: row.id, date, partyId: row.partyId, userId: row.userId, description: row.description, amount: monetaryValue(row.amount), type: 'expense' as const }];
  }) : [];
  return [...advances, ...expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
}

export function getBranchDashboardData(data: BranchData, period: BranchDashboardPeriod) {
  const cards = branchDashboardSlides.flatMap((id) => {
    const path = getBranchDashboardSlidePath(data, id);
    return path ? [{ id, path }] : [];
  });
  const permitted = new Set(cards.map(({ id }) => id));
  const branchKeys = getBranchKeys(data);

  function dated<T extends { branchId?: string; userId?: string }>(
    id: BranchDashboardSlide,
    rows: T[],
    getDate: (row: T) => unknown,
    userCollection = false,
  ) {
    return permitted.has(id) ? datedBranchRows(rows, branchKeys, period, getDate, userCollection) : [];
  }

  const advances = dated('advances', data.advances, (row) => row.date, true).filter(({ row }) => row.type !== 'manual_credit');
  const expenses = dated('expenses', data.expenses, (row) => row.date, true).filter(({ row }) => !row.poId);
  const purchaseOrders = dated('purchaseOrders', data.purchaseOrders, (row) => row.createdAt);
  const studentReceipts = dated('studentReceipts', data.studentReceipts, (row) => (
    dayKey(row.receiptDate) ?? dayKey(row.transactionDate) ?? dayKey(row.receivedOn)
  ));
  const stockLedgerEntries = dated('stockLedgerEntries', data.stockLedgerEntries, (row) => row.date, true);

  const salaries = permitted.has('salaries') ? data.salaries.filter((row) => {
    if (!belongsToBranch(row, branchKeys, false)) return false;
    const date = `${String(row.year)}-${String(row.month).padStart(2, '0')}-01`;
    return isCalendarDay(date) && overlaps(period, date, format(endOfMonth(parseISO(date)), 'yyyy-MM-dd'));
  }) : [];

  const budgets = permitted.has('fiscalBudgets') ? data.fiscalBudgets.filter((row) => {
    if (!belongsToBranch(row, branchKeys, false)) return false;
    const fiscalYear = String(row.fiscalYear ?? '').trim();
    const shortYear = /^(\d{4})-(\d{2})$/.exec(fiscalYear);
    const expandedYear = shortYear && (Number(shortYear[1]) + 1) % 100 === Number(shortYear[2])
      ? `${shortYear[1]}-${Number(shortYear[1]) + 1}`
      : fiscalYear;
    const bounds = getFinancialYearBounds(expandedYear);
    return bounds && overlaps(period, bounds.start, bounds.end);
  }) : [];

  // Separate recorded fee receipts from pending/rejected/cancelled records. These
  // are receipt-register amounts, not bank-settled balances or ledger income.
  const feeModes = new Map<string, number>();
  const feeDaily = new Map<string, number>();
  for (const { row, date } of studentReceipts) {
    if (!['paid', 'active'].includes(String(row.status || '').toLowerCase()) && row.onlinePaymentStatus !== 'verified') continue;
    if (['cancelled', 'reversed', 'pending'].includes(String(row.status || '').toLowerCase()) ||
        ['pending_verification', 'rejected'].includes(String(row.onlinePaymentStatus || '').toLowerCase()) ||
        (row.source === 'online_upi' && row.onlinePaymentStatus !== 'verified')) continue;
    const amount = monetaryValue(row.amountPaid ?? row.amount);
    if (amount === null || amount <= 0) continue;
    const mode = String(row.mode || row.paymentMode || 'Unknown').trim().toLowerCase();
    const label = mode === 'cash' ? 'Cash' : ['cheque', 'dd', 'bank'].includes(mode) ? 'Cheque / bank' :
      ['upi', 'online', 'card', 'neft', 'rtgs', 'razorpay'].includes(mode) ? 'Digital' : 'Other';
    const paise = Math.round(amount * 100);
    feeModes.set(label, (feeModes.get(label) ?? 0) + paise);
    const bucket = date.slice(0, 7);
    feeDaily.set(bucket, (feeDaily.get(bucket) ?? 0) + paise);
  }

  const purchaseStages = new Map<PurchaseStage, number>();
  for (const { row } of purchaseOrders) {
    const stage = purchaseStage(row.status);
    purchaseStages.set(stage, (purchaseStages.get(stage) ?? 0) + 1);
  }

  const count = {
    advances: advances.length,
    expenses: expenses.length,
    purchaseOrders: purchaseOrders.length,
    salaries: salaries.length,
    studentReceipts: studentReceipts.length,
    stockLedgerEntries: stockLedgerEntries.length,
    fiscalBudgets: budgets.length,
  };

  const expenseCategories = new Map<string, { category: string; amount: number; count: number }>();
  for (const { row } of expenses) {
    if (row.status !== 'Approved') continue;
    const amount = monetaryValue(row.amount);
    if (amount === null) continue;
    const category = String(row.budgetHeadName ?? '').trim() || String(row.category ?? '').trim();
    const key = row.budgetHeadId ? `head:${row.budgetHeadId}` : `category:${category}`;
    const total = expenseCategories.get(key) ?? { category, amount: 0, count: 0 };
    expenseCategories.set(key, { category: total.category || category, amount: total.amount + amount, count: total.count + 1 });
  }

  return {
    cards,
    count,
    purchaseStages,
    recordedFeeTotal: Array.from(feeModes.values()).reduce((sum, amount) => sum + amount, 0) / 100,
    feePaymentModes: Array.from(feeModes, ([name, amount]) => ({ name, amount: amount / 100 })),
    feeMonthlyTrend: Array.from(feeDaily, ([period, amount]) => ({ period, amount: amount / 100 })).sort((a, b) => a.period.localeCompare(b.period)),
    expenseCategories: Array.from(expenseCategories, ([key, value]) => ({ key, ...value })).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)),
    trend: buildTrend(period, { advances, expenses, purchaseOrders, studentReceipts, stockLedgerEntries }),
  };
}

function buildTrend(period: BranchDashboardPeriod, series: Partial<Record<BranchDashboardSlide, DatedRow[]>>) {
  const entries = Object.entries(series);
  let first = '';
  let last = '';
  for (const [, rows] of entries) {
    for (const { date } of rows) {
      if (!first || date < first) first = date;
      if (date > last) last = date;
    }
  }
  if (!first) return [];

  const start = parseISO(period.start ?? first);
  const end = parseISO(period.end ?? last);
  const daily = differenceInCalendarDays(end, start) <= 30;
  const calendarMonths = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
  const monthly = !daily && calendarMonths <= 35;
  const bucket = (date: string) => daily ? date : date.slice(0, monthly ? 7 : 4);
  const totals = new Map<string, Partial<Record<BranchDashboardSlide, number>>>();

  for (let date = daily ? start : monthly ? startOfMonth(start) : startOfYear(start); date <= end;) {
    totals.set(bucket(format(date, 'yyyy-MM-dd')), {});
    date = daily ? addDays(date, 1) : addMonths(date, monthly ? 1 : 12);
  }
  for (const [id, rows] of entries as [BranchDashboardSlide, DatedRow[]][]) {
    for (const { date } of rows) {
      const point = totals.get(bucket(date));
      if (point) point[id] = (point[id] ?? 0) + 1;
    }
  }

  return Array.from(totals, ([period, counts]) => ({
    period,
    ...Object.fromEntries(entries.map(([id]) => [id, counts[id as BranchDashboardSlide] ?? 0])),
  }));
}
