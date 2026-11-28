/**
 * SGPC Ledger – Tally Import, Mapping & Accounting Integration 3.0
 *
 * Core orchestration, mandatory import sequence, master/transaction separation,
 * missing-ledger quarantine, import register, and financial statement verification.
 */

export type TallyMasterCategory =
  | 'groups'
  | 'ledgers'
  | 'bank_accounts'
  | 'cash_accounts'
  | 'vendors'
  | 'staff_accounts'
  | 'student_accounts'
  | 'voucher_types'
  | 'cost_centres'
  | 'opening_balances'
  | 'stock_masters';

export type TallyWorkflowStageId =
  | 'master_import'
  | 'master_validation'
  | 'transaction_import'
  | 'transaction_validation'
  | 'historical_analysis'
  | 'account_mapping'
  | 'transaction_reconciliation'
  | 'financial_verification'
  | 'accounting_activation';

export interface TallyWorkflowStage {
  id: TallyWorkflowStageId;
  step: number;
  label: string;
  description: string;
  completed: boolean;
  blockedReason?: string;
}

export interface ImportedTallyMasterRecord {
  id: string;
  guid?: string;
  name: string;
  parentGroup: string;
  category: TallyMasterCategory;
  nature: 'Asset' | 'Liability' | 'Income' | 'Expense' | 'Capital' | 'Other';
  openingBalance: number;
  openingDirection: 'Dr' | 'Cr';
  branchId: string;
  financialYear: string;
  importedAt: string;
  batchId: string;
  isDuplicate?: boolean;
  duplicateOfId?: string;
}

export interface MasterVersionSnapshot {
  versionId: string;
  batchId: string;
  branchId: string;
  financialYear: string;
  createdAt: string;
  createdBy: string;
  recordCount: number;
  masters: ImportedTallyMasterRecord[];
}

export interface ImportedVoucherLedgerEntry {
  ledgerName: string;
  ledgerGuid?: string;
  amount: number;
  direction: 'Dr' | 'Cr';
  costCentre?: string;
  billRef?: string;
}

export interface ImportedTallyVoucherRecord {
  id: string;
  voucherIdentity: string; // Stable Tally GUID or composite key
  voucherNumber: string;
  voucherType: 'Receipt' | 'Payment' | 'Contra' | 'Journal' | 'Purchase' | 'Sales' | string;
  date: string;
  financialYear: string;
  branchId: string;
  narration: string;
  bankRef?: string;
  entries: ImportedVoucherLedgerEntry[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
  isDuplicate?: boolean;
  missingLedgers: string[];
  quarantined: boolean;
  quarantineReason?: string;
  batchId: string;
}

export interface ImportRegisterEntry {
  importRef: string; // e.g., IMP-001
  type: 'Masters' | 'Masters update' | 'Transactions';
  fileName: string;
  branchId: string;
  financialYear: string;
  importedBy: string;
  importedAt: string;
  recordsCount: number;
  failedCount: number;
  status: 'Verified' | 'Pending reconciliation' | 'Pending review' | 'Rolled back' | 'Failed';
  rolledBackAt?: string;
  rolledBackBy?: string;
}

export interface FinancialVerificationCheck {
  id: string;
  label: string;
  requiredResult: string;
  passed: boolean;
  details: string;
  critical: boolean;
}

export interface FinancialVerificationReport {
  generatedAt: string;
  branchId: string;
  financialYear: string;
  checks: FinancialVerificationCheck[];
  criticalDiscrepanciesCount: number;
  canActivateAccounting: boolean;
}

export interface MasterImportOptions {
  importAll: boolean;
  selectedGroups?: string[];
  selectedLedgerNames?: string[];
  updateExisting: boolean;
}

export interface MasterImportResult {
  batchId: string;
  imported: ImportedTallyMasterRecord[];
  updatedCount: number;
  duplicatesDetected: ImportedTallyMasterRecord[];
  snapshot: MasterVersionSnapshot;
  // Explicitly guarantees no transactions or auto-mappings are created
  createdTransactionsCount: 0;
  autoCreatedMappingsCount: 0;
}

/**
 * Classifies a Tally ledger/group into one of the 11 supported master categories.
 */
export function classifyTallyMasterCategory(
  name: string,
  parentGroup: string
): { category: TallyMasterCategory; nature: ImportedTallyMasterRecord['nature'] } {
  const g = (parentGroup || '').toLowerCase();
  const n = (name || '').toLowerCase();

  if (g.includes('bank') || g.includes('od account')) {
    return { category: 'bank_accounts', nature: 'Asset' };
  }
  if (g.includes('cash-in-hand') || g === 'cash' || n === 'cash') {
    return { category: 'cash_accounts', nature: 'Asset' };
  }
  if (g.includes('sundry creditor') || g.includes('supplier') || g.includes('vendor')) {
    return { category: 'vendors', nature: 'Liability' };
  }
  if (g.includes('salary') || g.includes('staff') || g.includes('employee')) {
    return { category: 'staff_accounts', nature: 'Expense' };
  }
  if (g.includes('student') || g.includes('sundry debtor')) {
    return { category: 'student_accounts', nature: 'Asset' };
  }
  if (g.includes('cost centre') || g.includes('department')) {
    return { category: 'cost_centres', nature: 'Other' };
  }
  if (g.includes('stock') || g.includes('inventory')) {
    return { category: 'stock_masters', nature: 'Asset' };
  }
  if (g.includes('income') || g.includes('revenue') || g.includes('fee')) {
    return { category: 'ledgers', nature: 'Income' };
  }
  if (g.includes('expense') || g.includes('indirect') || g.includes('direct')) {
    return { category: 'ledgers', nature: 'Expense' };
  }
  if (g.includes('capital') || g.includes('reserve')) {
    return { category: 'ledgers', nature: 'Capital' };
  }
  if (g.includes('asset') || g.includes('fixed')) {
    return { category: 'ledgers', nature: 'Asset' };
  }
  if (g.includes('liability') || g.includes('loan') || g.includes('duty') || g.includes('tax')) {
    return { category: 'ledgers', nature: 'Liability' };
  }
  return { category: 'ledgers', nature: 'Other' };
}

/**
 * Imports Tally masters into an isolated Master registry.
 * Never creates transactions or ERP account mappings.
 */
export function processTallyMasterImport(params: {
  incoming: Array<{
    guid?: string;
    name: string;
    parentGroup: string;
    openingBalance?: number;
    openingDirection?: 'Dr' | 'Cr';
  }>;
  existingMasters: ImportedTallyMasterRecord[];
  branchId: string;
  financialYear: string;
  batchId: string;
  importedBy: string;
  options?: MasterImportOptions;
}): MasterImportResult {
  const options: MasterImportOptions = params.options ?? {
    importAll: true,
    updateExisting: false,
  };
  const now = new Date().toISOString();

  const filtered = params.incoming.filter((item) => {
    if (options.importAll) return true;
    const groupMatch =
      !options.selectedGroups?.length ||
      options.selectedGroups.includes(item.parentGroup);
    const ledgerMatch =
      !options.selectedLedgerNames?.length ||
      options.selectedLedgerNames.includes(item.name);
    return groupMatch && ledgerMatch;
  });

  const existingByKey = new Map<string, ImportedTallyMasterRecord>();
  for (const m of params.existingMasters) {
    if (m.branchId === params.branchId) {
      existingByKey.set(m.name.trim().toLowerCase(), m);
      if (m.guid) existingByKey.set(`guid:${m.guid}`, m);
    }
  }

  const imported: ImportedTallyMasterRecord[] = [];
  const duplicatesDetected: ImportedTallyMasterRecord[] = [];
  let updatedCount = 0;
  const seenInBatch = new Set<string>();

  for (let i = 0; i < filtered.length; i++) {
    const item = filtered[i];
    const normName = item.name.trim().toLowerCase();
    const guidKey = item.guid ? `guid:${item.guid}` : '';
    const { category, nature } = classifyTallyMasterCategory(item.name, item.parentGroup);

    const isBatchDup = seenInBatch.has(normName) || (guidKey !== '' && seenInBatch.has(guidKey));
    seenInBatch.add(normName);
    if (guidKey) seenInBatch.add(guidKey);

    const existing = (guidKey && existingByKey.get(guidKey)) || existingByKey.get(normName);

    const record: ImportedTallyMasterRecord = {
      id: existing?.id ?? `${params.batchId}-M-${i + 1}`,
      guid: item.guid,
      name: item.name.trim(),
      parentGroup: item.parentGroup.trim(),
      category,
      nature,
      openingBalance: Number(item.openingBalance ?? 0),
      openingDirection: item.openingDirection ?? 'Dr',
      branchId: params.branchId,
      financialYear: params.financialYear,
      importedAt: now,
      batchId: params.batchId,
      isDuplicate: isBatchDup || (Boolean(existing) && !options.updateExisting),
      duplicateOfId: existing?.id,
    };

    if (isBatchDup) {
      duplicatesDetected.push(record);
      continue;
    }

    if (existing) {
      if (options.updateExisting) {
        updatedCount += 1;
        imported.push(record);
      } else {
        duplicatesDetected.push(record);
      }
    } else {
      imported.push(record);
    }
  }

  const snapshot: MasterVersionSnapshot = {
    versionId: `VER-${params.batchId}`,
    batchId: params.batchId,
    branchId: params.branchId,
    financialYear: params.financialYear,
    createdAt: now,
    createdBy: params.importedBy,
    recordCount: imported.length,
    masters: imported,
  };

  return {
    batchId: params.batchId,
    imported,
    updatedCount,
    duplicatesDetected,
    snapshot,
    createdTransactionsCount: 0,
    autoCreatedMappingsCount: 0,
  };
}

export interface TransactionImportResult {
  batchId: string;
  accepted: ImportedTallyVoucherRecord[];
  quarantined: ImportedTallyVoucherRecord[];
  duplicates: ImportedTallyVoucherRecord[];
  unbalanced: ImportedTallyVoucherRecord[];
  missingMasterNames: string[];
  totalDebits: number;
  totalCredits: number;
  canCommit: boolean;
  blockReason?: string;
}

/**
 * Validates and stages Tally transactions against previously imported masters.
 * Blocks commit if no masters have been imported, and quarantines any voucher
 * referencing a missing ledger rather than silently creating an account.
 */
export function processTallyTransactionImport(params: {
  vouchers: Array<{
    voucherIdentity: string;
    voucherNumber: string;
    voucherType: string;
    date: string;
    narration?: string;
    bankRef?: string;
    entries: ImportedVoucherLedgerEntry[];
  }>;
  importedMasters: ImportedTallyMasterRecord[];
  existingVouchers: ImportedTallyVoucherRecord[];
  branchId: string;
  financialYear: string;
  batchId: string;
}): TransactionImportResult {
  const branchMasters = params.importedMasters.filter((m) => m.branchId === params.branchId);
  if (branchMasters.length === 0) {
    return {
      batchId: params.batchId,
      accepted: [],
      quarantined: [],
      duplicates: [],
      unbalanced: [],
      missingMasterNames: [],
      totalDebits: 0,
      totalCredits: 0,
      canCommit: false,
      blockReason: 'Master import must be completed before transaction import can be committed.',
    };
  }

  const masterNames = new Set(branchMasters.map((m) => m.name.trim().toLowerCase()));
  const existingIdentities = new Set(
    params.existingVouchers
      .filter((v) => v.branchId === params.branchId)
      .map((v) => v.voucherIdentity)
  );
  const seenIdentities = new Set<string>();

  const accepted: ImportedTallyVoucherRecord[] = [];
  const quarantined: ImportedTallyVoucherRecord[] = [];
  const duplicates: ImportedTallyVoucherRecord[] = [];
  const unbalanced: ImportedTallyVoucherRecord[] = [];
  const missingMasterSet = new Set<string>();

  let totalDebits = 0;
  let totalCredits = 0;

  for (let i = 0; i < params.vouchers.length; i++) {
    const v = params.vouchers[i];
    const dr = v.entries
      .filter((e) => e.direction === 'Dr')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const cr = v.entries
      .filter((e) => e.direction === 'Cr')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const isBalanced = Math.abs(dr - cr) < 0.01;

    const missing = v.entries
      .map((e) => e.ledgerName.trim())
      .filter((name) => !masterNames.has(name.toLowerCase()));

    for (const m of missing) missingMasterSet.add(m);

    const isDup =
      existingIdentities.has(v.voucherIdentity) || seenIdentities.has(v.voucherIdentity);
    seenIdentities.add(v.voucherIdentity);

    const record: ImportedTallyVoucherRecord = {
      id: `${params.batchId}-V-${i + 1}`,
      voucherIdentity: v.voucherIdentity,
      voucherNumber: v.voucherNumber,
      voucherType: v.voucherType,
      date: v.date,
      financialYear: params.financialYear,
      branchId: params.branchId,
      narration: v.narration ?? '',
      bankRef: v.bankRef,
      entries: v.entries,
      totalDebit: dr,
      totalCredit: cr,
      isBalanced,
      isDuplicate: isDup,
      missingLedgers: Array.from(new Set(missing)),
      quarantined: missing.length > 0 || !isBalanced || isDup,
      quarantineReason: missing.length > 0
        ? `Missing master ledger(s): ${Array.from(new Set(missing)).join(', ')}`
        : !isBalanced
          ? `Unbalanced voucher (Dr ${dr} != Cr ${cr})`
          : isDup
            ? 'Duplicate Tally voucher identity'
            : undefined,
      batchId: params.batchId,
    };

    if (isDup) {
      duplicates.push(record);
    } else if (missing.length > 0) {
      quarantined.push(record);
    } else if (!isBalanced) {
      unbalanced.push(record);
    } else {
      accepted.push(record);
      totalDebits += dr;
      totalCredits += cr;
    }
  }

  return {
    batchId: params.batchId,
    accepted,
    quarantined,
    duplicates,
    unbalanced,
    missingMasterNames: Array.from(missingMasterSet),
    totalDebits,
    totalCredits,
    canCommit: accepted.length > 0 && unbalanced.length === 0,
  };
}

/**
 * Evaluates the 9-stage mandatory Accounting Integration 3.0 workflow.
 */
export function evaluateAccountingWorkflowStages(state: {
  mastersCount: number;
  mastersValidated: boolean;
  vouchersCount: number;
  vouchersValidated: boolean;
  historicalAnalysisDone: boolean;
  approvedMappingsCount: number;
  pendingMappingsCount: number;
  reconciliationDone: boolean;
  financialVerificationPassed: boolean;
  accountingActivated: boolean;
}): TallyWorkflowStage[] {
  const hasMasters = state.mastersCount > 0;
  const hasVouchers = state.vouchersCount > 0;

  return [
    {
      id: 'master_import',
      step: 1,
      label: 'Import Tally Masters',
      description: 'Groups, ledgers and opening balances',
      completed: hasMasters,
    },
    {
      id: 'master_validation',
      step: 2,
      label: 'Validate Accounting Structure',
      description: 'Duplicate accounts and group hierarchy',
      completed: hasMasters && state.mastersValidated,
      blockedReason: !hasMasters ? 'Import Tally Masters first.' : undefined,
    },
    {
      id: 'transaction_import',
      step: 3,
      label: 'Import Tally Transactions',
      description: 'Historical vouchers and individual ledger entries',
      completed: hasMasters && state.mastersValidated && hasVouchers,
      blockedReason:
        !hasMasters || !state.mastersValidated
          ? 'Master Import and Validation must be completed first.'
          : undefined,
    },
    {
      id: 'transaction_validation',
      step: 4,
      label: 'Validate Transactions',
      description: 'Debit-credit parity, duplicates & missing masters',
      completed: hasVouchers && state.vouchersValidated,
      blockedReason: !hasVouchers ? 'Import Tally Transactions first.' : undefined,
    },
    {
      id: 'historical_analysis',
      step: 5,
      label: 'Historical Transaction Analysis',
      description: 'Identify actual usage of imported ledgers',
      completed: hasMasters && hasVouchers && state.historicalAnalysisDone,
      blockedReason:
        !hasMasters || !hasVouchers
          ? 'Both Masters and Transactions must be imported before historical analysis.'
          : undefined,
    },
    {
      id: 'account_mapping',
      step: 6,
      label: 'Review & Approve Mapping',
      description: 'Punjabi budget heads, staff, vendors & bank accounts',
      completed: state.approvedMappingsCount > 0 && state.pendingMappingsCount === 0,
      blockedReason: !state.historicalAnalysisDone
        ? 'Complete Historical Transaction Analysis first.'
        : undefined,
    },
    {
      id: 'transaction_reconciliation',
      step: 7,
      label: 'Transaction Reconciliation',
      description: 'Side-by-side Tally & ERP entry verification',
      completed: state.reconciliationDone,
    },
    {
      id: 'financial_verification',
      step: 8,
      label: 'Reconcile Financial Statements',
      description: 'Day Book, Trial Balance and Balance Sheet',
      completed: state.financialVerificationPassed,
    },
    {
      id: 'accounting_activation',
      step: 9,
      label: 'Activate Accounting Integration',
      description: 'Enable verified financial modules',
      completed: state.accountingActivated && state.financialVerificationPassed,
      blockedReason: !state.financialVerificationPassed
        ? 'Resolve all critical financial discrepancies before activating.'
        : undefined,
    },
  ];
}

/**
 * Generates the comprehensive Financial Statement Verification report
 * required before activating Accounting Management.
 */
export function generateFinancialVerificationReport(params: {
  branchId: string;
  financialYear: string;
  acceptedMastersCount: number;
  importedLedgersCount: number;
  acceptedVouchersCount: number;
  importedVouchersCount: number;
  totalDebit: number;
  totalCredit: number;
  openingBalancesReconciled: boolean;
  closingBalancesReconciled: boolean;
  trialBalanceVerified: boolean;
  balanceSheetVerified: boolean;
  incomeExpenditureVerified: boolean;
  cashBookReconciled: boolean;
  bankBookReconciled: boolean;
  outstandingAdvancesReconciled: boolean;
  budgetUtilisationVerified: boolean;
  unresolvedDuplicatesCount: number;
}): FinancialVerificationReport {
  const debitMatchesCredit = Math.abs(params.totalDebit - params.totalCredit) < 0.01;

  const checks: FinancialVerificationCheck[] = [
    {
      id: 'ledger_count',
      label: 'Imported ledger count',
      requiredResult: 'Matches accepted master records',
      passed: params.importedLedgersCount === params.acceptedMastersCount && params.acceptedMastersCount > 0,
      details: `${params.importedLedgersCount} / ${params.acceptedMastersCount} accepted`,
      critical: true,
    },
    {
      id: 'voucher_count',
      label: 'Imported voucher count',
      requiredResult: 'Matches accepted transaction records',
      passed: params.importedVouchersCount === params.acceptedVouchersCount && params.acceptedVouchersCount > 0,
      details: `${params.importedVouchersCount} / ${params.acceptedVouchersCount} accepted`,
      critical: true,
    },
    {
      id: 'debit_credit_parity',
      label: 'Total debit vs Total credit',
      requiredResult: 'Matches total credit',
      passed: debitMatchesCredit,
      details: `Dr ₹${params.totalDebit.toLocaleString('en-IN')} / Cr ₹${params.totalCredit.toLocaleString('en-IN')}`,
      critical: true,
    },
    {
      id: 'opening_balances',
      label: 'Opening balances',
      requiredResult: 'Reconciled',
      passed: params.openingBalancesReconciled,
      details: params.openingBalancesReconciled ? 'Reconciled' : 'Pending',
      critical: true,
    },
    {
      id: 'closing_balances',
      label: 'Closing balances',
      requiredResult: 'Reconciled',
      passed: params.closingBalancesReconciled,
      details: params.closingBalancesReconciled ? 'Reconciled' : 'Pending',
      critical: true,
    },
    {
      id: 'trial_balance',
      label: 'Trial Balance',
      requiredResult: 'Verified against Tally',
      passed: params.trialBalanceVerified,
      details: params.trialBalanceVerified ? 'Verified' : 'Discrepancy detected',
      critical: true,
    },
    {
      id: 'balance_sheet',
      label: 'Balance Sheet',
      requiredResult: 'Verified against Tally',
      passed: params.balanceSheetVerified,
      details: params.balanceSheetVerified ? 'Verified' : 'Pending',
      critical: true,
    },
    {
      id: 'income_expenditure',
      label: 'Income and Expenditure',
      requiredResult: 'Verified against Tally',
      passed: params.incomeExpenditureVerified,
      details: params.incomeExpenditureVerified ? 'Verified' : 'Pending',
      critical: false,
    },
    {
      id: 'cash_book',
      label: 'Cash Book',
      requiredResult: 'Reconciled',
      passed: params.cashBookReconciled,
      details: params.cashBookReconciled ? 'Reconciled' : 'Pending',
      critical: true,
    },
    {
      id: 'bank_book',
      label: 'Bank Book',
      requiredResult: 'Reconciled',
      passed: params.bankBookReconciled,
      details: params.bankBookReconciled ? 'Reconciled' : 'Pending',
      critical: true,
    },
    {
      id: 'outstanding_advances',
      label: 'Outstanding advances',
      requiredResult: 'Reconciled',
      passed: params.outstandingAdvancesReconciled,
      details: params.outstandingAdvancesReconciled ? 'Reconciled' : 'Pending',
      critical: false,
    },
    {
      id: 'budget_utilisation',
      label: 'Budget utilisation',
      requiredResult: 'Verified',
      passed: params.budgetUtilisationVerified,
      details: params.budgetUtilisationVerified ? 'Verified' : 'Pending',
      critical: false,
    },
    {
      id: 'duplicate_transactions',
      label: 'Duplicate transactions',
      requiredResult: 'Resolved or quarantined',
      passed: params.unresolvedDuplicatesCount === 0,
      details:
        params.unresolvedDuplicatesCount === 0
          ? 'All resolved/quarantined'
          : `${params.unresolvedDuplicatesCount} unresolved`,
      critical: true,
    },
  ];

  const criticalDiscrepanciesCount = checks.filter((c) => c.critical && !c.passed).length;

  return {
    generatedAt: new Date().toISOString(),
    branchId: params.branchId,
    financialYear: params.financialYear,
    checks,
    criticalDiscrepanciesCount,
    canActivateAccounting: criticalDiscrepanciesCount === 0,
  };
}
