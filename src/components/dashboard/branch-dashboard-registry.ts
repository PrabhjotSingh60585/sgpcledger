import type { useData } from '@/context/data-context';
import { matchesBranchKeys, resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { getUnifiedReportCatalog } from '@/lib/reporting/unified-report-catalog';

type BranchData = ReturnType<typeof useData>;

export type SlideCapabilityStatus = 'live' | 'read-only' | 'setup' | 'unavailable' | 'prototype';

export interface BranchDashboardRegistryEntry {
  slideId: string;
  title: string;
  punjabiTitle: string;
  group: 'Finance' | 'People' | 'Academics' | 'Operations' | 'Governance' | 'Reports';
  route: string;
  capability: SlideCapabilityStatus;
  providerKey?: string;
  notes: string;
}

export const BRANCH_DASHBOARD_REGISTRY: BranchDashboardRegistryEntry[] = [
  { slideId: 'accounts', title: 'Accounts & Day Book', punjabiTitle: 'ਖਾਤੇ ਅਤੇ ਰੋਜ਼ਨਾਮਚਾ', group: 'Finance', route: '/dashboard/accounts', capability: 'live', providerKey: 'expenses', notes: 'Cash/bank inflows, vouchers, day book' },
  { slideId: 'fee', title: 'Fee Management', punjabiTitle: 'ਫ਼ੀਸ ਪ੍ਰਬੰਧਨ', group: 'Finance', route: '/dashboard/fee-management', capability: 'live', providerKey: 'studentReceipts', notes: 'Collected vs refunds & custody' },
  { slideId: 'budgets', title: 'Budget & Grants', punjabiTitle: 'ਬਜਟ ਅਤੇ ਗ੍ਰਾਂਟਾਂ', group: 'Finance', route: '/dashboard/budgets', capability: 'live', providerKey: 'fiscalBudgets', notes: 'Approved vs actual FY utilization' },
  { slideId: 'banking_brs', title: 'Banking & BRS', punjabiTitle: 'ਬੈਂਕਿੰਗ ਅਤੇ BRS', group: 'Finance', route: '/dashboard/brs', capability: 'read-only', providerKey: 'bankDetails', notes: 'Book vs bank reconciliation' },
  { slideId: 'advances', title: 'Staff Advances', punjabiTitle: 'ਸਟਾਫ਼ ਪੇਸ਼ਗੀਆਂ', group: 'Finance', route: '/dashboard/advances', capability: 'live', providerKey: 'advances', notes: 'Outstanding & settled advances' },
  { slideId: 'salary', title: 'Staff & Salary Matrix', punjabiTitle: 'ਤਨਖ਼ਾਹ ਮੈਟ੍ਰਿਕਸ', group: 'People', route: '/dashboard/salary', capability: 'live', providerKey: 'salaries', notes: 'Payroll stages & disbursement' },
  { slideId: 'leave', title: 'Leaves & Sanctions', punjabiTitle: 'ਛੁੱਟੀਆਂ', group: 'People', route: '/dashboard/leaves', capability: 'live', providerKey: 'leaveRequests', notes: 'Today absences & pending approvals' },
  { slideId: 'staff_directory', title: 'Staff Directory & HR', punjabiTitle: 'ਸਟਾਫ਼ ਡਾਇਰੈਕਟਰੀ', group: 'People', route: '/dashboard/staff', capability: 'live', providerKey: 'employees', notes: 'Active teaching & non-teaching strength' },
  { slideId: 'students', title: 'Students & Admissions', punjabiTitle: 'ਵਿਦਿਆਰਥੀ', group: 'Academics', route: '/dashboard/academics?tab=students', capability: 'live', providerKey: 'students', notes: 'Active enrollment strength' },
  { slideId: 'academics', title: 'Timetable & Substitution', punjabiTitle: 'ਟਾਈਮਟੇਬਲ', group: 'Academics', route: '/dashboard/timetable', capability: 'live', providerKey: 'academic_timetables', notes: 'Scheduled periods & dated overlays' },
  { slideId: 'examinations', title: 'Examination Centre', punjabiTitle: 'ਪ੍ਰੀਖਿਆ ਕੇਂਦਰ', group: 'Academics', route: '/dashboard/academics', capability: 'read-only', providerKey: 'assessments', notes: 'Exam schedule & moderation' },
  { slideId: 'inventory', title: 'Inventory & Store', punjabiTitle: 'ਭੰਡਾਰ', group: 'Operations', route: '/dashboard/stock', capability: 'live', providerKey: 'stockItems', notes: 'Low stock & movement ledger' },
  { slideId: 'procurement', title: 'Procurement & Bills', punjabiTitle: 'ਖ਼ਰੀਦ ਅਤੇ ਬਿੱਲ', group: 'Operations', route: '/dashboard/bill-management', capability: 'live', providerKey: 'purchaseOrders', notes: 'PO stages & bills approval' },
  { slideId: 'fleet', title: 'Fleet & Transport', punjabiTitle: 'ਆਵਾਜਾਈ', group: 'Operations', route: '/dashboard/fleet', capability: 'read-only', providerKey: 'vehicles', notes: 'Active vehicles & fitness' },
  { slideId: 'reception', title: 'Campus Reception', punjabiTitle: 'ਰਿਸੈਪਸ਼ਨ', group: 'Operations', route: '/dashboard/reception', capability: 'read-only', providerKey: 'visitors', notes: 'Enquiries & gate pass count' },
  { slideId: 'library', title: 'Central Library', punjabiTitle: 'ਲਾਇਬ੍ਰੇਰੀ', group: 'Operations', route: '/dashboard/library', capability: 'read-only', providerKey: 'libraryBooks', notes: 'Issued & overdue books' },
  { slideId: 'communication', title: 'Communication & DAK', punjabiTitle: 'ਸੰਚਾਰ ਅਤੇ ਡਾਕ', group: 'Governance', route: '/dashboard/communication', capability: 'read-only', providerKey: 'messages', notes: 'Unread & pending dispatch' },
  { slideId: 'institutional_operations', title: 'Institutional Operations', punjabiTitle: 'ਸੰਸਥਾਗਤ ਕਾਰਜ', group: 'Governance', route: '/dashboard/institutional-operations', capability: 'read-only', providerKey: 'approvals', notes: 'Compliance & pending queues' },
  { slideId: 'infrastructure', title: 'Infrastructure (Preview)', punjabiTitle: 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ', group: 'Operations', route: '/dashboard/infrastructure-5', capability: 'prototype', notes: 'Prototype only; awaiting live asset/property providers' },
  { slideId: 'report', title: 'Report Centre', punjabiTitle: 'ਰਿਪੋਰਟ ਕੇਂਦਰ', group: 'Reports', route: '/dashboard/reports', capability: 'live', notes: 'Certified PDF & Excel reports' },
];

export interface ActionDeadlineItem {
  id: string;
  group: 'Today' | 'Next 7 Days' | 'Overdue' | 'Undated';
  title: string;
  count: number;
  route: string;
  severity: 'high' | 'medium' | 'normal';
}

export interface InstitutionalInformationSnapshot {
  businessDate: string;
  branchId: string;
  todayStats: {
    feeReceiptsCount: number;
    feeCollectedAmount: number;
    expensesCount: number;
    expensesAmount: number;
    staffActiveCount: number;
    staffOnApprovedLeaveToday: number;
    pendingLeaveRequests: number;
    activeStudentsCount: number;
  };
  financialPosition: {
    latestClosingDate: string | null;
    latestClosingStatus: string | null;
    latestPhysicalCash: number | null;
    latestCashVariance: number | null;
    outstandingAdvancesCount: number;
    outstandingAdvancesAmount: number;
    pendingSalariesCount: number;
  };
  operationsHealth: {
    lowStockItemsCount: number;
    pendingPurchaseOrdersCount: number;
    reportCatalogCount: number;
    prototypeSlidesCount: number;
  };
  actionQueue: ActionDeadlineItem[];
  providerHealth: Array<{ key: string; label: string; state: 'ready' | 'loading' | 'unavailable' }>;
}

function getLocalBusinessDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function buildInstitutionalInformationSnapshot(data: BranchData): InstitutionalInformationSnapshot {
  const businessDate = getLocalBusinessDate();
  const rawBranchId = data.currentBranchId || data.currentUserProfile?.branchId || '';
  const branchId = rawBranchId || 'unassigned';
  const branchKeys = rawBranchId
    ? resolveBranchKeys(rawBranchId, {
        allUsers: data.allUsers,
        branches: data.branches,
        currentUserProfile: data.currentUserProfile,
        currentUser: data.currentUser,
      })
    : new Set<string>();

  const inBranch = (row: any) => branchKeys.size > 0 && matchesBranchKeys(row, branchKeys);

  const receiptsToday = (data.studentReceipts || []).filter((r: any) => {
    if (!inBranch(r)) return false;
    if (String(r.status || '').toLowerCase() === 'cancelled') return false;
    return String(r.date || r.createdAt || '').slice(0, 10) === businessDate;
  });

  const expensesToday = (data.expenses || []).filter((e: any) => {
    if (!inBranch(e)) return false;
    if (['cancelled', 'rejected', 'reversed'].includes(String(e.status || '').toLowerCase())) return false;
    return String(e.date || '').slice(0, 10) === businessDate;
  });

  const activeEmployees = (data.employees || []).filter(
    (e: any) => inBranch(e) && e.status !== 'Terminated' && e.status !== 'Resigned'
  );

  const leavesInBranch = (data.leaveRequests || []).filter(inBranch);
  const staffOnApprovedLeaveToday = leavesInBranch.filter((l: any) => {
    const st = String(l.status || '').toLowerCase();
    if (!['approved', 'sanctioned', 'hr_verified'].includes(st)) return false;
    const s = String(l.startDate || '').slice(0, 10);
    const e = String(l.endDate || l.startDate || '').slice(0, 10);
    return businessDate >= s && businessDate <= e;
  }).length;

  const pendingLeaveRequests = leavesInBranch.filter((l: any) => {
    const st = String(l.status || '').toLowerCase();
    return st === 'pending' || st === 'submitted' || st === 'hr_verified';
  }).length;

  const activeStudentsCount = (data.students || []).filter(
    (s: any) => inBranch(s) && String(s.status || 'Active').toLowerCase() === 'active'
  ).length;

  const branchClosings = (data.dailyClosings || [])
    .filter(inBranch)
    .sort((a: any, b: any) => String(b.closingDate || '').localeCompare(String(a.closingDate || '')));
  const latestClosing = branchClosings[0] as any;

  const openAdvances = (data.advances || []).filter((a: any) => {
    if (!inBranch(a)) return false;
    const st = String(a.status || '').toLowerCase();
    return st !== 'settled' && st !== 'cancelled' && st !== 'rejected';
  });

  const pendingSalariesCount = (data.salaries || []).filter((s: any) => {
    if (!inBranch(s)) return false;
    const st = String(s.status || '').toLowerCase();
    return st === 'draft' || st === 'pending' || st === 'submitted';
  }).length;

  const lowStockItemsCount = (data.stockItems || []).filter((item: any) => {
    if (!inBranch(item)) return false;
    const qty = Number(item.quantity ?? item.currentStock ?? 0);
    const min = Number(item.reorderLevel ?? item.minStock ?? 0);
    return min > 0 && qty <= min;
  }).length;

  const classifyDueGroup = (dueDates: string[]): ActionDeadlineItem['group'] => {
    const valid = dueDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    if (valid.length === 0) return 'Undated';
    const earliest = valid[0];
    if (earliest < businessDate) return 'Overdue';
    if (earliest === businessDate) return 'Today';
    const cutoff = new Date(`${businessDate}T12:00:00Z`);
    cutoff.setUTCDate(cutoff.getUTCDate() + 7);
    const next7 = cutoff.toISOString().slice(0, 10);
    return earliest <= next7 ? 'Next 7 Days' : 'Undated';
  };

  const pendingPoRows = (data.purchaseOrders || []).filter((po: any) => {
    if (!inBranch(po)) return false;
    const st = String(po.status || '').toLowerCase();
    return st === 'pending' || st === 'submitted' || st === 'draft';
  });
  const pendingPurchaseOrdersCount = pendingPoRows.length;

  const actionQueue: ActionDeadlineItem[] = [];
  if (pendingLeaveRequests > 0) {
    actionQueue.push({ id: 'q_leave', group: 'Today', title: 'Pending Staff Leave Requests', count: pendingLeaveRequests, route: '/dashboard/leaves', severity: 'high' });
  }
  if (pendingSalariesCount > 0) {
    actionQueue.push({ id: 'q_sal', group: 'Today', title: 'Draft / Pending Salary Records', count: pendingSalariesCount, route: '/dashboard/salary', severity: 'medium' });
  }
  if (pendingPurchaseOrdersCount > 0) {
    const poGroup = classifyDueGroup(pendingPoRows.map((po: any) => String(po.expectedDeliveryDate || po.dueDate || '').slice(0, 10)));
    actionQueue.push({ id: 'q_po', group: poGroup, title: 'Purchase Orders Awaiting Action', count: pendingPurchaseOrdersCount, route: '/dashboard/bill-management', severity: poGroup === 'Overdue' ? 'high' : 'medium' });
  }
  if (lowStockItemsCount > 0) {
    actionQueue.push({ id: 'q_stk', group: 'Undated', title: 'Stock Items at or Below Reorder Level', count: lowStockItemsCount, route: '/dashboard/stock', severity: 'high' });
  }
  if (openAdvances.length > 0) {
    const advGroup = classifyDueGroup(openAdvances.map((a: any) => String(a.dueDate || a.settlementDueDate || '').slice(0, 10)));
    actionQueue.push({ id: 'q_adv', group: advGroup, title: 'Unsettled Staff Advances', count: openAdvances.length, route: '/dashboard/advances', severity: advGroup === 'Overdue' ? 'high' : 'normal' });
  }

  return {
    businessDate,
    branchId,
    todayStats: {
      feeReceiptsCount: receiptsToday.length,
      feeCollectedAmount: receiptsToday.reduce((sum: number, r: any) => sum + (Number(r.amountPaid ?? r.totalAmount ?? r.amount) || 0), 0),
      expensesCount: expensesToday.length,
      expensesAmount: expensesToday.reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0),
      staffActiveCount: activeEmployees.length,
      staffOnApprovedLeaveToday,
      pendingLeaveRequests,
      activeStudentsCount,
    },
    financialPosition: {
      latestClosingDate: latestClosing?.closingDate || null,
      latestClosingStatus: latestClosing?.status || null,
      latestPhysicalCash: latestClosing ? Number(latestClosing.actualPhysicalCash ?? 0) : null,
      latestCashVariance: latestClosing ? Number(latestClosing.cashVariance ?? 0) : null,
      outstandingAdvancesCount: openAdvances.length,
      outstandingAdvancesAmount: openAdvances.reduce((sum: number, a: any) => sum + (Number(a.amount) || 0), 0),
      pendingSalariesCount,
    },
    operationsHealth: {
      lowStockItemsCount,
      pendingPurchaseOrdersCount,
      reportCatalogCount: getUnifiedReportCatalog().length,
      prototypeSlidesCount: BRANCH_DASHBOARD_REGISTRY.filter((r) => r.capability === 'prototype').length,
    },
    actionQueue,
    providerHealth: [
      {
        key: 'studentReceipts',
        label: 'Fee Receipts',
        state: (data as any).branchRecordStatuses?.studentReceipts === 'error'
          ? 'unavailable'
          : data.isLoading
            ? 'loading'
            : 'ready',
      },
      {
        key: 'salaries',
        label: 'Payroll & Attendance',
        state: (data as any).branchRecordStatuses?.salaries === 'error'
          ? 'unavailable'
          : data.isLoading
            ? 'loading'
            : 'ready',
      },
      {
        key: 'dailyClosings',
        label: 'Daily Closing Ledger',
        state: (data as any).branchRecordStatuses?.dailyClosings === 'error'
          ? 'unavailable'
          : data.isLoading
            ? 'loading'
            : 'ready',
      },
      { key: 'infrastructure', label: 'Infrastructure 5.0', state: 'unavailable' },
    ],
  };
}
