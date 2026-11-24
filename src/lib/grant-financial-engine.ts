'use client';

import { Party, PurchasePermission, PurchaseOrder, Expense, Bill, GrantAllocation, GrantBalanceBreakdown, ApprovalRequest, Advance } from './types';

/** Date window applied to utilization (transaction) figures. Sanctioned/received are never windowed. */
export type GrantPeriod = { from: string; to: string } | null | undefined;

/** True when the record date falls inside the grant period, or when no period was supplied. */
export function isDateInGrantPeriod(value: unknown, period: GrantPeriod): boolean {
  if (!period?.from || !period?.to) return true;
  const day = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= period.from && day <= period.to;
}

/**
 * SGPC Institutional Exact Monetary Calculator for Grants
 * Computes exact monetary positions using standard integer rounding or exact decimals.
 */
export function calculateExactGrantBalances(
  grant: Party,
  purchasePermissions: PurchasePermission[] = [],
  purchaseOrders: PurchaseOrder[] = [],
  expenses: Expense[] = [],
  allocations: GrantAllocation[] = [],
  approvalRequests: ApprovalRequest[] = [],
  period?: GrantPeriod
): GrantBalanceBreakdown {
  const grantId = grant.id;

  // 1. Sanctioned & Received
  const sanctionedAmount = Number(grant.sanctionedAmount ?? grant.preapprovedAmount ?? 0);
  const receivedAmount = Number(grant.receivedAmount ?? grant.preapprovedAmount ?? 0);

  // 2. Branch Allocations
  const activeAllocations = allocations.filter(a => a.grantId === grantId && a.status === 'Active');
  const allocatedAmount = activeAllocations.reduce((sum, a) => sum + (Number(a.allocationAmount) || 0), 0);
  const unallocatedAmount = Math.max(0, receivedAmount - allocatedAmount);

  // 3. Purchase Permissions
  const grantPermissions = purchasePermissions.filter(p => p.grantId === grantId);
  const approvedPermissions = grantPermissions.filter(p => p.status === 'Approved');
  const pendingPermissions = grantPermissions.filter(p => p.status === 'Pending');

  const pendingPermissionsAmount = pendingPermissions.reduce((sum, p) => sum + (Number(p.totalAmount) || 0), 0);

  // Committed Amount = Approved permissions that haven't been fully utilized into posted expenses
  const committedFromPermissions = approvedPermissions.reduce((sum, p) => {
    const total = Number(p.totalAmount) || 0;
    const utilized = Number(p.utilizedAmount) || 0;
    return sum + Math.max(0, total - utilized);
  }, 0);

  // Also check linked Purchase Orders that are approved but not yet paid
  const grantPOs = purchaseOrders.filter(po => po.grantId === grantId || po.budgetHeadId === grantId);
  const unpaidApprovedPOs = grantPOs.filter(po => 
    ['Approved', 'Approved by Branch', 'With Purchase Committee', 'With Store', 'Pending Bill Review', 'Awaiting Final Approval'].includes(po.status)
  );
  const committedFromPOs = unpaidApprovedPOs.reduce((sum, po) => {
    // If PO already linked to a permission, avoid double counting
    if (po.purchasePermissionId && approvedPermissions.some(p => p.id === po.purchasePermissionId)) {
      return sum;
    }
    const val = Number(po.purchaseDetails?.totalBillAmount) || 
      (po.items || []).reduce((s, it) => s + (Number(it.estimatedAmount) || 0), 0);
    return sum + val;
  }, 0);

  const committedAmount = committedFromPermissions + committedFromPOs;

  // 4. Actual Realized Posted Expenditure (Expenses attached to this grant)
  // Submitted or pending expenses are strictly excluded from actual expenditure
  const grantExpenses = expenses.filter(e => e.partyId === grantId || e.grantId === grantId);
  const validExpenses = grantExpenses.filter(e => {
    const s = String(e.status || '').trim();
    const bs = String(e.billStatus || '').trim();
    if (['Draft', 'Rejected', 'Submitted', 'Pending', 'With Accountant', 'Unpassed Bill', 'under_review'].some(x => x.toLowerCase() === s.toLowerCase())) return false;
    return ['Approved', 'Passed Bill', 'Paid', 'Disbursed', 'Settled'].some(x => x.toLowerCase() === s.toLowerCase()) ||
           ['Passed Bill', 'Approved', 'Paid'].some(x => x.toLowerCase() === bs.toLowerCase());
  });
  const actualExpenditure = validExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // 5. Payments Made
  const paidExpenses = validExpenses.filter(e => e.billStatus === 'Passed Bill' || e.paymentMode !== 'To be Paid');
  const paidExpensesTotal = paidExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const paidPOs = grantPOs.filter(po => po.status === 'Paid');
  const paidPOsTotal = paidPOs.reduce((sum, po) => {
    return sum + (Number(po.purchaseDetails?.totalBillAmount) || 0);
  }, 0);
  const paymentsMade = paidExpensesTotal + paidPOsTotal;

  // 5b. Period-scoped utilization. Sanctioned, received and net available remain lifetime positions.
  const periodExpenses = validExpenses.filter(e => isDateInGrantPeriod(e.date, period));
  const periodActualExpenditure = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const periodPaymentsMade =
    periodExpenses
      .filter(e => e.billStatus === 'Passed Bill' || e.paymentMode !== 'To be Paid')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
    paidPOs
      .filter(po => isDateInGrantPeriod((po as any).date || (po as any).orderDate || (po as any).createdAt, period))
      .reduce((sum, po) => sum + (Number(po.purchaseDetails?.totalBillAmount) || 0), 0);

  // 6. Bills Awaiting Verification & Payment
  const unpassedExpenses = validExpenses.filter(e => e.billStatus === 'Unpassed Bill' || e.status === 'With Accountant');
  const billsAwaitingVerification = unpassedExpenses.length;
  const unverifiedAmount = unpassedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const paymentsAwaitingAuthorization = validExpenses.filter(e => e.paymentMode === 'To be Paid').length;

  // 7. Balances
  const unspentCashBalance = Math.max(0, receivedAmount - paymentsMade);
  const availableUncommittedBalance = receivedAmount - committedAmount - actualExpenditure;

  return {
    grantId,
    grantName: grant.name,
    classification: grant.grantClassification || 'Restricted',
    sanctionedAmount,
    receivedAmount,
    allocatedAmount,
    unallocatedAmount,
    committedAmount,
    pendingPermissionsAmount,
    actualExpenditure,
    paymentsMade,
    periodActualExpenditure,
    periodPaymentsMade,
    unspentCashBalance,
    availableUncommittedBalance,
    billsAwaitingVerification,
    unverifiedAmount,
    paymentsAwaitingAuthorization,
    isOvercommitted: availableUncommittedBalance < 0,
  };
}

/**
 * Aggregates all grant portfolio balances across the institution
 */
export function calculatePortfolioGrantSummary(
  grants: Party[],
  purchasePermissions: PurchasePermission[] = [],
  purchaseOrders: PurchaseOrder[] = [],
  expenses: Expense[] = [],
  allocations: GrantAllocation[] = [],
  approvalRequests: ApprovalRequest[] = [],
  period?: GrantPeriod
) {
  const breakdowns = grants.map(g =>
    calculateExactGrantBalances(g, purchasePermissions, purchaseOrders, expenses, allocations, approvalRequests, period)
  );

  return breakdowns.reduce(
    (acc, b) => {
      acc.totalSanctioned += b.sanctionedAmount;
      acc.totalReceived += b.receivedAmount;
      acc.totalAllocated += b.allocatedAmount;
      acc.totalUnallocated += b.unallocatedAmount;
      acc.totalCommitted += b.committedAmount;
      acc.totalPendingPermissions += b.pendingPermissionsAmount;
      acc.totalActualExpenditure += b.actualExpenditure;
      acc.totalPeriodActualExpenditure += b.periodActualExpenditure;
      acc.totalPaymentsMade += b.paymentsMade;
      acc.totalPeriodPaymentsMade += b.periodPaymentsMade;
      acc.totalUnspentCash += b.unspentCashBalance;
      acc.totalAvailableUncommitted += b.availableUncommittedBalance;
      acc.totalBillsAwaitingVerification += b.billsAwaitingVerification;
      acc.totalUnverifiedAmount += b.unverifiedAmount;
      acc.totalPaymentsAwaitingAuth += b.paymentsAwaitingAuthorization;
      return acc;
    },
    {
      totalSanctioned: 0,
      totalReceived: 0,
      totalAllocated: 0,
      totalUnallocated: 0,
      totalCommitted: 0,
      totalPendingPermissions: 0,
      totalActualExpenditure: 0,
      totalPeriodActualExpenditure: 0,
      totalPaymentsMade: 0,
      totalPeriodPaymentsMade: 0,
      totalUnspentCash: 0,
      totalAvailableUncommitted: 0,
      totalBillsAwaitingVerification: 0,
      totalUnverifiedAmount: 0,
      totalPaymentsAwaitingAuth: 0,
      breakdowns,
    }
  );
}

/**
 * Result of validating whether a new advance disbursement respects the sanctioned grant ceiling.
 */
export interface GrantAdvanceCeilingValidation {
  valid: boolean;
  sanctionedAmount: number;
  existingAdvancesTotal: number;
  availableHeadroom: number;
  requestedAmount: number;
  error?: string;
}

/**
 * Validates that an advance received or disbursed does not exceed the actual sanctioned grant.
 * Invariant: totalAdvancesReceived <= sanctionedAmount
 */
export function validateGrantAdvanceCeiling(
  grant: Party,
  existingAdvances: Advance[] = [],
  newAdvanceAmount: number
): GrantAdvanceCeilingValidation {
  const sanctionedAmount = Number(grant.sanctionedAmount ?? grant.preapprovedAmount ?? 0);

  // Filter valid, non-rejected, approved advances linked to this grant
  const grantAdvances = existingAdvances.filter(a => {
    const s = String(a.status || '').trim();
    if (['Draft', 'Rejected', 'Pending', 'Submitted', 'IN_SUMMARY'].some(x => x.toLowerCase() === s.toLowerCase())) return false;
    if (!['Approved', 'Disbursed', 'Settled'].some(x => x.toLowerCase() === s.toLowerCase())) return false;
    return ((a as any).grantId === grant.id ||
      a.budgetHeadId === grant.id ||
      a.partyId === grant.id ||
      (a.isGrantAdvance && (a.budget === grant.name || a.description?.toLowerCase().includes(grant.name.toLowerCase()))));
  });

  const existingAdvancesTotal = grantAdvances.reduce(
    (sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0),
    0
  );

  const availableHeadroom = Math.max(0, sanctionedAmount - existingAdvancesTotal);

  if (sanctionedAmount <= 0) {
    return {
      valid: false,
      sanctionedAmount: 0,
      existingAdvancesTotal,
      availableHeadroom: 0,
      requestedAmount: newAdvanceAmount,
      error: `Grant "${grant.name}" has no approved sanctioned amount. Advances cannot be received without an official sanctioned grant ceiling.`,
    };
  }

  if (newAdvanceAmount <= 0) {
    return {
      valid: false,
      sanctionedAmount,
      existingAdvancesTotal,
      availableHeadroom,
      requestedAmount: newAdvanceAmount,
      error: 'Advance amount must be strictly greater than zero.',
    };
  }

  if (existingAdvancesTotal + newAdvanceAmount > sanctionedAmount) {
    const excess = (existingAdvancesTotal + newAdvanceAmount) - sanctionedAmount;
    return {
      valid: false,
      sanctionedAmount,
      existingAdvancesTotal,
      availableHeadroom,
      requestedAmount: newAdvanceAmount,
      error: `Advance received cannot exceed the actual sanctioned grant ceiling! Sanctioned Limit: ₹${sanctionedAmount.toLocaleString('en-IN')}, Advances to date: ₹${existingAdvancesTotal.toLocaleString('en-IN')}, Remaining headroom: ₹${availableHeadroom.toLocaleString('en-IN')}. Requested advance of ₹${newAdvanceAmount.toLocaleString('en-IN')} exceeds limit by ₹${excess.toLocaleString('en-IN')}.`,
    };
  }

  return {
    valid: true,
    sanctionedAmount,
    existingAdvancesTotal,
    availableHeadroom,
    requestedAmount: newAdvanceAmount,
  };
}

/**
 * Detailed advance position and bill utilization for a grant.
 * Connects bills, expenses and vouchers entered in the system to calculate exact advance balances.
 */
export interface GrantAdvancePosition {
  grantId: string;
  grantName: string;
  sanctionedAmount: number;
  totalAdvancesReceived: number;
  availableHeadroom: number;
  percentReceived: number;
  billsUtilized: number;
  unutilizedAdvanceBalance: number;
  isFullyUtilized: boolean;
  isOverCeiling: boolean;
  totalBillsEntered: number;
  passedBillsCount: number;
  pendingBillsCount: number;
  linkedAdvances: Advance[];
  linkedExpenses: Expense[];
  linkedBills: Bill[];
}

/**
 * Computes exact advance position and bill reconciliation for a grant.
 * Invariant: Balance of Advance Received = Total Advances Received - Bills Utilized
 * When new advance is received -> totalAdvancesReceived & unutilizedAdvanceBalance increase.
 * When bills are entered and passed in system -> billsUtilized increases & unutilizedAdvanceBalance decreases.
 */
export function calculateGrantAdvancePosition(
  grant: Party,
  advances: Advance[] = [],
  expenses: Expense[] = [],
  bills: Bill[] = []
): GrantAdvancePosition {
  const grantId = grant.id;
  const sanctionedAmount = Number(grant.sanctionedAmount ?? grant.preapprovedAmount ?? 0);

  // 1. Linked Advances (approved, settled, or active disbursements)
  const linkedAdvances = advances.filter(a => {
    const s = String(a.status || '').trim();
    if (['Draft', 'Rejected', 'Pending', 'Submitted', 'IN_SUMMARY'].some(x => x.toLowerCase() === s.toLowerCase())) return false;
    if (!['Approved', 'Disbursed', 'Settled'].some(x => x.toLowerCase() === s.toLowerCase())) return false;
    return ((a as any).grantId === grantId ||
      a.budgetHeadId === grantId ||
      a.partyId === grantId ||
      (a.isGrantAdvance && (a.budget === grant.name || a.description?.toLowerCase().includes(grant.name.toLowerCase()))));
  });

  const totalAdvancesReceived = linkedAdvances.reduce(
    (sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0),
    0
  );

  const availableHeadroom = Math.max(0, sanctionedAmount - totalAdvancesReceived);
  const percentReceived = sanctionedAmount > 0
    ? Math.min(100, Math.round((totalAdvancesReceived / sanctionedAmount) * 100))
    : 0;

  // 2. Linked Expenses & Bills (Direct match to grant OR matched via advance adjustments)
  const linkedExpenses = expenses.filter(e => {
    const s = String(e.status || '').trim();
    const bs = String(e.billStatus || '').trim();
    if (['Draft', 'Rejected', 'Submitted', 'Pending', 'With Accountant', 'Unpassed Bill', 'under_review'].some(x => x.toLowerCase() === s.toLowerCase())) return false;
    const isApproved = ['Approved', 'Passed Bill', 'Paid', 'Disbursed', 'Settled'].some(x => x.toLowerCase() === s.toLowerCase()) ||
                       ['Passed Bill', 'Approved', 'Paid'].some(x => x.toLowerCase() === bs.toLowerCase());
    if (!isApproved) return false;
    const matchesGrant = e.partyId === grantId || e.grantId === grantId || (e as any).budgetHeadId === grantId;
    const hasAdvanceAdjustment = (e.adjustments || []).some(adj => linkedAdvances.some(a => a.id === adj.advanceId));
    return matchesGrant || hasAdvanceAdjustment;
  });

  const linkedExpenseIds = new Set(linkedExpenses.map(e => e.id));
  const linkedBillIds = new Set(linkedExpenses.flatMap(e => e.billIds || []));

  const linkedBills = bills.filter(b => {
    if (b.status === 'Rejected') return false;
    return (b.expenseId && linkedExpenseIds.has(b.expenseId)) ||
      linkedBillIds.has(b.id) ||
      (b as any).grantId === grantId ||
      (b as any).partyId === grantId;
  });

  // 3. Bill Utilization Calculation (Voucher & Finance Linkage)
  // - Direct expense adjustments against these advances
  const directAdjustmentTotal = linkedExpenses.reduce((sum, e) => {
    const adjSum = (e.adjustments || [])
      .filter(adj => linkedAdvances.some(a => a.id === adj.advanceId))
      .reduce((s, adj) => s + (Number(adj.amount) || 0), 0);
    return sum + adjSum;
  }, 0);

  // - Passed / verified grant bills and expenses entered into the system
  const passedExpenses = linkedExpenses.filter(e =>
    e.billStatus === 'Passed Bill' || (e as any).status === 'Passed' || (e as any).status === 'Approved'
  );
  const passedExpensesTotal = passedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const passedBills = linkedBills.filter(b => b.status === 'Passed' || b.status === 'Approved');
  const passedBillsTotal = passedBills.reduce((sum, b) => sum + (Number(b.totalAmount ?? b.amount) || 0), 0);

  // Total bills entered in the system for this grant
  const totalBillsEntered = Math.max(
    linkedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    linkedBills.reduce((sum, b) => sum + (Number(b.totalAmount ?? b.amount) || 0), 0)
  );

  // Reconciled bill utilization: max of explicit advance adjustments or passed vouchers
  const billsTotalInSystem = Math.max(passedExpensesTotal, passedBillsTotal, directAdjustmentTotal);
  const billsUtilized = Math.min(totalAdvancesReceived, billsTotalInSystem);
  const unutilizedAdvanceBalance = Math.max(0, totalAdvancesReceived - billsUtilized);

  return {
    grantId,
    grantName: grant.name,
    sanctionedAmount,
    totalAdvancesReceived,
    availableHeadroom,
    percentReceived,
    billsUtilized,
    unutilizedAdvanceBalance,
    isFullyUtilized: totalAdvancesReceived > 0 && unutilizedAdvanceBalance === 0,
    isOverCeiling: totalAdvancesReceived > sanctionedAmount,
    totalBillsEntered,
    passedBillsCount: passedBills.length + passedExpenses.length,
    pendingBillsCount: Math.max(0, (linkedBills.length - passedBills.length) + (linkedExpenses.length - passedExpenses.length)),
    linkedAdvances,
    linkedExpenses,
    linkedBills,
  };
}

/**
 * Aggregates advance positions across all grants
 */
export function calculatePortfolioGrantAdvanceSummary(
  grants: Party[],
  advances: Advance[] = [],
  expenses: Expense[] = [],
  bills: Bill[] = []
) {
  const positions = grants.map(g => calculateGrantAdvancePosition(g, advances, expenses, bills));

  return positions.reduce(
    (acc, p) => {
      acc.totalSanctioned += p.sanctionedAmount;
      acc.totalAdvancesReceived += p.totalAdvancesReceived;
      acc.totalAvailableHeadroom += p.availableHeadroom;
      acc.totalBillsUtilized += p.billsUtilized;
      acc.totalUnutilizedAdvance += p.unutilizedAdvanceBalance;
      acc.totalBillsEntered += p.totalBillsEntered;
      acc.totalPassedBills += p.passedBillsCount;
      acc.totalPendingBills += p.pendingBillsCount;
      return acc;
    },
    {
      totalSanctioned: 0,
      totalAdvancesReceived: 0,
      totalAvailableHeadroom: 0,
      totalBillsUtilized: 0,
      totalUnutilizedAdvance: 0,
      totalBillsEntered: 0,
      totalPassedBills: 0,
      totalPendingBills: 0,
      positions,
    }
  );
}
