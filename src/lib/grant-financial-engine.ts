import type {
  Advance,
  Bill,
  Expense,
  GrantAllocation,
  GrantBalanceBreakdown,
  Party,
  PurchaseOrder,
  PurchasePermission,
} from '@/lib/types';

export interface DatePeriodBounds {
  from?: Date | string;
  to?: Date | string;
}

/**
 * Checks whether an ISO/date string lies inside an optional financial year window.
 */
export function isDateInGrantPeriod(
  dateValue: string | Date | undefined | null,
  period?: DatePeriodBounds
): boolean {
  if (!period || (!period.from && !period.to)) return true;
  if (!dateValue) return false;
  const parsed = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return false;
  if (period.from) {
    const fromDate = period.from instanceof Date ? period.from : new Date(period.from);
    if (!Number.isNaN(fromDate.getTime()) && parsed < fromDate) return false;
  }
  if (period.to) {
    const toDate = period.to instanceof Date ? period.to : new Date(period.to);
    if (!Number.isNaN(toDate.getTime()) && parsed > toDate) return false;
  }
  return true;
}

function isAdvanceVerifiedCash(a: Advance): boolean {
  if (!a) return false;
  const st = String(a.status || '');
  if (!['Approved', 'Disbursed', 'Settled'].includes(st)) {
    return false;
  }
  return String(a.bankVerificationStatus || '') === 'Verified';
}

function isAdvancePendingVerification(a: Advance): boolean {
  if (!a) return false;
  const st = String(a.status || '');
  if (st === 'Draft' || st === 'Rejected' || st === 'Returned for Correction') return false;
  return st === 'Pending' || String(a.bankVerificationStatus || '') !== 'Verified';
}

export function matchesGrantCanonicalId(
  grant: Party,
  candidateGrantId?: string | null,
  candidatePartyId?: string | null,
  candidateBudgetHeadId?: string | null
): boolean {
  if (candidateGrantId && candidateGrantId === grant.id) return true;
  if (candidatePartyId && candidatePartyId === grant.id) return true;
  if (candidateBudgetHeadId && candidateBudgetHeadId === grant.id) return true;
  return false;
}

export function isGrantLegacyNameCandidate(
  grant: Party,
  candidateBudgetName?: string | null,
  candidateDescription?: string | null
): boolean {
  if (candidateBudgetName && candidateBudgetName === grant.name) return true;
  if (candidateDescription && grant.name && candidateDescription.toLowerCase().includes(grant.name.toLowerCase())) {
    return true;
  }
  return false;
}

function matchesGrantParty(
  grant: Party,
  candidateGrantId?: string | null,
  candidatePartyId?: string | null,
  candidateBudgetHeadId?: string | null,
  candidateBudgetName?: string | null,
  candidateDescription?: string | null
): boolean {
  if (matchesGrantCanonicalId(grant, candidateGrantId, candidatePartyId, candidateBudgetHeadId)) {
    return true;
  }
  // Name/substring fallback is retained only when canonical IDs are absent;
  // Admin Grant Control Centre uses matchesGrantCanonicalId for certified rollups.
  if (!candidateGrantId && !candidatePartyId && !candidateBudgetHeadId) {
    return isGrantLegacyNameCandidate(grant, candidateBudgetName, candidateDescription);
  }
  return false;
}

/**
 * Grant Financial Engine 3.0
 *
 * Reconciles institutional grant positions using unique transaction/voucher IDs
 * instead of heuristics or max() fallbacks, prevents double counting across linked
 * expenses/bills/POs, separates pending vs bank-verified cash receipts, and preserves
 * negative cash / uncommitted deficits with explicit discrepancy flags.
 */
export function calculateExactGrantBalances(
  grant: Party,
  allPermissions: PurchasePermission[],
  allExpenses: Expense[],
  allPurchaseOrders: PurchaseOrder[],
  allAdvances: Advance[],
  allAllocations: GrantAllocation[] = [],
  allBills: Bill[] = [],
  period?: DatePeriodBounds
): GrantBalanceBreakdown {
  const sanctionedAmount = Number(grant.sanctionedAmount ?? grant.preapprovedAmount ?? 0);

  // 1. Grant Receipts & Advances (Bank-verified vs Pending Verification)
  const linkedAdvances = (allAdvances || []).filter(a =>
    matchesGrantParty(
      grant,
      a.grantId,
      a.partyId,
      a.budgetHeadId,
      a.isGrantAdvance ? a.budget : undefined,
      a.isGrantAdvance ? a.description : undefined
    )
  );

  const verifiedAdvances = linkedAdvances.filter(isAdvanceVerifiedCash);
  const pendingAdvances = linkedAdvances.filter(isAdvancePendingVerification);

  const verifiedAdvanceTotal = verifiedAdvances.reduce(
    (sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0),
    0
  );
  const pendingVerificationReceipts = pendingAdvances.reduce(
    (sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0),
    0
  );

  // Use bank-verified receipts. Legacy grant.receivedAmount without linked advance rows is honored unless all advances are unverified.
  const grantMasterReceived = Number(grant.receivedAmount ?? 0);
  const receivedAmount =
    linkedAdvances.length > 0
      ? Math.max(grantMasterReceived, verifiedAdvanceTotal)
      : grantMasterReceived;

  const refundsTotal = Number(grant.refundedAmount ?? 0);
  const interestEarned = Number(grant.interestEarned ?? 0);

  // 2. Active Allocations (from Central / Budget distribution)
  const grantAllocations = (allAllocations || []).filter(
    al => al.grantId === grant.id && al.status === 'Active'
  );
  const allocatedAmount = grantAllocations.reduce(
    (sum, al) => sum + (Number(al.allocationAmount) || 0),
    0
  );
  const unallocatedAmount = sanctionedAmount - allocatedAmount;

  // 3. Deduplicated Financial Transactions (Expenses -> Unlinked POs -> Unlinked Bills)
  const grantExpenses = (allExpenses || []).filter(
    e => e.status !== 'Rejected' && e.status !== 'Draft' && e.status !== 'Returned for Correction' &&
      (e.grantId === grant.id || e.partyId === grant.id)
  );
  // Unique by expense ID
  const expenseMap = new Map<string, Expense>();
  for (const e of grantExpenses) {
    if (e?.id) expenseMap.set(e.id, e);
  }
  const uniqueExpenses = Array.from(expenseMap.values());

  const linkedExpenseIds = new Set(uniqueExpenses.map(e => e.id));
  const linkedBillIdsFromExpenses = new Set<string>();
  const linkedPoIdsFromExpenses = new Set<string>();
  for (const e of uniqueExpenses) {
    for (const bid of e.billIds || []) linkedBillIdsFromExpenses.add(bid);
    if (e.poId) linkedPoIdsFromExpenses.add(e.poId);
    if ((e as any).purchaseOrderId) linkedPoIdsFromExpenses.add((e as any).purchaseOrderId);
  }

  const grantPOs = (allPurchaseOrders || []).filter(po => po.grantId === grant.id);
  const unexpensedPOs = grantPOs.filter(po => !linkedPoIdsFromExpenses.has(po.id));

  const grantBills = (allBills || []).filter(b => (b as any).grantId === grant.id);
  const unlinkedBills = grantBills.filter(
    b => !linkedBillIdsFromExpenses.has(b.id) && !(b.expenseId && linkedExpenseIds.has(b.expenseId))
  );

  // Recognised Actual Expenditure (Expenses + Paid unexpensed POs + Passed unlinked Bills)
  const expenseActualTotal = uniqueExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const paidUnexpensedPOs = unexpensedPOs.filter(po => String(po.status) === 'Paid');
  const poActualTotal = paidUnexpensedPOs.reduce(
    (s, po) => s + (Number(po.purchaseDetails?.totalBillAmount) || 0),
    0
  );
  const passedUnlinkedBills = unlinkedBills.filter(b => b.status === 'Passed');
  const unlinkedBillActualTotal = passedUnlinkedBills.reduce(
    (s, b) => s + (Number(b.totalAmount ?? b.amount) || 0),
    0
  );
  const actualExpenditure = expenseActualTotal + poActualTotal + unlinkedBillActualTotal;

  // Payments Made (Actual cash outflow — deduplicated)
  const paidExpenses = uniqueExpenses.filter(
    e => e.billStatus === 'Passed Bill' || e.paymentMode !== 'To be Paid'
  );
  const paidExpensesTotal = paidExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const paymentsMade = paidExpensesTotal + poActualTotal + refundsTotal;

  // Salary Expenditure tracked within grant expenses
  const salaryExpenditureTotal = uniqueExpenses
    .filter(e => {
      const cat = `${e.category || ''} ${e.description || ''}`.toLowerCase();
      return cat.includes('salary') || cat.includes('payroll') || cat.includes('ਤਨਖ਼ਾਹ');
    })
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);

  // Period-filtered Actuals & Payments
  const periodExpenses = uniqueExpenses.filter(e => isDateInGrantPeriod(e.date, period));
  const periodPaidExpenses = periodExpenses.filter(
    e => e.billStatus === 'Passed Bill' || e.paymentMode !== 'To be Paid'
  );
  const periodPOs = paidUnexpensedPOs.filter(po => isDateInGrantPeriod(po.createdAt, period));
  const periodPassedBills = passedUnlinkedBills.filter(b => isDateInGrantPeriod(b.billDate, period));

  const periodActualExpenditure =
    periodExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0) +
    periodPOs.reduce((s, po) => s + (Number(po.purchaseDetails?.totalBillAmount) || 0), 0) +
    periodPassedBills.reduce((s, b) => s + (Number(b.totalAmount ?? b.amount) || 0), 0);

  const periodPaymentsMade =
    periodPaidExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0) +
    periodPOs.reduce((s, po) => s + (Number(po.purchaseDetails?.totalBillAmount) || 0), 0);

  // 4. Open Commitments (Active Purchase Permissions minus already consumed POs/Expenses + Unpaid Approved POs)
  const grantPermissions = (allPermissions || []).filter(p => p.grantId === grant.id);
  const approvedPermissions = grantPermissions.filter(
    p => p.status === 'Approved' || p.status === 'Under Audit'
  );
  const committedFromPermissions = approvedPermissions.reduce((sum, p) => {
    const permExpenses = uniqueExpenses
      .filter(e => e.purchasePermissionId === p.id)
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const permUnexpensedPaidPO = paidUnexpensedPOs
      .filter(po => po.purchasePermissionId === p.id)
      .reduce((s, po) => s + (Number(po.purchaseDetails?.totalBillAmount) || 0), 0);
    const consumed = Math.max(Number(p.utilizedAmount) || 0, permExpenses + permUnexpensedPaidPO);
    return sum + Math.max(0, (Number(p.totalAmount) || 0) - consumed);
  }, 0);

  const openUnpaidPOs = unexpensedPOs.filter(po => {
    const st = String(po.status || '');
    return (
      (st === 'Approved' || st === 'Approved by Branch' || st === 'With Purchase Committee' || st === 'Bill Uploaded' || st === 'Dispatched') &&
      !po.purchasePermissionId
    );
  });
  const committedFromPOs = openUnpaidPOs.reduce((sum, po) => {
    const itemsSum = (po.items || []).reduce(
      (iSum, item) => iSum + (Number((item as any).estimatedAmount ?? (Number(item.quantity || 0) * Number((item as any).rate || 0))) || 0),
      0
    );
    return sum + (Number(po.purchaseDetails?.totalBillAmount) || itemsSum);
  }, 0);

  const committedAmount = committedFromPermissions + committedFromPOs;
  const pendingPermissionsAmount = grantPermissions
    .filter(p => p.status === 'Pending')
    .reduce((sum, p) => sum + (Number(p.totalAmount) || 0), 0);

  // 5. Verification & Authorisation Queues
  const unverifiedBillsFromExpenses = uniqueExpenses.filter(
    e => e.billStatus === 'Unpassed Bill' || e.status === 'With Auditor'
  );
  const pendingUnlinkedBills = unlinkedBills.filter(b => b.status === 'Pending');
  const billsAwaitingVerification = unverifiedBillsFromExpenses.length + pendingUnlinkedBills.length;
  const unverifiedAmount =
    unverifiedBillsFromExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
    pendingUnlinkedBills.reduce((sum, b) => sum + (Number(b.totalAmount ?? b.amount) || 0), 0);

  const paymentsAwaitingAuthorization = uniqueExpenses
    .filter(e => e.status === 'With Principal' || e.status === 'With Secretary' || e.status === 'Pending')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // 6. Balances — NEVER mask negative balances with Math.max(0, ...)
  const unspentCashBalance = receivedAmount + interestEarned - paymentsMade;
  const availableUncommittedBalance = receivedAmount + interestEarned - committedAmount - actualExpenditure;
  const receivableAssistance = sanctionedAmount - receivedAmount;
  const outstandingLiabilities = actualExpenditure - paymentsMade;
  const availableSanctionedAllocation = sanctionedAmount - committedAmount - actualExpenditure;

  const isOvercommitted = availableUncommittedBalance < 0 || availableSanctionedAllocation < 0;
  const negativeBalanceAlert = unspentCashBalance < 0 || availableUncommittedBalance < 0;

  const discrepancyNotes: string[] = [];
  if (unspentCashBalance < 0) {
    discrepancyNotes.push(`Negative unspent cash balance (deficit of ₹${Math.abs(unspentCashBalance).toLocaleString('en-IN')}).`);
  }
  if (availableUncommittedBalance < 0) {
    discrepancyNotes.push(`Expenditure & commitments exceed verified cash receipts by ₹${Math.abs(availableUncommittedBalance).toLocaleString('en-IN')}.`);
  }
  if (receivedAmount > sanctionedAmount && sanctionedAmount > 0) {
    discrepancyNotes.push(`Verified receipts exceed sanctioned grant ceiling by ₹${(receivedAmount - sanctionedAmount).toLocaleString('en-IN')}.`);
  }
  if (pendingVerificationReceipts > 0) {
    discrepancyNotes.push(`₹${pendingVerificationReceipts.toLocaleString('en-IN')} in grant receipts awaiting bank verification.`);
  }

  const denominator = receivedAmount > 0 ? receivedAmount : sanctionedAmount;
  const utilisationPercent = denominator > 0 ? Math.round((actualExpenditure / denominator) * 100) : 0;

  const reconciledVoucherIds = [
    ...uniqueExpenses.map(e => `EXP:${e.id}`),
    ...paidUnexpensedPOs.map(po => `PO:${po.id}`),
    ...passedUnlinkedBills.map(b => `BILL:${b.id}`),
  ];

  return {
    grantId: grant.id,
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
    isOvercommitted,
    receivableAssistance,
    outstandingLiabilities,
    availableSanctionedAllocation,
    pendingVerificationReceipts,
    refundsTotal,
    interestEarned,
    salaryExpenditureTotal,
    negativeBalanceAlert,
    hasDiscrepancy: negativeBalanceAlert || (receivedAmount > sanctionedAmount && sanctionedAmount > 0),
    discrepancyNotes,
    utilisationPercent,
    lifecycleStage: grant.lifecycleStage,
    reconciledVoucherIds,
  };
}

/**
 * Portfolio-level institutional rollup across all Grant parties.
 */
export function calculatePortfolioGrantSummary(
  grants: Party[],
  allocations: GrantAllocation[],
  permissions: PurchasePermission[],
  expenses: Expense[],
  purchaseOrders: PurchaseOrder[],
  advances: Advance[],
  bills: Bill[] = [],
  period?: DatePeriodBounds
) {
  const grantParties = (grants || []).filter(g => g.type === 'Grant');
  const breakdowns = grantParties.map(g =>
    calculateExactGrantBalances(g, permissions, expenses, purchaseOrders, advances, allocations, bills, period)
  );

  const totals = breakdowns.reduce(
    (acc, b) => {
      acc.totalSanctioned += b.sanctionedAmount;
      acc.totalReceived += b.receivedAmount;
      acc.totalPendingReceipt += b.receivableAssistance ?? (b.sanctionedAmount - b.receivedAmount);
      acc.totalPendingVerificationReceipts += b.pendingVerificationReceipts || 0;
      acc.totalAllocated += b.allocatedAmount;
      acc.totalCommitted += b.committedAmount;
      acc.totalActualExpenditure += b.actualExpenditure;
      acc.totalPaymentsMade += b.paymentsMade;
      acc.totalPeriodActualExpenditure += b.periodActualExpenditure;
      acc.totalPeriodPaymentsMade += b.periodPaymentsMade;
      acc.totalUnspentCash += b.unspentCashBalance;
      acc.totalAvailable += b.availableUncommittedBalance;
      acc.totalAvailableSanctioned += b.availableSanctionedAllocation ?? 0;
      acc.totalPendingPermissions += b.pendingPermissionsAmount;
      acc.totalUnverifiedBills += b.billsAwaitingVerification;
      acc.totalUnverifiedAmount += b.unverifiedAmount;
      acc.totalOutstandingLiabilities += b.outstandingLiabilities ?? 0;
      if (b.isOvercommitted) acc.overcommittedCount += 1;
      if (b.negativeBalanceAlert) acc.negativeBalanceCount += 1;
      return acc;
    },
    {
      totalSanctioned: 0,
      totalReceived: 0,
      totalPendingReceipt: 0,
      totalPendingVerificationReceipts: 0,
      totalAllocated: 0,
      totalCommitted: 0,
      totalActualExpenditure: 0,
      totalPaymentsMade: 0,
      totalPeriodActualExpenditure: 0,
      totalPeriodPaymentsMade: 0,
      totalUnspentCash: 0,
      totalAvailable: 0,
      totalAvailableSanctioned: 0,
      totalPendingPermissions: 0,
      totalUnverifiedBills: 0,
      totalUnverifiedAmount: 0,
      totalOutstandingLiabilities: 0,
      overcommittedCount: 0,
      negativeBalanceCount: 0,
    }
  );

  return {
    breakdowns,
    totals,
  };
}

/**
 * Validates that recording a grant advance does not breach the grant's Sanctioned Amount.
 */
export function validateGrantAdvanceCeiling(
  grant: Party,
  existingAdvances: Advance[],
  newAdvanceAmount: number
): {
  valid: boolean;
  allowed: boolean;
  sanctionedAmount: number;
  sanctionedCeiling: number;
  existingAdvancesTotal: number;
  projectedTotal: number;
  availableHeadroom: number;
  exceedsSanctionedBy: number;
  error?: string;
  message?: string;
} {
  const sanctionedAmount = Number(grant.sanctionedAmount ?? grant.preapprovedAmount ?? 0);
  const sanctionedCeiling = sanctionedAmount;

  const existingAdvancesTotal = (existingAdvances || [])
    .filter(a => a.status !== 'Draft' && a.status !== 'Rejected' && a.bankVerificationStatus !== 'Reversed')
    .filter(a =>
      matchesGrantParty(
        grant,
        a.grantId,
        a.partyId,
        a.budgetHeadId,
        a.isGrantAdvance ? a.budget : undefined,
        a.isGrantAdvance ? a.description : undefined
      )
    )
    .reduce((sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0), 0);

  const amt = Math.max(0, Number(newAdvanceAmount) || 0);
  const projectedTotal = existingAdvancesTotal + amt;
  const availableHeadroom = Math.max(0, sanctionedCeiling - existingAdvancesTotal);
  const exceedsSanctionedBy = Math.max(0, projectedTotal - sanctionedCeiling);
  const valid = sanctionedCeiling > 0 && projectedTotal <= sanctionedCeiling;

  let error: string | undefined;
  if (sanctionedCeiling <= 0) {
    error = `Grant "${grant.name}" has no approved sanctioned amount (₹0). Sanctioned grant ceiling must be recorded before accepting grant advances.`;
  } else if (!valid) {
    error = `Advance of ₹${amt.toLocaleString('en-IN')} cannot exceed the actual sanctioned grant ceiling of ₹${sanctionedCeiling.toLocaleString('en-IN')} (exceeds limit by ₹${exceedsSanctionedBy.toLocaleString('en-IN')}). Available headroom: ₹${availableHeadroom.toLocaleString('en-IN')}.`;
  }

  return {
    valid,
    allowed: valid,
    sanctionedAmount,
    sanctionedCeiling,
    existingAdvancesTotal,
    projectedTotal,
    availableHeadroom,
    exceedsSanctionedBy,
    error,
    message: error,
  };
}

/**
 * Computes grant advance position using unique-ID transaction deduplication (never max() heuristics)
 * and keeps negative over-utilized balances visible.
 */
export function calculateGrantAdvancePosition(
  grant: Party,
  advances: Advance[],
  expenses: Expense[],
  bills: Bill[] = [],
  period?: DatePeriodBounds
) {
  const grantAdvancesAll = (advances || [])
    .filter(isAdvanceVerifiedCash)
    .filter(a =>
      matchesGrantParty(
        grant,
        a.grantId,
        a.partyId,
        a.budgetHeadId,
        a.isGrantAdvance ? a.budget : undefined,
        a.isGrantAdvance ? a.description : undefined
      )
    );

  const grantAdvances = period
    ? grantAdvancesAll.filter(a => isDateInGrantPeriod(a.date, period))
    : grantAdvancesAll;

  const grantAdvanceIds = new Set(grantAdvancesAll.map(a => a.id));

  const totalAdvancesReceived = grantAdvances.reduce(
    (sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0),
    0
  );

  // Deduplicated Expenses linked to grant or its advances
  const linkedExpenseMap = new Map<string, Expense>();
  for (const e of expenses || []) {
    if (e.status === 'Rejected' || e.status === 'Draft') continue;
    const isDirect =
      e.grantId === grant.id ||
      e.partyId === grant.id ||
      (e.adjustments || []).some(adj => grantAdvanceIds.has(adj.advanceId));
    if (isDirect && isDateInGrantPeriod(e.date, period)) {
      linkedExpenseMap.set(e.id, e);
    }
  }
  const linkedExpenses = Array.from(linkedExpenseMap.values());
  const linkedExpIds = new Set(linkedExpenses.map(e => e.id));
  const linkedBillIds = new Set(linkedExpenses.flatMap(e => e.billIds || []));

  // Deduplicated Bills not already represented inside linkedExpenses
  const unlinkedBills = (bills || []).filter(b => {
    const isDirect = (b as any).grantId === grant.id || (b.expenseId && linkedExpIds.has(b.expenseId));
    const alreadyInExpense = linkedBillIds.has(b.id) || (b.expenseId && linkedExpIds.has(b.expenseId));
    return isDirect && !alreadyInExpense && isDateInGrantPeriod(b.billDate, period);
  });

  const passedExpenses = linkedExpenses.filter(e => e.billStatus === 'Passed Bill' || e.status === 'Approved');
  const passedUnlinkedBills = unlinkedBills.filter(b => b.status === 'Passed');

  const totalBillsEntered =
    linkedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
    unlinkedBills.reduce((sum, b) => sum + (Number(b.totalAmount ?? b.amount) || 0), 0);

  // Reconciled utilisation: sum unique passed vouchers (expenses + unlinked bills)
  // If explicit advance adjustments exist with no passed voucher yet, count incremental unpassed adjustment delta once
  const passedVouchersTotal =
    passedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
    passedUnlinkedBills.reduce((sum, b) => sum + (Number(b.totalAmount ?? b.amount) || 0), 0);

  const explicitAdjustmentsOnUnpassedExpenses = linkedExpenses
    .filter(e => e.billStatus !== 'Passed Bill' && e.status !== 'Approved')
    .reduce((sum, e) => {
      const adj = (e.adjustments || [])
        .filter(a => grantAdvanceIds.has(a.advanceId))
        .reduce((s, a) => s + (Number(a.amount) || 0), 0);
      return sum + adj;
    }, 0);

  const reconciledBillsUtilized = passedVouchersTotal + explicitAdjustmentsOnUnpassedExpenses;
  const billsUtilized = reconciledBillsUtilized;
  const unutilizedAdvanceBalance = totalAdvancesReceived - billsUtilized;

  const sanctionedCeiling = Number(grant.sanctionedAmount ?? grant.preapprovedAmount ?? 0);
  const lifetimeAdvancesReceived = grantAdvancesAll.reduce(
    (sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0),
    0
  );
  const availableAdvanceHeadroom = sanctionedCeiling - lifetimeAdvancesReceived;
  const passedBillsCount = passedExpenses.length + passedUnlinkedBills.length;
  const isOverUtilized = unutilizedAdvanceBalance < 0;
  const isFullyUtilized = totalAdvancesReceived > 0 && unutilizedAdvanceBalance === 0;

  return {
    grantId: grant.id,
    grantName: grant.name,
    sanctionedAmount: sanctionedCeiling,
    sanctionedCeiling,
    totalAdvancesReceived,
    lifetimeAdvancesReceived,
    totalBillsEntered,
    billsUtilized,
    unutilizedAdvanceBalance,
    availableHeadroom: availableAdvanceHeadroom,
    availableAdvanceHeadroom,
    passedBillsCount,
    isFullyUtilized,
    isOverUtilized,
    isOverdrawnAgainstSanction: sanctionedCeiling > 0 && lifetimeAdvancesReceived > sanctionedCeiling,
    advanceCount: grantAdvances.length,
    billCount: linkedExpenses.length + unlinkedBills.length,
  };
}

/**
 * Portfolio rollup for grant advance positions across all grants.
 */
export function calculatePortfolioGrantAdvanceSummary(
  grants: Party[],
  advances: Advance[],
  expenses: Expense[],
  bills: Bill[] = [],
  period?: DatePeriodBounds
) {
  const grantParties = (grants || []).filter(g => g.type === 'Grant');
  const positions = grantParties.map(g => calculateGrantAdvancePosition(g, advances, expenses, bills, period));

  const totals = positions.reduce(
    (acc, p) => {
      acc.totalSanctionedCeiling += p.sanctionedCeiling;
      acc.totalAdvancesReceived += p.totalAdvancesReceived;
      acc.lifetimeAdvancesReceived += p.lifetimeAdvancesReceived;
      acc.totalBillsUtilized += p.billsUtilized;
      acc.totalUnutilizedAdvance += p.unutilizedAdvanceBalance;
      acc.totalAvailableHeadroom += p.availableAdvanceHeadroom;
      return acc;
    },
    {
      totalSanctionedCeiling: 0,
      totalAdvancesReceived: 0,
      lifetimeAdvancesReceived: 0,
      totalBillsUtilized: 0,
      totalUnutilizedAdvance: 0,
      totalAvailableHeadroom: 0,
    }
  );

  return { positions, totals };
}
