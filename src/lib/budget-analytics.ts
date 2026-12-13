import type {
  BudgetDocument,
  BudgetHeadRow,
  BudgetRevisionRequest,
  BudgetRevisionRequestType,
  BudgetCellHistoryEntry,
} from '@/types/budget-builder';

export interface HeadFormulaTotals {
  nineMonthTotal: number;
  annualTotal: number;
  sanctionedBudget: number;
  actualExpenditure: number;
  committedFunds: number;
  availableBudget: number;
  utilizationPct: number;
}

export interface BudgetCategoryUtilization {
  key: 'salaries' | 'maintenance' | 'academic' | 'admin' | 'transport';
  label: string;
  punjabiLabel: string;
  sanctioned: number;
  actual: number;
  committed: number;
  available: number;
  utilizationPct: number;
}

export interface HeadFinancialDetail {
  headId: string;
  headCode: string;
  punjabiName: string;
  englishName: string;
  category: BudgetHeadRow['category'];
  sanctioned: number;
  actual: number;
  committed: number;
  releasedCommitments: number;
  available: number;
  utilizationPct: number;
  quarterlyActuals: { q1: number; q2: number; q3: number; q4: number };
  transactions: Array<{
    id: string;
    date: string;
    reference: string;
    payee: string;
    particulars: string;
    source: string;
    amount: number;
    kind: 'actual' | 'committed' | 'released';
  }>;
}

export interface BudgetControlSummary {
  approvedBudget: number;
  actualExpenditure: number;
  committedFunds: number;
  availableBudget: number;
  incomeRealised: number;
  financialAssistance: number;
  salaryBurdenRatioPct: number;
  grantDependencyRatioPct: number;
  projectedYearEndSpend: number;
  projectedVariance: number;
  categories: BudgetCategoryUtilization[];
  headDetails: HeadFinancialDetail[];
  overrunAlerts: Array<{
    headId: string;
    headCode: string;
    name: string;
    utilizationPct: number;
    severity: 'warning' | 'overrun';
    available: number;
  }>;
  fiveYearTrend: Array<{
    year: string;
    income: number;
    expense: number;
  }>;
}

/**
 * Deterministic formula calculations mandated for Budget Management 3.0:
 * - Nine-month total = Q1 + Q2 + Q3
 * - Annual total = Q1 + Q2 + Q3 + Q4
 * - Available budget = Sanctioned budget - Actual expenditure - Open commitments
 */
export function computeBudgetFormulas(
  head: Pick<BudgetHeadRow, 'q1' | 'q2' | 'q3' | 'q4' | 'approvedAmount' | 'actualQ1' | 'actualQ2' | 'actualQ3' | 'actualQ4'>,
  committedFunds = 0
): HeadFormulaTotals {
  const q1 = Number(head.q1) || 0;
  const q2 = Number(head.q2) || 0;
  const q3 = Number(head.q3) || 0;
  const q4 = Number(head.q4) || 0;
  const nineMonthTotal = q1 + q2 + q3;
  const annualTotal = nineMonthTotal + q4;
  const sanctionedBudget = Number(head.approvedAmount) || 0;
  const actualFromQuarters =
    (Number(head.actualQ1) || 0) +
    (Number(head.actualQ2) || 0) +
    (Number(head.actualQ3) || 0) +
    (Number(head.actualQ4) || 0);
  const actualExpenditure = actualFromQuarters > 0 ? actualFromQuarters : annualTotal;
  const safeCommitted = Math.max(0, Number(committedFunds) || 0);
  const availableBudget = sanctionedBudget - actualExpenditure - safeCommitted;
  const utilizationPct =
    sanctionedBudget > 0
      ? Math.round(((actualExpenditure + safeCommitted) / sanctionedBudget) * 100)
      : actualExpenditure + safeCommitted > 0
        ? 100
        : 0;

  return {
    nineMonthTotal,
    annualTotal,
    sanctionedBudget,
    actualExpenditure,
    committedFunds: safeCommitted,
    availableBudget,
    utilizationPct,
  };
}

function classifyExpenseHead(head: BudgetHeadRow): BudgetCategoryUtilization['key'] {
  const hay = `${head.headCode} ${head.englishName} ${head.subCategory || ''} ${head.punjabiName}`.toLowerCase();
  if (/salary|salaries|epf|esi|gratuity|pension|arrear|honorarium|wages|ਤਨਖ਼ਾਹ|ਵੇਤਨ/.test(hay)) {
    return 'salaries';
  }
  if (/transport|bus|diesel|fuel|vehicle|conveyance|ਟਰਾਂਸਪੋਰਟ|ਬੱਸ|ਡੀਜ਼ਲ/.test(hay)) {
    return 'transport';
  }
  if (/build|repair|maint|construction|renovat|furniture|civil|plumb|infra|ਇਮਾਰਤ|ਮੁਰੰਮਤ/.test(hay)) {
    return 'maintenance';
  }
  if (/lab|library|exam|academic|science|computer|smart|sports|prize|scholarship|ਲਾਇਬ੍ਰੇਰੀ|ਪ੍ਰੀਖਿਆ|ਖੇਡ/.test(hay)) {
    return 'academic';
  }
  return 'admin';
}

const CATEGORY_LABELS: Record<BudgetCategoryUtilization['key'], { en: string; pa: string }> = {
  salaries: { en: 'Staff Salaries & Payroll', pa: 'ਸਟਾਫ਼ ਤਨਖ਼ਾਹਾਂ' },
  maintenance: { en: 'Building & Infrastructure Maintenance', pa: 'ਇਮਾਰਤ ਅਤੇ ਮੁਰੰਮਤ' },
  academic: { en: 'Academic, Lab & Library Expenses', pa: 'ਅਕਾਦਮਿਕ ਅਤੇ ਲਾਇਬ੍ਰੇਰੀ' },
  admin: { en: 'Administrative & Utility Expenses', pa: 'ਦਫ਼ਤਰੀ ਅਤੇ ਪ੍ਰਸ਼ਾਸਨਿਕ ਖਰਚੇ' },
  transport: { en: 'Transport & Fleet Operations', pa: 'ਟਰਾਂਸਪੋਰਟ ਖਰਚੇ' },
};

function matchesHead(tx: any, head: BudgetHeadRow): boolean {
  const id = String(tx?.budgetHeadId || tx?.headId || tx?.partyId || '').trim().toLowerCase();
  const name = String(tx?.budgetHeadName || tx?.budget || tx?.headName || '').trim().toLowerCase();
  const hId = String(head.headId || '').trim().toLowerCase();
  const hCode = String(head.headCode || '').trim().toLowerCase();
  const hEn = String(head.englishName || '').trim().toLowerCase();
  const hPa = String(head.punjabiName || '').trim().toLowerCase();
  return (
    (Boolean(id) && (id === hId || id === hCode)) ||
    (Boolean(name) && (name === hEn || name === hPa || name === hCode))
  );
}

/**
 * Computes institutional budget control KPIs, category utilization, commitments
 * (excluding already-settled/posted items to avoid double counting), 5-year YoY trend,
 * forecasting, and threshold alerts.
 */
export function computeBudgetControlSummary(params: {
  budget: BudgetDocument;
  transactions?: any[];
  bills?: any[];
  purchaseOrders?: any[];
  advances?: any[];
  warningThresholdPct?: number;
  elapsedMonths?: number;
}): BudgetControlSummary {
  const {
    budget,
    transactions = [],
    bills = [],
    purchaseOrders = [],
    advances = [],
    warningThresholdPct = 80,
    elapsedMonths = Math.max(1, Math.min(12, new Date().getMonth() >= 3 ? new Date().getMonth() - 2 : new Date().getMonth() + 10)),
  } = params;

  const postedSourceIds = new Set<string>();
  transactions.forEach((tx) => {
    if (tx?.sourceRecordId) postedSourceIds.add(String(tx.sourceRecordId));
    if (tx?.id) postedSourceIds.add(String(tx.id));
  });

  const headDetails: HeadFinancialDetail[] = [];
  const catBuckets: Record<BudgetCategoryUtilization['key'], { sanctioned: number; actual: number; committed: number }> = {
    salaries: { sanctioned: 0, actual: 0, committed: 0 },
    maintenance: { sanctioned: 0, actual: 0, committed: 0 },
    academic: { sanctioned: 0, actual: 0, committed: 0 },
    admin: { sanctioned: 0, actual: 0, committed: 0 },
    transport: { sanctioned: 0, actual: 0, committed: 0 },
  };

  let approvedBudget = 0;
  let actualExpenditure = 0;
  let committedFunds = 0;
  let incomeRealised = 0;
  let financialAssistance = 0;
  let salaryExpenditure = 0;

  budget.heads.forEach((head) => {
    const sanctioned = Number(head.approvedAmount || head.proposedAmount || 0);
    const matchingTx = transactions.filter((tx) => matchesHead(tx, head));

    // Actuals: from matched ledger transactions OR recorded quarterly actuals on the head
    const qActualSum =
      (Number(head.actualQ1) || 0) +
      (Number(head.actualQ2) || 0) +
      (Number(head.actualQ3) || 0) +
      (Number(head.actualQ4) || 0);
    const txActualSum = matchingTx
      .filter((tx) => head.category === 'expense' ? tx.type === 'expenditure' : tx.type === 'income')
      .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    const fallbackBudgetQSum =
      (Number(head.q1) || 0) + (Number(head.q2) || 0) + (Number(head.q3) || 0) + (Number(head.q4) || 0);

    const headActual = txActualSum > 0 ? txActualSum : qActualSum > 0 ? qActualSum : fallbackBudgetQSum;

    // Open commitments for expenditure heads (excluding settled / already posted items!)
    let openCommitment = 0;
    let releasedCommitment = 0;
    const headTransactions: HeadFinancialDetail['transactions'] = matchingTx.map((tx) => ({
      id: String(tx.id || Math.random()),
      date: String(tx.date || ''),
      reference: String(tx.voucherNumber || tx.referenceNo || tx.id || ''),
      payee: String(tx.rawEntity?.vendorName || tx.rawEntity?.partyName || tx.creditAccount || tx.debitAccount || 'Institutional Entry'),
      particulars: String(tx.particulars || tx.narration || head.englishName),
      source: String(tx.accountingSource || tx.source || 'ERP Ledger'),
      amount: Number(tx.amount) || 0,
      kind: 'actual' as const,
    }));

    if (head.category === 'expense') {
      // Open Purchase Orders not yet paid/posted
      purchaseOrders.forEach((po) => {
        if (!matchesHead(po, head)) return;
        const poAmount = Number(po.totalAmount || po.amount || 0);
        const status = String(po.status || '').toLowerCase();
        const isConverted =
          status === 'paid' || status === 'settled' || status === 'completed' || status === 'cancelled' || status === 'rejected' ||
          postedSourceIds.has(String(po.id));
        if (isConverted) {
          releasedCommitment += poAmount;
          headTransactions.push({
            id: `rel-po-${po.id}`,
            date: String(po.date || ''),
            reference: String(po.poNumber || po.id || ''),
            payee: String(po.vendorName || po.partyName || 'Purchase Vendor'),
            particulars: `PO Commitment Released (${po.status || 'Settled'})`,
            source: 'Purchase Order',
            amount: poAmount,
            kind: 'released',
          });
        } else if (poAmount > 0) {
          openCommitment += poAmount;
          headTransactions.push({
            id: `com-po-${po.id}`,
            date: String(po.date || ''),
            reference: String(po.poNumber || po.id || ''),
            payee: String(po.vendorName || po.partyName || 'Purchase Vendor'),
            particulars: String(po.description || po.itemsSummary || 'Pending Purchase Order Commitment'),
            source: 'Open Purchase Order',
            amount: poAmount,
            kind: 'committed',
          });
        }
      });

      // Approved / pending Bills not yet paid/posted
      bills.forEach((b) => {
        if (!matchesHead(b, head)) return;
        const bAmt = Number(b.totalAmount || b.amount || 0);
        const status = String(b.status || '').toLowerCase();
        const isPaid = status === 'paid' || status === 'settled' || status === 'rejected' || postedSourceIds.has(String(b.id));
        if (isPaid) {
          releasedCommitment += bAmt;
        } else if (bAmt > 0 && (status === 'approved' || status === 'pending' || status === 'verified' || status === 'submitted')) {
          openCommitment += bAmt;
          headTransactions.push({
            id: `com-bill-${b.id}`,
            date: String(b.date || ''),
            reference: String(b.billNumber || b.id || ''),
            payee: String(b.vendorName || b.partyName || 'Vendor Bill'),
            particulars: String(b.description || b.particulars || 'Unpaid Verified Bill Commitment'),
            source: 'Pending Bill',
            amount: bAmt,
            kind: 'committed',
          });
        }
      });

      // Unsettled Advances (asset until settled, tracked as commitment exposure without double counting)
      advances.forEach((adv) => {
        if (!matchesHead(adv, head)) return;
        const status = String(adv.status || '').toLowerCase();
        if (status !== 'approved') return;
        const approvedAdv = Number(adv.approvedAmount ?? adv.amount ?? 0);
        const settledAdv = Number(adv.adjustedAmount ?? adv.settledAmount ?? 0);
        const remainingAdv = Math.max(0, approvedAdv - settledAdv);
        if (remainingAdv > 0 && !postedSourceIds.has(String(adv.id))) {
          openCommitment += remainingAdv;
          headTransactions.push({
            id: `com-adv-${adv.id}`,
            date: String(adv.date || ''),
            reference: String(adv.requestId || adv.id || ''),
            payee: String(adv.employeeName || adv.userName || 'Staff Advance'),
            particulars: String(adv.purpose || 'Unsettled Cash Advance Commitment'),
            source: 'Open Advance',
            amount: remainingAdv,
            kind: 'committed',
          });
        }
      });

      approvedBudget += sanctioned;
      actualExpenditure += headActual;
      committedFunds += openCommitment;

      const catKey = classifyExpenseHead(head);
      catBuckets[catKey].sanctioned += sanctioned;
      catBuckets[catKey].actual += headActual;
      catBuckets[catKey].committed += openCommitment;
      if (catKey === 'salaries') salaryExpenditure += headActual;
    } else if (head.category === 'income') {
      incomeRealised += headActual;
    } else if (head.category === 'pl_support') {
      financialAssistance += sanctioned > 0 ? sanctioned : headActual;
    }

    const available = sanctioned - headActual - openCommitment;
    const utilPct =
      sanctioned > 0
        ? Math.round(((headActual + openCommitment) / sanctioned) * 100)
        : headActual + openCommitment > 0
          ? 100
          : 0;

    headDetails.push({
      headId: head.headId,
      headCode: head.headCode,
      punjabiName: head.punjabiName,
      englishName: head.englishName,
      category: head.category,
      sanctioned,
      actual: headActual,
      committed: openCommitment,
      releasedCommitments: releasedCommitment,
      available,
      utilizationPct: utilPct,
      quarterlyActuals: {
        q1: Number(head.actualQ1 ?? head.q1) || 0,
        q2: Number(head.actualQ2 ?? head.q2) || 0,
        q3: Number(head.actualQ3 ?? head.q3) || 0,
        q4: Number(head.actualQ4 ?? head.q4) || 0,
      },
      transactions: headTransactions,
    });
  });

  const availableBudget = approvedBudget - actualExpenditure - committedFunds;
  const totalResources = incomeRealised + financialAssistance;
  const salaryBurdenRatioPct = incomeRealised > 0 ? Math.round((salaryExpenditure / incomeRealised) * 100) : 0;
  const grantDependencyRatioPct = totalResources > 0 ? Math.round((financialAssistance / totalResources) * 100) : 0;
  const projectedYearEndSpend = Math.round((actualExpenditure / Math.max(1, elapsedMonths)) * 12) + committedFunds;
  const projectedVariance = approvedBudget - projectedYearEndSpend;

  const categories: BudgetCategoryUtilization[] = (Object.keys(catBuckets) as Array<BudgetCategoryUtilization['key']>).map((key) => {
    const b = catBuckets[key];
    const avail = b.sanctioned - b.actual - b.committed;
    const pct = b.sanctioned > 0 ? Math.min(999, Math.round(((b.actual + b.committed) / b.sanctioned) * 100)) : 0;
    return {
      key,
      label: CATEGORY_LABELS[key].en,
      punjabiLabel: CATEGORY_LABELS[key].pa,
      sanctioned: b.sanctioned,
      actual: b.actual,
      committed: b.committed,
      available: avail,
      utilizationPct: pct,
    };
  });

  const overrunAlerts = headDetails
    .filter((h) => h.category === 'expense' && (h.utilizationPct >= warningThresholdPct || h.available < 0))
    .map((h) => ({
      headId: h.headId,
      headCode: h.headCode,
      name: h.englishName || h.punjabiName,
      utilizationPct: h.utilizationPct,
      severity: (h.utilizationPct > 100 || h.available < 0 ? 'overrun' : 'warning') as 'warning' | 'overrun',
      available: h.available,
    }))
    .sort((a, b) => b.utilizationPct - a.utilizationPct);

  // Build deterministic 5-year / multi-year YoY trend from historicalYearHeaders + current FY + projected next FY
  const histHeaders = budget.historicalYearHeaders?.length === 3 ? budget.historicalYearHeaders : ['2022-23', '2023-24', '2024-25'];
  const histSeries = histHeaders.map((yr) => {
    let inc = 0;
    let exp = 0;
    budget.heads.forEach((h) => {
      const val = Number(h.historicalYears?.[yr] || 0);
      if (h.category === 'income' || h.category === 'pl_support') inc += val;
      else exp += val;
    });
    return { year: yr, income: inc, expense: exp };
  });
  const demandIncome = budget.heads.filter((h) => h.category !== 'expense').reduce((s, h) => s + (Number(h.demandNextYear || h.proposedAmount) || 0), 0);
  const demandExpense = budget.heads.filter((h) => h.category === 'expense').reduce((s, h) => s + (Number(h.demandNextYear || h.proposedAmount) || 0), 0);
  const fiveYearTrend = [
    ...histSeries,
    { year: budget.financialYear, income: totalResources, expense: actualExpenditure },
    { year: 'Next FY Est.', income: demandIncome, expense: demandExpense },
  ];

  return {
    approvedBudget,
    actualExpenditure,
    committedFunds,
    availableBudget,
    incomeRealised,
    financialAssistance,
    salaryBurdenRatioPct,
    grantDependencyRatioPct,
    projectedYearEndSpend,
    projectedVariance,
    categories,
    headDetails,
    overrunAlerts,
    fiveYearTrend,
  };
}

export type DemandCalculationRuleId =
  | 'teaching_salary'
  | 'non_teaching_salary'
  | 'tuition_fee'
  | 'admission_fee'
  | 'transport_income'
  | 'electricity'
  | 'building_maintenance'
  | 'infrastructure'
  | 'office_expenditure';

export interface DemandCalculationInput {
  rule: DemandCalculationRuleId;
  units: number;        // e.g. staff strength / students / route students / units
  rate: number;         // e.g. avg monthly salary / fee / unit cost
  months?: number;      // default 12 for monthly recurring rules
  incrementPct?: number; // growth or inflation %
  fixedEstimate?: number; // direct quotation / approved estimate
}

export interface DemandCalculationResult {
  rule: DemandCalculationRuleId;
  baselineAnnual: number;
  projectedDemand: number;
  formulaSummary: string;
}

/**
 * Deterministic rule-based Next Financial Year Demand Engine.
 */
export function calculateBudgetDemand(input: DemandCalculationInput): DemandCalculationResult {
  const units = Math.max(0, Number(input.units) || 0);
  const rate = Math.max(0, Number(input.rate) || 0);
  const months = Math.max(1, Math.min(12, Number(input.months ?? 12)));
  const inc = Number(input.incrementPct) || 0;
  const fixed = Math.max(0, Number(input.fixedEstimate) || 0);

  let baseline = 0;
  let summary = '';

  switch (input.rule) {
    case 'teaching_salary':
    case 'non_teaching_salary': {
      baseline = units * rate * months;
      summary = `${units} staff × ₹${rate.toLocaleString('en-IN')}/mo × ${months} mos${inc ? ` + ${inc}% increment` : ''}`;
      break;
    }
    case 'tuition_fee': {
      baseline = units * rate * months;
      summary = `${units} students × ₹${rate.toLocaleString('en-IN')} × ${months} fee periods${inc ? ` + ${inc}% revision` : ''}`;
      break;
    }
    case 'admission_fee': {
      baseline = units * rate;
      summary = `${units} expected new admissions × ₹${rate.toLocaleString('en-IN')}${inc ? ` + ${inc}% revision` : ''}`;
      break;
    }
    case 'transport_income': {
      baseline = units * rate * months;
      summary = `${units} route students × ₹${rate.toLocaleString('en-IN')}/mo × ${months} mos${inc ? ` + ${inc}% revision` : ''}`;
      break;
    }
    case 'electricity':
    case 'office_expenditure': {
      baseline = units * rate * months + fixed;
      summary = `${months} months usage @ ₹${rate.toLocaleString('en-IN')}/unit (${units} units)${inc ? ` + ${inc}% tariff buffer` : ''}`;
      break;
    }
    case 'building_maintenance':
    case 'infrastructure': {
      baseline = fixed > 0 ? fixed : units * rate;
      summary = fixed > 0
        ? `Approved project/quotation estimate ₹${fixed.toLocaleString('en-IN')}${inc ? ` + ${inc}% contingency` : ''}`
        : `${units} items × ₹${rate.toLocaleString('en-IN')}${inc ? ` + ${inc}% contingency` : ''}`;
      break;
    }
  }

  const projectedDemand = Math.round(baseline * (1 + inc / 100));
  return {
    rule: input.rule,
    baselineAnnual: Math.round(baseline),
    projectedDemand,
    formulaSummary: summary,
  };
}

// ---------- Supplementary & Reappropriation Storage + Server-Role Guardrails ----------

const REVISION_REQUESTS_KEY = 'sgpc_budget_revision_requests_v1';
const CELL_HISTORY_KEY = 'sgpc_budget_cell_history_v1';

const NON_SANCTION_ROLES = new Set(['developer', 'super_admin_dev', 'dev', 'branch', 'staff', 'accountant', 'clerk', 'assistant_director']);
const AUTHORISED_SANCTION_ROLES = new Set(['admin', 'superadmin', 'executive', 'auditor', 'secretary_education', 'principal', 'director']);

export function canRoleSanctionBudgetRevision(role?: string | null): boolean {
  const norm = String(role || '').toLowerCase().trim();
  if (!norm || NON_SANCTION_ROLES.has(norm) || norm.includes('developer') || norm.includes('assistant_director')) {
    return false;
  }
  return AUTHORISED_SANCTION_ROLES.has(norm);
}

export function getBudgetRevisionRequests(budgetId?: string): BudgetRevisionRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REVISION_REQUESTS_KEY);
    const list: BudgetRevisionRequest[] = raw ? JSON.parse(raw) : [];
    return budgetId ? list.filter((r) => r.budgetId === budgetId) : list;
  } catch {
    return [];
  }
}

export function saveBudgetRevisionRequest(req: BudgetRevisionRequest): BudgetRevisionRequest[] {
  if (typeof window === 'undefined') return [req];
  const all = getBudgetRevisionRequests();
  const idx = all.findIndex((r) => r.id === req.id);
  const next = idx >= 0 ? all.map((r, i) => (i === idx ? req : r)) : [req, ...all];
  try {
    window.localStorage.setItem(REVISION_REQUESTS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function approveOrRejectRevisionRequest(params: {
  requestId: string;
  decision: 'APPROVED' | 'REJECTED';
  reviewerName: string;
  reviewerRole?: string | null;
  remarks?: string;
}): { updatedList: BudgetRevisionRequest[]; approvedRequest?: BudgetRevisionRequest } {
  const { requestId, decision, reviewerName, reviewerRole, remarks } = params;
  if (decision === 'APPROVED' && !canRoleSanctionBudgetRevision(reviewerRole)) {
    throw new Error(`Role "${reviewerRole || 'unknown'}" is not authorised to sanction budget revisions or reappropriations.`);
  }
  const all = getBudgetRevisionRequests();
  let target: BudgetRevisionRequest | undefined;
  const updatedList = all.map((item) => {
    if (item.id !== requestId) return item;
    if (item.status === 'APPROVED' || item.status === 'REJECTED') {
      throw new Error('This revision request is already finalized.');
    }
    const nextItem: BudgetRevisionRequest = {
      ...item,
      status: decision,
      reviewedBy: reviewerName,
      reviewedByRole: reviewerRole || undefined,
      reviewedAt: new Date().toISOString(),
      reviewRemarks: remarks,
      appliedAt: decision === 'APPROVED' ? new Date().toISOString() : undefined,
    };
    target = nextItem;
    return nextItem;
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(REVISION_REQUESTS_KEY, JSON.stringify(updatedList));
    } catch {}
  }
  return { updatedList, approvedRequest: decision === 'APPROVED' ? target : undefined };
}

export function applyApprovedRevisionToBudget(budget: BudgetDocument, req: BudgetRevisionRequest): BudgetDocument {
  const amt = Math.max(0, Number(req.requestedAmount) || 0);
  const heads = budget.heads.map((h) => {
    if (h.headId === req.targetHeadId) {
      if (req.requestType === 'Budget Surrender') {
        const nextApproved = Math.max(0, (Number(h.approvedAmount) || 0) - amt);
        return { ...h, approvedAmount: nextApproved };
      }
      if (req.requestType === 'Revised Estimate') {
        return { ...h, proposedAmount: amt, demandNextYear: amt };
      }
      return { ...h, approvedAmount: (Number(h.approvedAmount) || 0) + amt };
    }
    if (req.requestType === 'Reappropriation' && req.sourceHeadId && h.headId === req.sourceHeadId) {
      return { ...h, approvedAmount: Math.max(0, (Number(h.approvedAmount) || 0) - amt) };
    }
    return h;
  });

  const approvedTotal = heads
    .filter((h) => h.category === 'expense')
    .reduce((sum, h) => sum + (Number(h.approvedAmount) || 0), 0);

  return {
    ...budget,
    heads,
    approvedTotal,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Annual salary expense in an approved budget, classified with the same rules
 * as the utilisation summary, so the simulation lab does not guess its own.
 */
export function sumSalaryExpenseBudget(budget: BudgetDocument | null | undefined): number {
  if (!budget || !Array.isArray(budget.heads)) return 0;
  return budget.heads
    .filter((head) => head.category === 'expense' && classifyExpenseHead(head) === 'salaries')
    .reduce((sum, head) => {
      const quarters =
        (Number(head.q1) || 0) + (Number(head.q2) || 0) + (Number(head.q3) || 0) + (Number(head.q4) || 0);
      return sum + (Number(head.approvedAmount) || quarters || 0);
    }, 0);
}

export function recordBudgetCellHistory(entry: BudgetCellHistoryEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CELL_HISTORY_KEY);
    const list: BudgetCellHistoryEntry[] = raw ? JSON.parse(raw) : [];
    const next = [entry, ...list].slice(0, 200);
    window.localStorage.setItem(CELL_HISTORY_KEY, JSON.stringify(next));
  } catch {}
}

export function getBudgetCellHistory(budgetId?: string): BudgetCellHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CELL_HISTORY_KEY);
    const list: BudgetCellHistoryEntry[] = raw ? JSON.parse(raw) : [];
    return budgetId ? list.filter((e) => e.budgetId === budgetId) : list;
  } catch {
    return [];
  }
}

export const SGPC_BUDGET_DEMAND_RULES: ReadonlyArray<{
  id: DemandCalculationRuleId;
  label: string;
  punjabiLabel: string;
  basis: string;
  defaultUnitLabel: string;
  defaultRateLabel: string;
  usesMonths: boolean;
}> = [
  { id: 'teaching_salary', label: 'Teaching Staff Salaries', punjabiLabel: 'ਅਧਿਆਪਕ ਅਮਲੇ ਦੀਆਂ ਤਨਖ਼ਾਹਾਂ', basis: 'Staff strength × monthly salary × months', defaultUnitLabel: 'Teaching Staff Strength', defaultRateLabel: 'Avg Monthly Salary (₹)', usesMonths: true },
  { id: 'non_teaching_salary', label: 'Non-Teaching Staff Salaries', punjabiLabel: 'ਨਾਨ-ਟੀਚਿੰਗ ਅਮਲੇ ਦੀਆਂ ਤਨਖ਼ਾਹਾਂ', basis: 'Employee-wise salary projection', defaultUnitLabel: 'Non-Teaching Staff Strength', defaultRateLabel: 'Avg Monthly Salary (₹)', usesMonths: true },
  { id: 'tuition_fee', label: 'Tuition Fee Income', punjabiLabel: 'ਟਿਊਸ਼ਨ ਫੀਸ ਆਮਦਨ', basis: 'Student strength × approved fee', defaultUnitLabel: 'Total Students Enrolled', defaultRateLabel: 'Monthly / Installment Fee (₹)', usesMonths: true },
  { id: 'admission_fee', label: 'Admission Fee Income', punjabiLabel: 'ਦਾਖਲਾ ਫੀਸ', basis: 'Expected new admissions × fee', defaultUnitLabel: 'Expected New Admissions', defaultRateLabel: 'Admission Fee per Student (₹)', usesMonths: false },
  { id: 'transport_income', label: 'Transport Fee Income', punjabiLabel: 'ਬੱਸ ਕਿਰਾਇਆ / ਟਰਾਂਸਪੋਰਟ', basis: 'Route-wise students × transport charges', defaultUnitLabel: 'Route Bus Students', defaultRateLabel: 'Avg Monthly Transport Charge (₹)', usesMonths: true },
  { id: 'electricity', label: 'Electricity & Power Charges', punjabiLabel: 'ਬਿਜਲੀ ਦਾ ਖਰਚ', basis: 'Historical usage and expected changes', defaultUnitLabel: 'Monthly Meter Units / Factor', defaultRateLabel: 'Avg Rate / Cost Factor (₹)', usesMonths: true },
  { id: 'building_maintenance', label: 'Building Maintenance', punjabiLabel: 'ਇਮਾਰਤ ਮੁਰੰਮਤ', basis: 'Approved estimates and quotations', defaultUnitLabel: 'Work Packages / Quotations', defaultRateLabel: 'Estimated Cost (₹)', usesMonths: false },
  { id: 'infrastructure', label: 'Capital Infrastructure', punjabiLabel: 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਵਿਕਾਸ', basis: 'Development project estimates', defaultUnitLabel: 'Project Units', defaultRateLabel: 'Approved Estimate per Unit (₹)', usesMonths: false },
  { id: 'office_expenditure', label: 'Office & Stationery Expenditure', punjabiLabel: 'ਦਫ਼ਤਰੀ ਖਰਚ ਤੇ ਸਟੇਸ਼ਨਰੀ', basis: 'Historical annual consumption', defaultUnitLabel: 'Monthly Allocation Units', defaultRateLabel: 'Avg Monthly Office Spend (₹)', usesMonths: true },
];
