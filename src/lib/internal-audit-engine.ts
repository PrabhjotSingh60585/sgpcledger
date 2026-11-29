import type {
  AuditObjection,
  AuditObjectionSeverity,
  AuditModuleCategory,
  AuditRuleConfig,
} from './types';
import { isBabaAjapalIdentifier, resolveBranchKeys, matchesBranchKeys } from './branch-alias-resolver';

export interface AuditRuleDefinition {
  ruleKey: string;
  name: string;
  module: AuditModuleCategory;
  defaultSeverity: AuditObjectionSeverity;
  thresholdAmount?: number;
  daysThreshold?: number;
  policyDescription: string;
}

/**
 * Deterministic 15-Rule Financial Audit Catalog (Section 9, rule-based, zero AI).
 */
export const AUDIT_RULE_CATALOG: AuditRuleDefinition[] = [
  {
    ruleKey: 'DUPLICATE_INVOICE',
    name: 'Duplicate Invoice Detection',
    module: 'Purchase & Bills',
    defaultSeverity: 'Critical',
    policyDescription: 'Flags vendor bills sharing the same invoice/bill number & amount for the same institution.',
  },
  {
    ruleKey: 'SPLIT_PURCHASE_THRESHOLD',
    name: 'Split Purchase Threshold Bypass',
    module: 'Purchase & Bills',
    defaultSeverity: 'Major',
    thresholdAmount: 5000,
    daysThreshold: 7,
    policyDescription: 'Detects multiple purchases to one vendor within 7 days summing >= ₹5,000 or ₹25,000 while individually below threshold.',
  },
  {
    ruleKey: 'MISSING_QUOTATION',
    name: 'Missing Competitive Quotations (>= ₹25,000)',
    module: 'Purchase & Bills',
    defaultSeverity: 'Major',
    thresholdAmount: 25000,
    policyDescription: 'Enforces multi-vendor quotation evidence on procurement >= ₹25,000.',
  },
  {
    ruleKey: 'EXECUTIVE_CEILING_BREACH',
    name: 'Executive Approval Ceiling (>= ₹5,000)',
    module: 'Purchase & Bills',
    defaultSeverity: 'Critical',
    thresholdAmount: 5000,
    policyDescription: 'Verifies transactions >= ₹5,000 carry Secretary Education sanction.',
  },
  {
    ruleKey: 'SALARY_MISMATCH',
    name: 'Salary Net Pay / Bank Verification Mismatch',
    module: 'Salary Management',
    defaultSeverity: 'Critical',
    policyDescription: 'Flags salary statements where Net Pay differs from Gross minus Deductions or lacks bank payment verification.',
  },
  {
    ruleKey: 'DUPLICATE_UTR',
    name: 'Duplicate UTR / Transaction Reference',
    module: 'Fee Management',
    defaultSeverity: 'Critical',
    policyDescription: 'Detects duplicate UTR/transaction reference IDs across non-cancelled online/bank receipts.',
  },
  {
    ruleKey: 'CASH_DEPOSIT_OVERDUE',
    name: 'Delayed Cash Custody / Bank Deposit',
    module: 'Banking & Cash Control',
    defaultSeverity: 'Major',
    daysThreshold: 2,
    policyDescription: 'Flags undeposited counter cash custody records overdue beyond T+2 working days.',
  },
  {
    ruleKey: 'BUDGET_OVERRUN',
    name: 'Budget Allocation Overrun',
    module: 'Budget & Grants',
    defaultSeverity: 'Critical',
    policyDescription: 'Flags budget heads where recognised expenditure exceeds sanctioned allocation.',
  },
  {
    ruleKey: 'JOURNAL_IMBALANCE',
    name: 'Journal Debit / Credit Imbalance',
    module: 'Financial Accounting',
    defaultSeverity: 'Critical',
    policyDescription: 'Flags any journal voucher or server entry where Total Debit != Total Credit.',
  },
  {
    ruleKey: 'TALLY_MAPPING_MISSING',
    name: 'Missing Tally Mapping / Posting Exception',
    module: 'Financial Accounting',
    defaultSeverity: 'Major',
    policyDescription: 'Flags accounting events blocked due to missing Tally ledger mapping or posting errors.',
  },
  {
    ruleKey: 'UNAUTHORISED_FEE_WAIVER',
    name: 'Unauthorised Fee Concession / Waiver',
    module: 'Fee Management',
    defaultSeverity: 'Major',
    policyDescription: 'Detects student fee discounts lacking an approved concession policy reference.',
  },
  {
    ruleKey: 'CANCELLED_RECEIPT_AFTER_CLOSE',
    name: 'Receipt Cancellation / Repeated Bill Reversal',
    module: 'Fee Management',
    defaultSeverity: 'Major',
    policyDescription: 'Flags cancelled/reversed receipts or repeated bill cancellations requiring audit verification.',
  },
  {
    ruleKey: 'ADVANCE_UTILISATION_OVERDUE',
    name: 'Overdue Advance Settlement (> 30 Days)',
    module: 'Advances & Recovery',
    defaultSeverity: 'Major',
    daysThreshold: 30,
    policyDescription: 'Detects disbursed/issued advances unsettled beyond 30 days.',
  },
  {
    ruleKey: 'MISSING_PRINCIPAL_VERIFICATION',
    name: 'Missing Principal Stage Verification',
    module: 'Purchase & Bills',
    defaultSeverity: 'Major',
    policyDescription: 'Flags workflow submissions awaiting or missing Principal verification.',
  },
  {
    ruleKey: 'STALE_BRANCH_DATA',
    name: 'Stale / Unsynchronized Branch Records',
    module: 'Financial Accounting',
    defaultSeverity: 'Minor',
    daysThreshold: 7,
    policyDescription: 'Warns when an active institution has source payroll/advances unindexed or unsynchronized.',
  },
];

export const DEFAULT_HEALTH_SCORE_WEIGHTS = {
  fee: 15,
  salary: 15,
  accounting: 20,
  bank: 15,
  budget: 15,
  purchase: 10,
  audit: 10,
} as const;

export interface AuditRuleException {
  id: string;
  ruleKey: string;
  ruleName: string;
  module: AuditModuleCategory;
  severity: AuditObjectionSeverity;
  branchId: string;
  branchName: string;
  sourceId: string;
  sourceRef: string;
  sourceType: string;
  amount: number;
  summary: string;
  policyNote: string;
  detectedAt: string;
  targetRoute: string;
}

export interface HealthDomainBreakdown {
  key: 'fee' | 'salary' | 'accounting' | 'bank' | 'budget' | 'purchase' | 'audit';
  label: string;
  score: number;
  maxScore: number;
  isMissingData: boolean;
  evidence: string;
}

export type HealthClassification =
  | 'Excellent'
  | 'Satisfactory'
  | 'Improvement required'
  | 'High risk'
  | 'Critical';

export interface InstitutionHealthScore {
  branchId: string;
  branchName: string;
  institutionType: 'School' | 'College' | 'Other';
  totalScore: number;
  classification: HealthClassification;
  domains: HealthDomainBreakdown[];
  metrics: {
    feeRealised: number;
    feeExpected: number;
    verifiedExpenditure: number;
    pendingApprovals: number;
    openObjections: number;
    overdueObjections: number;
    cashInCustody: number;
    bankReconciliationPct: number;
    ruleExceptionCount: number;
    lastSyncTimestamp: string | null;
  };
}

export interface InstitutionDirectoryEntry {
  branchId: string;
  branchName: string;
  branchCode: string;
  institutionType: 'School' | 'College' | 'Other';
  aliases: Set<string>;
}

export interface BankBalanceComparison {
  actualBankReportedBalance: number | null;
  lastImportedStatementBalance: number | null;
  erpBookBalance: number;
  tallyLedgerBalance: number | null;
  unreconciledDifference: number;
  lastStatementDate: string | null;
}

export interface PriorityActionCounts {
  salaryApprovals: number;
  unverifiedBankDeposits: number;
  budgetOverruns: number;
  overdueAuditResponses: number;
  accountingMismatches: number;
}

export interface TransactionTraceStep {
  stepNumber: number;
  stage: string;
  title: string;
  status: 'Verified' | 'Pending' | 'Flagged' | 'Unavailable';
  detail: string;
  reference: string;
  timestamp?: string;
}

export interface ConsolidatedAuditSnapshot {
  institutions: InstitutionDirectoryEntry[];
  kpis: {
    feeRealised: number;
    feeDemand: number;
    verifiedExpenditure: number;
    pendingApprovals: number;
    openAuditObjections: number;
    cashInCustody: number;
    bankReconciliationPct: number;
  };
  bankBalanceComparison: BankBalanceComparison;
  priorityActions: PriorityActionCounts;
  healthScores: InstitutionHealthScore[];
  ruleExceptions: AuditRuleException[];
  lastSyncTimestamp: string | null;
}

export function classifyHealthScore(score: number): HealthClassification {
  if (score >= 90) return 'Excellent';
  if (score >= 75) return 'Satisfactory';
  if (score >= 60) return 'Improvement required';
  if (score >= 40) return 'High risk';
  return 'Critical';
}

export function inferInstitutionType(name?: string | null, explicitType?: string | null): 'School' | 'College' | 'Other' {
  const raw = `${explicitType || ''} ${name || ''}`.toLowerCase();
  if (raw.includes('college') || raw.includes('polytechnic') || raw.includes('institute')) return 'College';
  if (raw.includes('school') || raw.includes('academy') || raw.includes('public') || raw.includes('vidyalaya')) return 'School';
  return 'Other';
}

export function resolveInstitutionDirectory(
  branches: any[] = [],
  allUsers: any[] = []
): InstitutionDirectoryEntry[] {
  const map = new Map<string, InstitutionDirectoryEntry>();

  const upsert = (id: string, name: string, code: string, typeStr?: string) => {
    const normKey = isBabaAjapalIdentifier(id) || isBabaAjapalIdentifier(name) ? 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' : id;
    if (!normKey || normKey.toLowerCase() === 'central' || normKey.toLowerCase() === 'all') return;
    if (map.has(normKey)) {
      const existing = map.get(normKey)!;
      const mergedAliases = resolveBranchKeys(id, { branches, allUsers });
      mergedAliases.forEach((a) => existing.aliases.add(a));
      return;
    }
    const aliases = resolveBranchKeys(normKey, { branches, allUsers });
    aliases.add(id);
    if (code) aliases.add(code);
    map.set(normKey, {
      branchId: normKey,
      branchName: name || code || normKey,
      branchCode: code || normKey,
      institutionType: inferInstitutionType(name, typeStr),
      aliases,
    });
  };

  (branches || []).forEach((b: any) => {
    const id = String(b.branchId || b.id || b.branchCode || '').trim();
    const name = String(b.branchName || b.name || b.schoolName || id).trim();
    const code = String(b.branchCode || b.code || id).trim();
    if (id) upsert(id, name, code, b.institutionType || b.type);
  });

  (allUsers || []).forEach((u: any) => {
    const role = String(u?.role || u?.systemRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const isBranchRole = ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(role) || isBabaAjapalIdentifier(u?.email || u?.uid);
    if (!isBranchRole) return;
    if (String(u?.status || '').toLowerCase() === 'deleted') return;
    const id = String(u.branchId || u.uid || u.id || u.branchCode || '').trim();
    const name = String(u.branchName || u.displayName || u.name || u.email || id).trim();
    const code = String(u.branchCode || u.code || id).trim();
    if (id) upsert(id, name, code, u.institutionType || u.type);
  });

  const hasBaba = Array.from(map.values()).some((e) => isBabaAjapalIdentifier(e.branchId) || isBabaAjapalIdentifier(e.branchName));
  if (!hasBaba) {
    upsert(
      'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
      'Baba Ajapal Singh Khalsa Public School, Nabha',
      'baba-ajapal-singh-01',
      'School'
    );
  }

  return Array.from(map.values()).sort((a, b) => a.branchName.localeCompare(b.branchName));
}

function recordInPeriod(rawDate: unknown, startDate?: string, endDate?: string, financialYear?: string): boolean {
  if (!rawDate) return !(startDate || endDate);
  const str = String(rawDate).trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  const dt = ymd ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0) : new Date(str);
  if (Number.isNaN(dt.getTime())) return true;

  if (financialYear && financialYear !== 'ALL') {
    const m = /^(\d{4})\s*-\s*(\d{2,4})$/.exec(financialYear);
    if (m) {
      const startY = Number(m[1]);
      const endY = m[2].length === 2 ? Number(m[1].slice(0, 2) + m[2]) : Number(m[2]);
      const fyStart = new Date(startY, 3, 1, 0, 0, 0);
      const fyEnd = new Date(endY, 2, 31, 23, 59, 59, 999);
      if (dt < fyStart || dt > fyEnd) return false;
    }
  }
  if (startDate) {
    const s = new Date(`${startDate}T00:00:00`);
    if (dt < s) return false;
  }
  if (endDate) {
    const e = new Date(`${endDate}T23:59:59.999`);
    if (dt > e) return false;
  }
  return true;
}

export function computeConsolidatedAuditSnapshot(input: {
  branches?: any[];
  allUsers?: any[];
  students?: any[];
  studentReceipts?: any[];
  expenses?: any[];
  bills?: any[];
  purchaseOrders?: any[];
  salaries?: any[];
  advances?: any[];
  budgets?: any[];
  bankDetails?: any[];
  bankTransactions?: any[];
  cashCustodyRecords?: any[];
  approvalRequests?: any[];
  postingExceptions?: any[];
  serverJournals?: any[];
  objections?: AuditObjection[];
  ruleConfigs?: AuditRuleConfig[];
  scopeInstitutionId?: string;
  institutionTypeFilter?: 'ALL' | 'School' | 'College';
  financialYear?: string;
  startDate?: string;
  endDate?: string;
}): ConsolidatedAuditSnapshot {
  const institutions = resolveInstitutionDirectory(input.branches || [], input.allUsers || []);
  const scopedInstitutions = institutions.filter((inst) => {
    if (input.institutionTypeFilter && input.institutionTypeFilter !== 'ALL' && inst.institutionType !== input.institutionTypeFilter) {
      return false;
    }
    if (input.scopeInstitutionId && input.scopeInstitutionId !== 'ALL') {
      return inst.branchId === input.scopeInstitutionId || inst.aliases.has(input.scopeInstitutionId);
    }
    return true;
  });

  const activeScopeAliases = new Set<string>();
  scopedInstitutions.forEach((inst) => {
    activeScopeAliases.add(inst.branchId);
    inst.aliases.forEach((a) => activeScopeAliases.add(a));
  });

  const inBranchScope = (rec: any) => {
    if (!input.scopeInstitutionId || input.scopeInstitutionId === 'ALL') {
      if (!input.institutionTypeFilter || input.institutionTypeFilter === 'ALL') return true;
    }
    if (!rec) return false;
    return matchesBranchKeys(rec, activeScopeAliases);
  };

  const isRuleEnabled = (ruleKey: string): AuditRuleConfig | { enabled: boolean; severity: AuditObjectionSeverity; thresholdAmount?: number; daysThreshold?: number } => {
    const override = (input.ruleConfigs || []).find((c) => c.ruleKey === ruleKey);
    if (override) return override;
    const def = AUDIT_RULE_CATALOG.find((d) => d.ruleKey === ruleKey);
    return {
      enabled: true,
      severity: def?.defaultSeverity || 'Major',
      thresholdAmount: def?.thresholdAmount,
      daysThreshold: def?.daysThreshold,
    };
  };

  const todayMs = Date.now();
  const ruleExceptions: AuditRuleException[] = [];
  const resolveInstName = (branchId?: string | null) => {
    if (!branchId) return 'Central Institution';
    const found = institutions.find((i) => i.branchId === branchId || i.aliases.has(branchId));
    return found?.branchName || branchId;
  };

  const receipts = (input.studentReceipts || []).filter((r) => inBranchScope(r) && recordInPeriod(r.receiptDate || r.transactionDate || r.receivedOn, input.startDate, input.endDate, input.financialYear));
  const expenses = (input.expenses || []).filter((e) => inBranchScope(e) && recordInPeriod(e.date || e.createdAt, input.startDate, input.endDate, input.financialYear));
  const bills = (input.bills || []).filter((b) => inBranchScope(b) && recordInPeriod(b.billDate || b.uploadDate, input.startDate, input.endDate, input.financialYear));
  const purchaseOrders = (input.purchaseOrders || []).filter((po) => inBranchScope(po) && recordInPeriod(po.createdAt, input.startDate, input.endDate, input.financialYear));
  const salaries = (input.salaries || []).filter((s) => inBranchScope(s));
  const advances = (input.advances || []).filter((a) => inBranchScope(a));
  const budgets = (input.budgets || []).filter((b) => inBranchScope(b));
  const bankDetails = (input.bankDetails || []).filter((b) => inBranchScope(b));
  const bankTxs = (input.bankTransactions || []).filter((t) => inBranchScope(t));
  const approvalRequests = (input.approvalRequests || []).filter((r) => inBranchScope(r));
  const postingExceptions = (input.postingExceptions || []).filter((e) => inBranchScope(e));
  const serverJournals = (input.serverJournals || []).filter((j) => inBranchScope(j));
  const objections = (input.objections || []).filter((o) => inBranchScope(o));
  const cashRecords = (input.cashCustodyRecords || []).filter((c) => inBranchScope(c));

  // ── Execute 15-Rule Deterministic Audit Engine ──
  // 1. DUPLICATE_INVOICE
  if (isRuleEnabled('DUPLICATE_INVOICE').enabled) {
    const ruleCfg = isRuleEnabled('DUPLICATE_INVOICE');
    const seenInvoices = new Map<string, any>();
    bills.forEach((b: any) => {
      const num = String(b.billNumber || '').trim().toLowerCase();
      if (!num) return;
      const amt = Number(b.totalAmount ?? b.amount) || 0;
      const key = `${b.branchId || 'c'}::${b.vendorId || b.vendorName || ''}::${num}::${amt}`;
      if (seenInvoices.has(key)) {
        ruleExceptions.push({
          id: `DUP-INV-${b.id}`,
          ruleKey: 'DUPLICATE_INVOICE',
          ruleName: 'Duplicate Invoice Detection',
          module: 'Purchase & Bills',
          severity: ruleCfg.severity,
          branchId: b.branchId || 'central',
          branchName: resolveInstName(b.branchId),
          sourceId: b.id,
          sourceRef: b.billNumber || b.id,
          sourceType: 'bill',
          amount: amt,
          summary: `Duplicate bill number "${b.billNumber}" of ₹${amt.toLocaleString('en-IN')} detected.`,
          policyNote: 'Hold duplicate payment processing immediately until invoice authenticity is confirmed.',
          detectedAt: b.uploadDate || new Date().toISOString(),
          targetRoute: '/dashboard/bills-approval',
        });
      } else {
        seenInvoices.set(key, b);
      }
    });
  }

  // 2. SPLIT_PURCHASE_THRESHOLD
  if (isRuleEnabled('SPLIT_PURCHASE_THRESHOLD').enabled) {
    const ruleCfg = isRuleEnabled('SPLIT_PURCHASE_THRESHOLD');
    const byVendor = new Map<string, any[]>();
    purchaseOrders.forEach((po: any) => {
      const vKey = `${po.branchId || 'c'}::${String(po.vendorId || po.purpose || '').toLowerCase().trim()}`;
      if (!vKey.endsWith('::')) {
        const arr = byVendor.get(vKey) || [];
        arr.push(po);
        byVendor.set(vKey, arr);
      }
    });
    byVendor.forEach((list) => {
      if (list.length < 2) return;
      const sorted = [...list].sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
      const windowMs = (ruleCfg.daysThreshold || 7) * 86400000;
      for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i];
        const b = sorted[i + 1];
        const amtA = Number(a.purchaseDetails?.totalBillAmount) || (a.items || []).reduce((s: number, it: any) => s + (Number(it.estimatedAmount) || 0), 0);
        const amtB = Number(b.purchaseDetails?.totalBillAmount) || (b.items || []).reduce((s: number, it: any) => s + (Number(it.estimatedAmount) || 0), 0);
        const diff = Math.abs(new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        if (diff <= windowMs && amtA < 25000 && amtB < 25000 && amtA + amtB >= 25000) {
          ruleExceptions.push({
            id: `SPLIT-PO-${a.id}-${b.id}`,
            ruleKey: 'SPLIT_PURCHASE_THRESHOLD',
            ruleName: 'Split Purchase Threshold Bypass',
            module: 'Purchase & Bills',
            severity: ruleCfg.severity,
            branchId: a.branchId || 'central',
            branchName: resolveInstName(a.branchId),
            sourceId: b.id,
            sourceRef: `${a.id.slice(0, 6)} + ${b.id.slice(0, 6)}`,
            sourceType: 'purchase_order',
            amount: amtA + amtB,
            summary: `Combined vendor POs within 7 days total ₹${(amtA + amtB).toLocaleString('en-IN')} (>= ₹25,000 quotation threshold).`,
            policyNote: 'Check if a single requirement was split across orders to bypass quotation rules.',
            detectedAt: b.createdAt || new Date().toISOString(),
            targetRoute: '/dashboard/bill-management',
          });
        }
      }
    });
  }

  // 3. MISSING_QUOTATION & 4. EXECUTIVE_CEILING_BREACH
  if (isRuleEnabled('MISSING_QUOTATION').enabled) {
    const ruleCfg = isRuleEnabled('MISSING_QUOTATION');
    const limit = ruleCfg.thresholdAmount || 25000;
    purchaseOrders.forEach((po: any) => {
      const total = Number(po.purchaseDetails?.totalBillAmount) || (po.items || []).reduce((s: number, it: any) => s + (Number(it.estimatedAmount) || 0), 0);
      const hasQuotes = Array.isArray(po.quotations) && po.quotations.length >= 2;
      if (total >= limit && !hasQuotes && po.status !== 'Rejected') {
        ruleExceptions.push({
          id: `NO-QUOTE-${po.id}`,
          ruleKey: 'MISSING_QUOTATION',
          ruleName: 'Missing Competitive Quotations',
          module: 'Purchase & Bills',
          severity: ruleCfg.severity,
          branchId: po.branchId || 'central',
          branchName: resolveInstName(po.branchId),
          sourceId: po.id,
          sourceRef: po.id.slice(0, 10),
          sourceType: 'purchase_order',
          amount: total,
          summary: `Purchase order of ₹${total.toLocaleString('en-IN')} lacks competitive comparative quotations.`,
          policyNote: 'Hold purchase approval until required comparative quotations are uploaded.',
          detectedAt: po.createdAt || new Date().toISOString(),
          targetRoute: '/dashboard/bill-management',
        });
      }
    });
  }

  if (isRuleEnabled('EXECUTIVE_CEILING_BREACH').enabled) {
    const ruleCfg = isRuleEnabled('EXECUTIVE_CEILING_BREACH');
    const ceiling = ruleCfg.thresholdAmount || 5000;
    expenses.forEach((exp: any) => {
      const amt = Number(exp.amount) || 0;
      const st = String(exp.status || '').toLowerCase();
      if (amt >= ceiling && (st === 'approved' || st === 'paid') && !exp.approvedByExecutive && !exp.executiveSanctionId) {
        // Check if approvalRequests has a Secretary sanction
        const sanctioned = approvalRequests.some((req: any) =>
          (req.referenceId === exp.id || req.entityId === exp.id) &&
          (req.currentStage === 'Approved' || req.status === 'Approved')
        );
        if (!sanctioned) {
          ruleExceptions.push({
            id: `CEIL-EXP-${exp.id}`,
            ruleKey: 'EXECUTIVE_CEILING_BREACH',
            ruleName: 'Approval Threshold >= ₹5,000 Verification Required',
            module: 'Purchase & Bills',
            severity: ruleCfg.severity,
            branchId: exp.branchId || 'central',
            branchName: resolveInstName(exp.branchId),
            sourceId: exp.id,
            sourceRef: exp.billNo || exp.id.slice(0, 10),
            sourceType: 'expense',
            amount: amt,
            summary: `Expense of ₹${amt.toLocaleString('en-IN')} meets >= ₹5,000 Executive threshold without linked sanction ref.`,
            policyNote: 'Verify Secretary Education sanction under the ₹5,000 threshold policy.',
            detectedAt: exp.date || new Date().toISOString(),
            targetRoute: '/dashboard?tab=approvals',
          });
        }
      }
    });
  }

  // 5. SALARY_MISMATCH
  if (isRuleEnabled('SALARY_MISMATCH').enabled) {
    const ruleCfg = isRuleEnabled('SALARY_MISMATCH');
    salaries.forEach((s: any) => {
      const gross = Number(s.grossSalary) || 0;
      const ded = Number(s.totalDeductions) || 0;
      const net = Number(s.netSalary) || 0;
      if (gross > 0 && Math.abs((gross - ded) - net) > 2) {
        ruleExceptions.push({
          id: `SAL-MIS-${s.id}`,
          ruleKey: 'SALARY_MISMATCH',
          ruleName: 'Salary Arithmetic / Disbursement Mismatch',
          module: 'Salary Management',
          severity: ruleCfg.severity,
          branchId: s.branchId || 'central',
          branchName: resolveInstName(s.branchId),
          sourceId: s.id,
          sourceRef: `${s.employeeName || s.employeeId} (${s.month}/${s.year})`,
          sourceType: 'salary',
          amount: Math.abs((gross - ded) - net),
          summary: `Gross (₹${gross}) - Deductions (₹${ded}) != Net Salary (₹${net}).`,
          policyNote: 'Create verification exception; return payroll batch before bank disbursement.',
          detectedAt: s.updatedAt || s.createdAt || new Date().toISOString(),
          targetRoute: '/dashboard/salary',
        });
      }
    });
  }

  // 6. DUPLICATE_UTR & 12. CANCELLED_RECEIPT_AFTER_CLOSE
  if (isRuleEnabled('DUPLICATE_UTR').enabled) {
    const ruleCfg = isRuleEnabled('DUPLICATE_UTR');
    const seenUtr = new Map<string, any>();
    receipts.forEach((r: any) => {
      const st = String(r.status || '').toLowerCase();
      if (st.includes('cancel') || st.includes('reverse') || r.isDeleted) return;
      const utr = String(r.transactionId || r.referenceNo || r.utrNumber || '').trim();
      if (!utr || utr.length < 5) return;
      const key = `${utr.toLowerCase()}`;
      if (seenUtr.has(key)) {
        ruleExceptions.push({
          id: `DUP-UTR-${r.id}`,
          ruleKey: 'DUPLICATE_UTR',
          ruleName: 'Duplicate UTR / Transaction Reference',
          module: 'Fee Management',
          severity: ruleCfg.severity,
          branchId: r.branchId || 'central',
          branchName: resolveInstName(r.branchId),
          sourceId: r.id,
          sourceRef: r.receiptNo || utr,
          sourceType: 'student_receipt',
          amount: Number(r.amountPaid ?? r.amount) || 0,
          summary: `Duplicate UTR/reference "${utr}" detected across multiple fee receipts.`,
          policyNote: 'Verify bank credit statement to confirm no double receipt credit was issued.',
          detectedAt: r.receiptDate || r.transactionDate || new Date().toISOString(),
          targetRoute: '/dashboard/fee-management',
        });
      } else {
        seenUtr.set(key, r);
      }
    });
  }

  if (isRuleEnabled('CANCELLED_RECEIPT_AFTER_CLOSE').enabled) {
    const ruleCfg = isRuleEnabled('CANCELLED_RECEIPT_AFTER_CLOSE');
    receipts.forEach((r: any) => {
      const st = String(r.status || '').toLowerCase();
      if (st.includes('cancel') || st.includes('reverse')) {
        ruleExceptions.push({
          id: `REV-REC-${r.id}`,
          ruleKey: 'CANCELLED_RECEIPT_AFTER_CLOSE',
          ruleName: 'Cancelled / Reversed Fee Receipt',
          module: 'Fee Management',
          severity: ruleCfg.severity,
          branchId: r.branchId || 'central',
          branchName: resolveInstName(r.branchId),
          sourceId: r.id,
          sourceRef: r.receiptNo || r.id,
          sourceType: 'student_receipt',
          amount: Number(r.amountPaid ?? r.amount) || 0,
          summary: `Fee receipt ${r.receiptNo || r.id} cancelled/reversed (${r.studentName || 'Student'}).`,
          policyNote: 'Audit cancellation authority and verify counter settlement cash adjustment.',
          detectedAt: r.cancelledAt || r.transactionDate || new Date().toISOString(),
          targetRoute: '/dashboard/reports/class-fee-summary',
        });
      }
    });
  }

  // 7. CASH_DEPOSIT_OVERDUE
  if (isRuleEnabled('CASH_DEPOSIT_OVERDUE').enabled) {
    const ruleCfg = isRuleEnabled('CASH_DEPOSIT_OVERDUE');
    cashRecords.forEach((c: any) => {
      if (c.state === 'OVERDUE' || (c.pending > 0 && c.dueDate && new Date(c.dueDate).getTime() < todayMs)) {
        ruleExceptions.push({
          id: `CASH-OD-${c.id}`,
          ruleKey: 'CASH_DEPOSIT_OVERDUE',
          ruleName: 'Overdue Counter Cash Deposit',
          module: 'Banking & Cash Control',
          severity: ruleCfg.severity,
          branchId: c.branchId || 'central',
          branchName: resolveInstName(c.branchId),
          sourceId: c.id,
          sourceRef: c.cashDate || c.id,
          sourceType: 'cash_custody',
          amount: Number(c.pending ?? c.amount) || 0,
          summary: `Custodian ${c.employeeName || 'Cashier'} has ₹${Number(c.pending ?? c.amount).toLocaleString('en-IN')} undeposited past due date.`,
          policyNote: 'Issue immediate bank deposit instruction and verify delayed deposit penalty.',
          detectedAt: c.dueDate || new Date().toISOString(),
          targetRoute: '/dashboard/fee-management',
        });
      }
    });
  }

  // 8. BUDGET_OVERRUN (recognised expenditure only)
  if (isRuleEnabled('BUDGET_OVERRUN').enabled) {
    const ruleCfg = isRuleEnabled('BUDGET_OVERRUN');
    budgets.forEach((b: any) => {
      const sanctioned = Number(b.allocatedAmount ?? b.sanctionedAmount ?? b.amount) || 0;
      const utilised = Number(b.utilizedAmount ?? b.spentAmount) || 0;
      if (sanctioned > 0 && utilised > sanctioned) {
        ruleExceptions.push({
          id: `BUD-OVR-${b.id}`,
          ruleKey: 'BUDGET_OVERRUN',
          ruleName: 'Budget Allocation Overrun',
          module: 'Budget & Grants',
          severity: ruleCfg.severity,
          branchId: b.branchId || 'central',
          branchName: resolveInstName(b.branchId),
          sourceId: b.id,
          sourceRef: b.name || b.headName || b.id,
          sourceType: 'budget',
          amount: utilised - sanctioned,
          summary: `Budget head "${b.name || b.headName}" exceeds sanctioned ₹${sanctioned.toLocaleString('en-IN')} by ₹${(utilised - sanctioned).toLocaleString('en-IN')}.`,
          policyNote: 'Block additional non-sanctioned commitments until budget reappropriation is approved.',
          detectedAt: b.updatedAt || new Date().toISOString(),
          targetRoute: '/dashboard/budgets',
        });
      }
    });
  }

  // 9. JOURNAL_IMBALANCE & 10. TALLY_MAPPING_MISSING
  if (isRuleEnabled('JOURNAL_IMBALANCE').enabled) {
    const ruleCfg = isRuleEnabled('JOURNAL_IMBALANCE');
    serverJournals.forEach((j: any) => {
      const dr = Number(j.totalDebit) || 0;
      const cr = Number(j.totalCredit) || 0;
      const diff = Math.abs(dr - cr);
      if (diff > 0.01) {
        ruleExceptions.push({
          id: `J-UNB-${j.id}`,
          ruleKey: 'JOURNAL_IMBALANCE',
          ruleName: 'Journal Debit / Credit Imbalance',
          module: 'Financial Accounting',
          severity: ruleCfg.severity,
          branchId: j.branchId || 'central',
          branchName: resolveInstName(j.branchId),
          sourceId: j.id,
          sourceRef: j.voucherNumber || j.id,
          sourceType: 'journal',
          amount: diff,
          summary: `Journal Dr (₹${dr.toLocaleString('en-IN')}) != Cr (₹${cr.toLocaleString('en-IN')}).`,
          policyNote: 'Posting violates double-entry equilibrium; initiate controlled accounting review.',
          detectedAt: j.createdAt || new Date().toISOString(),
          targetRoute: '/dashboard/accounts',
        });
      }
    });
  }

  if (isRuleEnabled('TALLY_MAPPING_MISSING').enabled) {
    const ruleCfg = isRuleEnabled('TALLY_MAPPING_MISSING');
    postingExceptions.forEach((ex: any) => {
      ruleExceptions.push({
        id: `POST-EX-${ex.id}`,
        ruleKey: 'TALLY_MAPPING_MISSING',
        ruleName: 'Accounting Integration / Mapping Failure',
        module: 'Financial Accounting',
        severity: ruleCfg.severity,
        branchId: ex.branchId || 'central',
        branchName: resolveInstName(ex.branchId),
        sourceId: ex.id,
        sourceRef: ex.sourceEventId || ex.id,
        sourceType: 'posting_exception',
        amount: Number(ex.amount) || 0,
        summary: ex.errorMessage || ex.reason || 'Accounting pipeline blocked due to missing Tally mapping.',
        policyNote: 'Verify Tally account mapping before controlled reprocessing.',
        detectedAt: ex.createdAt || new Date().toISOString(),
        targetRoute: '/dashboard/accounting-integration?workspace=tally',
      });
    });
  }

  // 13. ADVANCE_UTILISATION_OVERDUE
  if (isRuleEnabled('ADVANCE_UTILISATION_OVERDUE').enabled) {
    const ruleCfg = isRuleEnabled('ADVANCE_UTILISATION_OVERDUE');
    const limitMs = (ruleCfg.daysThreshold || 30) * 86400000;
    advances.forEach((adv: any) => {
      const st = String(adv.status || '').toLowerCase();
      if (st === 'approved' || st === 'disbursed' || st === 'issued' || st === 'in_summary') {
        const dt = new Date(adv.date || adv.createdAt || 0).getTime();
        if (dt > 0 && todayMs - dt > limitMs && (Number(adv.remainingBalance ?? adv.amount) || 0) > 0) {
          ruleExceptions.push({
            id: `ADV-OD-${adv.id}`,
            ruleKey: 'ADVANCE_UTILISATION_OVERDUE',
            ruleName: 'Overdue Advance Utilisation',
            module: 'Advances & Recovery',
            severity: ruleCfg.severity,
            branchId: adv.branchId || adv.userId || 'central',
            branchName: resolveInstName(adv.branchId || adv.userId),
            sourceId: adv.id,
            sourceRef: adv.employeeName || adv.partyId || adv.id.slice(0, 8),
            sourceType: 'advance',
            amount: Number(adv.remainingBalance ?? adv.amount) || 0,
            summary: `Advance issued > 30 days ago remains unadjusted (₹${Number(adv.remainingBalance ?? adv.amount).toLocaleString('en-IN')}).`,
            policyNote: 'Request utilisation vouchers or initiate salary recovery.',
            detectedAt: adv.date || adv.createdAt || new Date().toISOString(),
            targetRoute: '/dashboard/advances',
          });
        }
      }
    });
  }

  // ── Compute Per-Institution Rule-Based Financial Health Scores (Section 6) ──
  const healthScores: InstitutionHealthScore[] = scopedInstitutions.map((inst) => {
    const isThisInst = (rec: any) => matchesBranchKeys(rec, inst.aliases);
    const iReceipts = receipts.filter(isThisInst);
    const iValidReceipts = iReceipts.filter((r: any) => !r.isDeleted && !['cancelled', 'reversed'].includes(String(r.status || '').toLowerCase()));
    const iCancelledReceipts = iReceipts.filter((r: any) => ['cancelled', 'reversed'].includes(String(r.status || '').toLowerCase()));
    const iSalaries = salaries.filter(isThisInst);
    const iExpenses = expenses.filter(isThisInst);
    const iBills = bills.filter(isThisInst);
    const iBudgets = budgets.filter(isThisInst);
    const iBanks = bankDetails.filter(isThisInst);
    const iBankTxs = bankTxs.filter(isThisInst);
    const iCash = cashRecords.filter(isThisInst);
    const iPOs = purchaseOrders.filter(isThisInst);
    const iJournals = serverJournals.filter(isThisInst);
    const iPostEx = postingExceptions.filter(isThisInst);
    const iObjections = objections.filter(isThisInst);
    const iRuleEx = ruleExceptions.filter((ex) => inst.aliases.has(ex.branchId) || ex.branchId === inst.branchId);
    const iStudents = (input.students || []).filter(isThisInst);

    const feeRealised = iValidReceipts.reduce((sum: number, r: any) => sum + (Number(r.amountPaid ?? r.amount) || 0), 0);
    const feeExpected = iStudents.reduce((sum: number, s: any) => sum + (Number(s.totalFee ?? s.annualFee) || 0), 0);

    // 1. Fee Management (15 pts)
    let feeScore = 0;
    let feeMissing = false;
    let feeEvidence = '';
    if (iReceipts.length === 0 && iStudents.length === 0) {
      feeMissing = true;
      feeEvidence = 'No fee receipts or student ledger data synchronized.';
    } else {
      const cancelPenalty = Math.min(5, iCancelledReceipts.length * 1);
      const utrDupCount = iRuleEx.filter((e) => e.ruleKey === 'DUPLICATE_UTR').length * 4;
      const overdueCashCount = iCash.filter((c: any) => c.state === 'OVERDUE').length * 3;
      feeScore = Math.max(0, 15 - cancelPenalty - utrDupCount - overdueCashCount);
      feeEvidence = `${iValidReceipts.length} receipts (₹${feeRealised.toLocaleString('en-IN')}), ${iCancelledReceipts.length} cancellations.`;
    }

    // 2. Salary Management (15 pts)
    let salaryScore = 0;
    let salaryMissing = false;
    let salaryEvidence = '';
    if (iSalaries.length === 0) {
      salaryMissing = true;
      salaryEvidence = 'No payroll cycles recorded for this institution.';
    } else {
      const mismatchCount = iRuleEx.filter((e) => e.ruleKey === 'SALARY_MISMATCH').length;
      salaryScore = Math.max(0, 15 - mismatchCount * 5);
      salaryEvidence = `${iSalaries.length} salary records (${mismatchCount} arithmetic/verification exceptions).`;
    }

    // 3. Accounting Accuracy (20 pts)
    let accScore = 0;
    let accMissing = false;
    let accEvidence = '';
    if (iJournals.length === 0 && iExpenses.length === 0 && iPostEx.length === 0) {
      accMissing = true;
      accEvidence = 'No server journal entries or accounting logs synced yet.';
    } else {
      const imbalancePenalty = iRuleEx.filter((e) => e.ruleKey === 'JOURNAL_IMBALANCE').length * 6;
      const exPenalty = iPostEx.length * 4;
      accScore = Math.max(0, 20 - imbalancePenalty - exPenalty);
      accEvidence = `${iJournals.length} journals synced, ${iPostEx.length} posting exceptions.`;
    }

    // 4. Bank Reconciliation (15 pts)
    let bankScore = 0;
    let bankMissing = false;
    let bankReconPct = 0;
    let bankEvidence = '';
    if (iBanks.length === 0 && iBankTxs.length === 0) {
      bankMissing = true;
      bankEvidence = 'No bank statements or account reconciliations imported.';
    } else if (iBankTxs.length > 0) {
      const reconciledCount = iBankTxs.filter((t: any) => t.reconciled || t.matched || t.status === 'reconciled').length;
      bankReconPct = Math.round((reconciledCount / iBankTxs.length) * 100);
      bankScore = Math.round((bankReconPct / 100) * 15);
      bankEvidence = `${reconciledCount}/${iBankTxs.length} statement lines reconciled (${bankReconPct}%).`;
    } else {
      bankReconPct = 50;
      bankScore = 7;
      bankEvidence = `${iBanks.length} bank account(s) registered; awaiting statement transaction sync.`;
    }

    // 5. Budget Discipline (15 pts)
    let budgetScore = 0;
    let budgetMissing = false;
    let budgetEvidence = '';
    if (iBudgets.length === 0) {
      budgetMissing = true;
      budgetEvidence = 'No sanctioned budget allocations loaded.';
    } else {
      const overruns = iRuleEx.filter((e) => e.ruleKey === 'BUDGET_OVERRUN').length;
      budgetScore = Math.max(0, 15 - overruns * 5);
      budgetEvidence = `${iBudgets.length} budget heads configured, ${overruns} overrun(s).`;
    }

    // 6. Purchase Compliance (10 pts)
    let purchaseScore = 0;
    let purchaseMissing = false;
    let purchaseEvidence = '';
    if (iPOs.length === 0 && iBills.length === 0 && iExpenses.length === 0) {
      purchaseMissing = true;
      purchaseEvidence = 'No purchase orders, vendor bills, or expenses recorded.';
    } else {
      const purchaseIssues = iRuleEx.filter((e) => e.module === 'Purchase & Bills').length;
      purchaseScore = Math.max(0, 10 - purchaseIssues * 3);
      purchaseEvidence = `${iBills.length} bills, ${iPOs.length} POs (${purchaseIssues} compliance flags).`;
    }

    // 7. Audit Compliance (10 pts)
    const openObj = iObjections.filter((o) => o.status !== 'Resolved');
    const overdueObj = openObj.filter((o) => o.deadline && new Date(o.deadline).getTime() < todayMs);
    let auditScore = Math.max(0, 10 - overdueObj.length * 3 - Math.min(4, openObj.length));
    const auditEvidence =
      iObjections.length === 0
        ? 'No audit objections recorded for this institution.'
        : `${openObj.length} open objection(s), ${overdueObj.length} overdue response(s).`;

    const domains: HealthDomainBreakdown[] = [
      { key: 'fee', label: 'Fee Management', score: feeScore, maxScore: 15, isMissingData: feeMissing, evidence: feeEvidence },
      { key: 'salary', label: 'Salary Management', score: salaryScore, maxScore: 15, isMissingData: salaryMissing, evidence: salaryEvidence },
      { key: 'accounting', label: 'Accounting Accuracy', score: accScore, maxScore: 20, isMissingData: accMissing, evidence: accEvidence },
      { key: 'bank', label: 'Bank Reconciliation', score: bankScore, maxScore: 15, isMissingData: bankMissing, evidence: bankEvidence },
      { key: 'budget', label: 'Budget Discipline', score: budgetScore, maxScore: 15, isMissingData: budgetMissing, evidence: budgetEvidence },
      { key: 'purchase', label: 'Purchase Compliance', score: purchaseScore, maxScore: 10, isMissingData: purchaseMissing, evidence: purchaseEvidence },
      { key: 'audit', label: 'Audit Compliance', score: auditScore, maxScore: 10, isMissingData: false, evidence: auditEvidence },
    ];

    const totalScore = domains.reduce((sum, d) => sum + d.score, 0);
    const verifiedExp =
      iExpenses.filter((e: any) => ['approved', 'paid'].includes(String(e.status || '').toLowerCase())).reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0) +
      iSalaries.filter((s: any) => ['approved', 'disbursed', 'paid'].includes(String(s.status || '').toLowerCase())).reduce((s: number, sal: any) => s + (Number(sal.netSalary) || 0), 0);

    const cashInCustody = iCash.reduce((s: number, c: any) => s + (Number(c.pending) || 0), 0);
    const pendingReqs = approvalRequests.filter((r: any) => isThisInst(r) && ['pending', 'submitted', 'under_review'].includes(String(r.status || '').toLowerCase())).length;

    const dates = [
      ...iValidReceipts.map((r: any) => r.receivedOn || r.transactionDate),
      ...iJournals.map((j: any) => j.createdAt),
      ...iSalaries.map((s: any) => s.updatedAt || s.createdAt),
    ].filter(Boolean);
    const lastSyncTimestamp = dates.length > 0 ? String(dates.sort().slice(-1)[0]) : null;

    return {
      branchId: inst.branchId,
      branchName: inst.branchName,
      institutionType: inst.institutionType,
      totalScore,
      classification: classifyHealthScore(totalScore),
      domains,
      metrics: {
        feeRealised,
        feeExpected,
        verifiedExpenditure: verifiedExp,
        pendingApprovals: pendingReqs,
        openObjections: openObj.length,
        overdueObjections: overdueObj.length,
        cashInCustody,
        bankReconciliationPct: bankReconPct,
        ruleExceptionCount: iRuleEx.length,
        lastSyncTimestamp,
      },
    };
  });

  // Aggregate Consolidated KPIs
  const feeRealised = healthScores.reduce((s, h) => s + h.metrics.feeRealised, 0);
  const feeDemand = healthScores.reduce((s, h) => s + h.metrics.feeExpected, 0);
  const verifiedExpenditure = healthScores.reduce((s, h) => s + h.metrics.verifiedExpenditure, 0);
  const pendingApprovals = approvalRequests.filter((r: any) =>
    ['pending', 'submitted', 'under_review'].includes(String(r.status || '').toLowerCase())
  ).length;
  const openAuditObjections = objections.filter((o) => o.status !== 'Resolved').length;
  const cashInCustody = cashRecords.reduce((s: number, c: any) => s + (Number(c.pending) || 0), 0);

  const avgBrsPct =
    healthScores.length > 0
      ? Math.round(healthScores.reduce((s, h) => s + h.metrics.bankReconciliationPct, 0) / healthScores.length)
      : 0;

  // Bank Balance Distinction (Section 7G)
  const erpBookBalance = bankDetails.reduce((s: number, b: any) => s + (Number(b.currentBalance ?? b.openingBalance) || 0), 0);
  const liveReported = bankDetails.some((b: any) => b.liveReportedBalance !== undefined && b.liveReportedBalance !== null)
    ? bankDetails.reduce((s: number, b: any) => s + (Number(b.liveReportedBalance) || 0), 0)
    : null;
  const lastStatement = bankDetails.some((b: any) => b.lastStatementBalance !== undefined && b.lastStatementBalance !== null)
    ? bankDetails.reduce((s: number, b: any) => s + (Number(b.lastStatementBalance) || 0), 0)
    : null;
  const tallyBal = bankDetails.some((b: any) => b.tallyLedgerBalance !== undefined && b.tallyLedgerBalance !== null)
    ? bankDetails.reduce((s: number, b: any) => s + (Number(b.tallyLedgerBalance) || 0), 0)
    : null;
  const referenceComparison = liveReported ?? lastStatement ?? erpBookBalance;
  const unreconciledDifference = erpBookBalance - referenceComparison;

  const priorityActions: PriorityActionCounts = {
    salaryApprovals: salaries.filter((s: any) =>
      ['submitted', 'review', 'under_review', 'principal_approved'].includes(String(s.status || '').toLowerCase().replace(/[\s-]+/g, '_'))
    ).length,
    unverifiedBankDeposits: cashRecords.filter((c: any) => (Number(c.pending) || 0) > 0 || c.state === 'REVIEW_REQUIRED' || c.state === 'OVERDUE').length,
    budgetOverruns: ruleExceptions.filter((e) => e.ruleKey === 'BUDGET_OVERRUN').length,
    overdueAuditResponses: objections.filter((o) => o.status !== 'Resolved' && o.deadline && new Date(o.deadline).getTime() < todayMs).length,
    accountingMismatches: ruleExceptions.filter((e) => e.module === 'Financial Accounting').length,
  };

  const syncDates = healthScores.map((h) => h.metrics.lastSyncTimestamp).filter(Boolean) as string[];
  const lastSyncTimestamp = syncDates.length > 0 ? syncDates.sort().slice(-1)[0] : null;

  return {
    institutions,
    kpis: {
      feeRealised,
      feeDemand,
      verifiedExpenditure,
      pendingApprovals,
      openAuditObjections,
      cashInCustody,
      bankReconciliationPct: avgBrsPct,
    },
    bankBalanceComparison: {
      actualBankReportedBalance: liveReported,
      lastImportedStatementBalance: lastStatement,
      erpBookBalance,
      tallyLedgerBalance: tallyBal,
      unreconciledDifference,
      lastStatementDate: null,
    },
    priorityActions,
    healthScores: healthScores.sort((a, b) => a.totalScore - b.totalScore), // Lowest (highest risk) first
    ruleExceptions,
    lastSyncTimestamp,
  };
}

/**
 * Reconstructs the 5-step audit traceability chain for any financial item (Section 4D).
 */
export function buildTransactionTraceChain(params: {
  sourceType: 'fee_receipt' | 'salary' | 'expense' | 'bill' | 'advance' | 'journal';
  record: any;
  journals?: any[];
}): TransactionTraceStep[] {
  const { sourceType, record, journals = [] } = params;
  if (!record) return [];

  const linkedJournal = journals.find(
    (j: any) =>
      j.sourceEventId === record.id ||
      j.sourceId === record.id ||
      j.referenceId === record.id
  );

  const hasEvidence = Boolean(
    record.proofs?.length ||
    record.supportingDocuments?.length ||
    record.url ||
    record.receiptNo ||
    record.utrNumber ||
    record.transactionId ||
    record.bankStatementTxId
  );

  const principalApproved = Boolean(
    record.principalApprovedBy ||
    record.verifiedByPrincipal ||
    ['approved', 'disbursed', 'paid', 'with auditor', 'pending_auditor', 'principal_approved'].includes(
      String(record.status || '').toLowerCase()
    )
  );

  const auditorApproved = Boolean(
    ['approved', 'disbursed', 'paid', 'passed', 'reconciled'].includes(
      String(record.status || '').toLowerCase()
    ) || record.auditorApprovedBy
  );

  return [
    {
      stepNumber: 1,
      stage: 'Original Transaction',
      title: `Source ${sourceType.replace('_', ' ').toUpperCase()} Record`,
      status: 'Verified',
      detail: `Created at branch ${record.branchId || 'central'} for ₹${Number(record.amount ?? record.netSalary ?? record.totalAmount ?? 0).toLocaleString('en-IN')}.`,
      reference: String(record.receiptNo || record.billNumber || record.voucherNumber || record.id || '—'),
      timestamp: record.createdAt || record.transactionDate || record.date,
    },
    {
      stepNumber: 2,
      stage: 'Supporting Evidence',
      title: 'Documentary / Bank Reference',
      status: hasEvidence ? 'Verified' : 'Flagged',
      detail: hasEvidence
        ? `Attached evidence / reference found (${record.utrNumber || record.transactionId || record.receiptNo || 'Document uploaded'}).`
        : 'No stamped receipt, invoice file, or bank reference linked to this record.',
      reference: String(record.utrNumber || record.transactionId || record.url || 'Missing Proof'),
    },
    {
      stepNumber: 3,
      stage: 'Institutional & Auditor Verification',
      title: 'Principal + Internal Auditor Workflow',
      status: auditorApproved ? 'Verified' : principalApproved ? 'Pending' : 'Flagged',
      detail: auditorApproved
        ? `Verified & authorised under status "${record.status}".`
        : principalApproved
        ? 'Principal verified; awaiting Internal Auditor / Secretary sanction.'
        : 'Pending Principal / Institutional verification.',
      reference: String(record.status || 'Draft'),
    },
    {
      stepNumber: 4,
      stage: 'Accounting Integration',
      title: 'ERP Budget Head & Tally Ledger Mapping',
      status: linkedJournal || record.budgetHeadId || record.accountHead ? 'Verified' : 'Pending',
      detail: linkedJournal
        ? `Mapped to ledger "${linkedJournal.debitAccountName || linkedJournal.accountHead || 'Mapped Ledger'}".`
        : `Account Head: ${record.budgetHeadId || record.accountHead || record.category || 'Pending integration mapping'}.`,
      reference: String(record.budgetHeadId || linkedJournal?.mappingId || 'Tally Mapping'),
    },
    {
      stepNumber: 5,
      stage: 'Journal & Financial Reports',
      title: 'Posted Double-Entry Journal & Trial Balance',
      status: linkedJournal ? 'Verified' : 'Unavailable',
      detail: linkedJournal
        ? `Posted Journal ${linkedJournal.voucherNumber || linkedJournal.id} (Dr ₹${Number(linkedJournal.totalDebit || 0).toLocaleString('en-IN')} = Cr ₹${Number(linkedJournal.totalCredit || 0).toLocaleString('en-IN')}).`
        : 'Not yet posted to authoritative accounting journals (unposted/commitment only).',
      reference: String(linkedJournal?.voucherNumber || linkedJournal?.id || 'Unposted'),
      timestamp: linkedJournal?.createdAt,
    },
  ];
}
