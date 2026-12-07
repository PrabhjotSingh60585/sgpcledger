/**
 * SGPC Ledger Desktop 5.0 — Continuous Audit Intelligence & Institutional Task Inbox
 *
 * Scans real institutional datasets (`useData()`) for control findings and
 * aggregates pending work across modules. Findings remain reviewable flags,
 * never automatic accusations or unverified postings.
 */

export interface ContinuousAuditFinding {
  id: string;
  ruleCode?: string;
  fingerprint?: string;
  firstObservedAt?: string;
  lastObservedAt?: string;
  category: 'Duplicate Bill' | 'Approval Control' | 'Unmapped Account' | 'Unreconciled Bank' | 'Cash Custody' | 'Evidence Gap';
  severity: 'Critical' | 'Review' | 'Verified';
  title: string;
  detail: string;
  amount: number;
  sourceRoute: string;
  recordRef: string;
}

export interface ContinuousAuditSummary {
  verifiedCount: number;
  reviewCount: number;
  criticalCount: number;
  evidenceCompletenessPct: number;
  approvalCompliancePct: number;
  bankReconciliationPct: number;
  mappingCompletenessPct: number;
  findings: ContinuousAuditFinding[];
}

export interface InstitutionalTaskItem {
  id: string;
  category: 'Approvals' | 'Financial Exceptions' | 'Academic Tasks' | 'HR' | 'Compliance' | 'System';
  title: string;
  detail: string;
  priority: 'High' | 'Medium' | 'Low';
  route: string;
  count: number;
}

export function runContinuousAuditIntelligence(data: {
  accounts?: any[];
  expenses?: any[];
  purchases?: any[];
  vouchers?: any[];
  bankTransactions?: any[];
  advances?: any[];
  studentReceipts?: any[];
  cashTransactions?: any[];
}): ContinuousAuditSummary {
  const expenses = Array.isArray(data.expenses) ? data.expenses : [];
  const accounts = Array.isArray(data.accounts) ? data.accounts : [];
  const bankTx = Array.isArray(data.bankTransactions) ? data.bankTransactions : [];
  const findings: ContinuousAuditFinding[] = [];

  // 1. Duplicate Bill Detection (same amount + vendor/party + date)
  const seenBills = new Map<string, any>();
  let duplicateCount = 0;
  for (const exp of expenses) {
    const key = `${exp.date || ''}|${Math.round(Number(exp.amount || 0))}|${String(exp.vendorName || exp.paidTo || exp.partyName || '').toLowerCase()}`;
    if (key !== '|0|' && seenBills.has(key)) {
      duplicateCount++;
      findings.push({
        id: `dup_${exp.id || duplicateCount}`,
        category: 'Duplicate Bill',
        severity: 'Critical',
        title: `Possible Duplicate Bill: ₹${Number(exp.amount || 0).toLocaleString('en-IN')}`,
        detail: `${exp.vendorName || exp.paidTo || 'Vendor'} on ${exp.date || 'N/A'} matches an existing entry.`,
        amount: Number(exp.amount || 0),
        sourceRoute: '/dashboard/expenses',
        recordRef: String(exp.billNumber || exp.id || ''),
      });
    } else {
      seenBills.set(key, exp);
    }
  }

  // 2. High-value expenses >= ₹5,000 missing Secretary Education approval or evidence
  let missingApproval = 0;
  let missingEvidence = 0;
  for (const exp of expenses) {
    const amt = Number(exp.amount || 0);
    const status = String(exp.status || '').toLowerCase();
    const hasBill = Boolean(exp.billUrl || exp.attachmentUrl || exp.receiptUrl || exp.billNumber);
    if (!hasBill && amt > 0) missingEvidence++;
    if (amt >= 5000 && !['approved', 'paid', 'settled', 'sanctioned'].includes(status)) {
      missingApproval++;
      findings.push({
        id: `app_${exp.id || missingApproval}`,
        category: 'Approval Control',
        severity: 'Critical',
        title: `Sanction Pending (≥ ₹5,000): ${exp.vendorName || exp.description || 'Expense'}`,
        detail: `Amount ₹${amt.toLocaleString('en-IN')} requires Secretary Education / authorized sanction.`,
        amount: amt,
        sourceRoute: '/dashboard/approvals',
        recordRef: String(exp.id || ''),
      });
    } else if (!hasBill && amt > 500) {
      findings.push({
        id: `evd_${exp.id || missingEvidence}`,
        category: 'Evidence Gap',
        severity: 'Review',
        title: `Missing Supporting Bill: ₹${amt.toLocaleString('en-IN')}`,
        detail: `${exp.description || exp.paidTo || 'Voucher'} has no attached invoice or receipt number.`,
        amount: amt,
        sourceRoute: '/dashboard/expenses',
        recordRef: String(exp.id || ''),
      });
    }
  }

  // 3. Unmapped accounts
  const unmapped = accounts.filter((a) => !a.tallyLedgerName && !a.isTallyMapped && !a.budgetHeadId);
  if (unmapped.length > 0) {
    findings.push({
      id: 'map_unmapped',
      category: 'Unmapped Account',
      severity: 'Review',
      title: `${unmapped.length} Unmapped Ledger Account(s)`,
      detail: 'Link Chart of Accounts heads to Approved Budgets / Tally Ledgers in Account Mapping.',
      amount: 0,
      sourceRoute: '/dashboard/accounting-integration?workspace=tally&tab=account-mapping',
      recordRef: 'Account Mapping',
    });
  }

  // 4. Unreconciled bank lines
  const unmatchedBank = bankTx.filter((b) => !b.reconciled && b.status !== 'reconciled');
  if (unmatchedBank.length > 0) {
    findings.push({
      id: 'bank_unmatched',
      category: 'Unreconciled Bank',
      severity: 'Review',
      title: `${unmatchedBank.length} Unreconciled Bank Transaction(s)`,
      detail: 'Review in 3-Way Tally–ERP–Bank Reconciliation before period closing.',
      amount: unmatchedBank.reduce((s, b) => s + Number(b.amount || 0), 0),
      sourceRoute: '/dashboard/accounting-integration?workspace=tally&tab=three-way-recon',
      recordRef: 'Bank BRS',
    });
  }

  const totalChecked = Math.max(1, expenses.length + accounts.length + bankTx.length);
  const evidencePct = expenses.length ? Math.round(((expenses.length - missingEvidence) / expenses.length) * 100) : 100;
  const approvalPct = expenses.length ? Math.round(((expenses.length - missingApproval) / expenses.length) * 100) : 100;
  const bankPct = bankTx.length ? Math.round(((bankTx.length - unmatchedBank.length) / bankTx.length) * 100) : 100;
  const mappingPct = accounts.length ? Math.round(((accounts.length - unmapped.length) / accounts.length) * 100) : 100;

  const nowIso = new Date().toISOString();
  const dedupedMap = new Map<string, ContinuousAuditFinding>();
  for (const f of findings) {
    const fp = f.fingerprint || `${f.category}:${f.recordRef}:${f.sourceRoute}`;
    if (!dedupedMap.has(fp)) {
      dedupedMap.set(fp, {
        ...f,
        ruleCode: f.ruleCode || f.category.toUpperCase().replace(/\s+/g, '_'),
        fingerprint: fp,
        firstObservedAt: f.firstObservedAt || nowIso,
        lastObservedAt: nowIso,
      });
    }
  }
  const dedupedFindings = Array.from(dedupedMap.values());

  return {
    verifiedCount: Math.max(0, totalChecked - dedupedFindings.length),
    reviewCount: dedupedFindings.filter((f) => f.severity === 'Review').length,
    criticalCount: dedupedFindings.filter((f) => f.severity === 'Critical').length,
    evidenceCompletenessPct: Math.max(0, Math.min(100, evidencePct)),
    approvalCompliancePct: Math.max(0, Math.min(100, approvalPct)),
    bankReconciliationPct: Math.max(0, Math.min(100, bankPct)),
    mappingCompletenessPct: Math.max(0, Math.min(100, mappingPct)),
    findings: dedupedFindings.slice(0, 40),
  };
}

export function buildInstitutionalTaskInbox(params: {
  auditSummary: ContinuousAuditSummary;
  pendingLeavesCount: number;
  pendingSalariesCount: number;
  pendingPurchasesCount: number;
  pendingPapersCount: number;
  localBackupCount: number;
}): InstitutionalTaskItem[] {
  const tasks: InstitutionalTaskItem[] = [];

  if (params.auditSummary.criticalCount > 0) {
    tasks.push({
      id: 'task_audit_crit',
      category: 'Financial Exceptions',
      title: 'Critical Financial & Approval Exceptions',
      detail: 'Duplicate bills or ≥ ₹5,000 sanctions requiring immediate review.',
      priority: 'High',
      route: '/dashboard/approvals',
      count: params.auditSummary.criticalCount,
    });
  }
  if (params.pendingSalariesCount > 0) {
    tasks.push({
      id: 'task_salary',
      category: 'Approvals',
      title: 'Salary Disbursement Verification',
      detail: 'Prepared payroll bills awaiting verification / bank advice.',
      priority: 'High',
      route: '/dashboard/salary',
      count: params.pendingSalariesCount,
    });
  }
  if (params.pendingPurchasesCount > 0) {
    tasks.push({
      id: 'task_purchases',
      category: 'Approvals',
      title: 'Purchase Orders & Vendor Bills Pending',
      detail: 'Purchase requisitions or bills awaiting authorization.',
      priority: 'Medium',
      route: '/dashboard/purchases',
      count: params.pendingPurchasesCount,
    });
  }
  if (params.pendingPapersCount > 0) {
    tasks.push({
      id: 'task_exam_papers',
      category: 'Academic Tasks',
      title: 'Examination Paper Moderation',
      detail: 'Submitted question papers awaiting moderator/principal verification.',
      priority: 'Medium',
      route: '/dashboard/examinations?tab=paper_studio',
      count: params.pendingPapersCount,
    });
  }
  if (params.pendingLeavesCount > 0) {
    tasks.push({
      id: 'task_leaves',
      category: 'HR',
      title: 'Staff Leave Applications Pending',
      detail: 'Submitted staff leave requests awaiting Principal/Branch action.',
      priority: 'Medium',
      route: '/dashboard/leaves',
      count: params.pendingLeavesCount,
    });
  }
  if (params.localBackupCount === 0) {
    tasks.push({
      id: 'task_backup',
      category: 'System',
      title: 'Create Encrypted Desktop Recovery Checkpoint',
      detail: 'No local backup snapshot found on this workstation yet.',
      priority: 'Low',
      route: '/dashboard/desktop-os?tab=backup',
      count: 1,
    });
  }

  return tasks;
}
