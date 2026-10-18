'use client';

import { Party, PurchasePermission, PurchaseOrder, Expense, Bill, GrantAllocation, GrantBalanceBreakdown, ApprovalRequest } from './types';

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
  approvalRequests: ApprovalRequest[] = []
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
  const grantExpenses = expenses.filter(e => e.partyId === grantId || e.grantId === grantId);
  const validExpenses = grantExpenses.filter(e => !['Draft', 'Rejected'].includes(e.status));
  const actualExpenditure = validExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // 5. Payments Made
  const paidExpenses = validExpenses.filter(e => e.billStatus === 'Passed Bill' || e.paymentMode !== 'To be Paid');
  const paidExpensesTotal = paidExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const paidPOs = grantPOs.filter(po => po.status === 'Paid');
  const paidPOsTotal = paidPOs.reduce((sum, po) => {
    return sum + (Number(po.purchaseDetails?.totalBillAmount) || 0);
  }, 0);
  const paymentsMade = paidExpensesTotal + paidPOsTotal;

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
  approvalRequests: ApprovalRequest[] = []
) {
  const breakdowns = grants.map(g =>
    calculateExactGrantBalances(g, purchasePermissions, purchaseOrders, expenses, allocations, approvalRequests)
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
      acc.totalPaymentsMade += b.paymentsMade;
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
      totalPaymentsMade: 0,
      totalUnspentCash: 0,
      totalAvailableUncommitted: 0,
      totalBillsAwaitingVerification: 0,
      totalUnverifiedAmount: 0,
      totalPaymentsAwaitingAuth: 0,
      breakdowns,
    }
  );
}
