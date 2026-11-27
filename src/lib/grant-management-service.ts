import type {
  Advance,
  Bill,
  DispatchLetter,
  Employee,
  Expense,
  FixedAsset,
  GrantAllocation,
  GrantBalanceBreakdown,
  Party,
  PdfSettings,
  PurchaseOrder,
  PurchasePermission,
  Salary,
} from '@/lib/types';

export interface SgpcAssistanceCategory {
  code:
    | 'SALARY_ASSISTANCE'
    | 'BUILDING_CONSTRUCTION'
    | 'BUILDING_MAINTENANCE'
    | 'INFRASTRUCTURE_EQUIPMENT'
    | 'SPECIAL_ASSISTANCE';
  title: string;
  punjabiTitle: string;
  sgpcHeadCode: string;
  defaultClassification: NonNullable<Party['grantClassification']>;
  requiresUcByDefault: boolean;
  defaultHeads: string[];
  description: string;
}

export const SGPC_ASSISTANCE_CATEGORIES: readonly SgpcAssistanceCategory[] = [
  {
    code: 'SALARY_ASSISTANCE',
    title: 'Salary Assistance (P/L Support)',
    punjabiTitle: 'ਤਨਖ਼ਾਹਾਂ ਲਈ ਵਿੱਤੀ ਸਹਾਇਤਾ',
    sgpcHeadCode: 'B.6 / C.2–C.3',
    defaultClassification: 'Restricted',
    requiresUcByDefault: true,
    defaultHeads: ['C.2', 'C.3', 'C.52'],
    description: 'Teaching and non-teaching payroll support sanctioned to cover institutional P/L salary deficits.',
  },
  {
    code: 'BUILDING_CONSTRUCTION',
    title: 'New Building Construction',
    punjabiTitle: 'ਨਵੀਂ ਇਮਾਰਤ ਉਸਾਰੀ ਲਈ ਵਿੱਤੀ ਸਹਾਇਤਾ',
    sgpcHeadCode: 'C.4',
    defaultClassification: 'Special Project',
    requiresUcByDefault: true,
    defaultHeads: ['C.4', 'C.42'],
    description: 'Capital construction grants for new classrooms, academic blocks, hostels, and halls.',
  },
  {
    code: 'BUILDING_MAINTENANCE',
    title: 'Building Maintenance & Repairs',
    punjabiTitle: 'ਇਮਾਰਤਾਂ ਦੀ ਸਾਂਭ-ਸੰਭਾਲ ਲਈ ਸਹਾਇਤਾ',
    sgpcHeadCode: 'C.6',
    defaultClassification: 'Restricted',
    requiresUcByDefault: true,
    defaultHeads: ['C.6', 'C.56', 'C.58'],
    description: 'Structural renovation, roofing, sanitation, fire-safety compliance, and building repairs.',
  },
  {
    code: 'INFRASTRUCTURE_EQUIPMENT',
    title: 'Infrastructure, Labs & Equipment',
    punjabiTitle: 'ਬੁਨਿਆਦੀ ਢਾਂਚੇ ਲਈ ਵਿੱਤੀ ਸਹਾਇਤਾ',
    sgpcHeadCode: 'C.5 / C.7–C.14',
    defaultClassification: 'Special Project',
    requiresUcByDefault: true,
    defaultHeads: ['C.5', 'C.7', 'C.8', 'C.10', 'C.12', 'C.13', 'C.14', 'C.40', 'C.43', 'C.44'],
    description: 'Science labs, smart classrooms, computers, furniture, CCTV, library books, and digital systems.',
  },
  {
    code: 'SPECIAL_ASSISTANCE',
    title: 'Special Institutional Assistance',
    punjabiTitle: 'ਵਿਸ਼ੇਸ਼ ਵਿੱਤੀ ਸਹਾਇਤਾ',
    sgpcHeadCode: 'C.1 / C.25–C.30',
    defaultClassification: 'Unrestricted',
    requiresUcByDefault: true,
    defaultHeads: ['C.1', 'C.25', 'C.26', 'C.27', 'C.29', 'C.30', 'C.57'],
    description: 'Dharmic events, sports, laboratory upgrades, student welfare, and ad-hoc institutional aid.',
  },
];

export const GRANT_LIFECYCLE_STAGES = [
  'Requested',
  'Sanctioned',
  'Partially Received',
  'Fully Received',
  'Under Utilisation',
  'Under Audit',
  'UC Submitted',
  'UC Accepted',
  'Closed',
] as const;

export type GrantLifecycleStage = (typeof GRANT_LIFECYCLE_STAGES)[number];

const NON_SANCTION_ROLES = new Set([
  'developer',
  'assistant_director',
  'assistant director',
  'storekeeper',
  'clerk',
  'viewer',
]);

const SANCTION_ROLES = new Set([
  'admin',
  'superadmin',
  'executive',
  'auditor',
  'secretary_education',
  'principal',
  'director',
]);

/**
 * Governance guardrail: Developer and non-financial roles have zero authority
 * to sanction grants, release instalments, verify bank receipts, or sign UCs.
 */
export function canRoleSanctionGrant(role?: string | null): boolean {
  const norm = String(role || '').toLowerCase().trim();
  if (!norm || NON_SANCTION_ROLES.has(norm) || norm.includes('developer') || norm.includes('assistant_director')) {
    return false;
  }
  return SANCTION_ROLES.has(norm) || norm.includes('secretary') || norm.includes('principal') || norm.includes('auditor');
}

export function canRoleVerifyBankReceipt(role?: string | null): boolean {
  const norm = String(role || '').toLowerCase().trim();
  if (!norm || NON_SANCTION_ROLES.has(norm) || norm.includes('developer')) return false;
  return SANCTION_ROLES.has(norm) || norm === 'accountant' || norm === 'branch_manager';
}

export function resolveGrantCategoryMeta(categoryCodeOrText?: string): SgpcAssistanceCategory {
  const normalized = String(categoryCodeOrText || '').toLowerCase().trim();
  const byCode = SGPC_ASSISTANCE_CATEGORIES.find(c => c.code.toLowerCase() === normalized);
  if (byCode) return byCode;

  if (normalized.includes('salary') || normalized.includes('p/l') || normalized.includes('ਤਨਖ਼ਾਹ')) {
    return SGPC_ASSISTANCE_CATEGORIES[0];
  }
  if (normalized.includes('construct') || normalized.includes('new building') || normalized.includes('ਉਸਾਰੀ')) {
    return SGPC_ASSISTANCE_CATEGORIES[1];
  }
  if (normalized.includes('maint') || normalized.includes('repair') || normalized.includes('ਮੁਰੰਮਤ') || normalized.includes('ਸਾਂਭ')) {
    return SGPC_ASSISTANCE_CATEGORIES[2];
  }
  if (
    normalized.includes('infra') ||
    normalized.includes('lab') ||
    normalized.includes('smart') ||
    normalized.includes('computer') ||
    normalized.includes('furniture') ||
    normalized.includes('ਬੁਨਿਆਦੀ')
  ) {
    return SGPC_ASSISTANCE_CATEGORIES[3];
  }
  return SGPC_ASSISTANCE_CATEGORIES[4];
}

export interface ExtractedDispatchGrantMetadata {
  sanctionRef?: string;
  sanctionedAmount?: number;
  sanctionDate?: string;
  fiscalYear?: string;
  categoryCode: SgpcAssistanceCategory['code'];
  suggestedTitle?: string;
  instalmentHint?: number;
  suggestedHeads: string[];
}

export function extractGrantMetadataFromDispatchText(
  subject: string,
  content: string,
  dispatchNo?: string,
  dispatchDate?: string
): ExtractedDispatchGrantMetadata {
  const combined = `${subject || ''}\n${content || ''}`;
  const meta = resolveGrantCategoryMeta(combined);

  // Extract INR/Rs amount e.g. Rs. 15,00,000 or ₹ 5,00,000 or 2500000
  let sanctionedAmount: number | undefined;
  const amountMatches = combined.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (amountMatches && amountMatches[1]) {
    const parsed = Number(amountMatches[1].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) sanctionedAmount = parsed;
  }

  // Extract FY like 2026-27 or 2026-2027
  let fiscalYear: string | undefined;
  const fyMatch = combined.match(/(20\d{2})\s*[-–/]\s*(\d{2,4})/);
  if (fyMatch) {
    const y1 = fyMatch[1];
    const y2 = fyMatch[2].length === 4 ? fyMatch[2].slice(2) : fyMatch[2];
    fiscalYear = `${y1}-${y2}`;
  }

  // Extract sanction ref from text or fallback to dispatch number
  const refMatch = combined.match(/(?:sanction|letter|ref|ਮਤਾ|ਨੰ\.?)\s*[:#-]?\s*([A-Z0-9/-]{4,})/i);
  const sanctionRef = dispatchNo?.trim() || (refMatch ? refMatch[1] : undefined);

  // Extract instalment hint
  let instalmentHint: number | undefined;
  const instMatch = combined.match(/(\d+)\s*(?:instalment|installments|ਕਿਸ਼ਤ)/i);
  if (instMatch) instalmentHint = Number(instMatch[1]);

  return {
    sanctionRef,
    sanctionedAmount,
    sanctionDate: dispatchDate,
    fiscalYear,
    categoryCode: meta.code,
    suggestedTitle: subject?.trim() || undefined,
    instalmentHint,
    suggestedHeads: meta.defaultHeads,
  };
}

export function detectDuplicateSanctionReference(
  sanctionRef: string | undefined,
  existingGrants: Party[],
  excludeGrantId?: string
): Party | undefined {
  const needle = String(sanctionRef || '').trim().toLowerCase();
  if (!needle) return undefined;
  return existingGrants.find(g => {
    if (g.type !== 'Grant' || g.id === excludeGrantId) return false;
    return String(g.sanctionRef || '').trim().toLowerCase() === needle;
  });
}

export function validateMultiSourceGrantSplit(params: {
  totalProjectCost: number;
  sgpcAssistance: number;
  ownFunds: number;
  donationsAndOthers: number;
}): { valid: boolean; totalFunded: number; difference: number; message?: string } {
  const total = Math.round(Number(params.totalProjectCost) || 0);
  const sgpc = Math.max(0, Number(params.sgpcAssistance) || 0);
  const own = Math.max(0, Number(params.ownFunds) || 0);
  const donations = Math.max(0, Number(params.donationsAndOthers) || 0);
  const totalFunded = Math.round(sgpc + own + donations);
  const difference = total - totalFunded;
  if (total <= 0) {
    return { valid: false, totalFunded, difference, message: 'Total project cost must be greater than zero.' };
  }
  if (Math.abs(difference) > 1) {
    return {
      valid: false,
      totalFunded,
      difference,
      message: `Multi-source funding split (₹${totalFunded.toLocaleString('en-IN')}) does not match project cost (₹${total.toLocaleString('en-IN')}).`,
    };
  }
  return { valid: true, totalFunded, difference: 0 };
}

export function validatePurchasePermissionCompliance(params: {
  amount: number;
  quotationsCount: number;
  grantBalance: GrantBalanceBreakdown | undefined;
  headAvailableBudget?: number;
  role?: string | null;
  quotationWaiverApproved?: boolean;
}): {
  allowed: boolean;
  warnings: string[];
  errors: string[];
  requiresCompetitiveQuotes: boolean;
} {
  const warnings: string[] = [];
  const errors: string[] = [];
  const amt = Number(params.amount) || 0;
  const requiresCompetitiveQuotes = amt >= 25000;

  if (!canRoleSanctionGrant(params.role) && String(params.role || '').toLowerCase().includes('developer')) {
    errors.push('Developer role has no financial approval or purchase sanction authority.');
  }
  if (amt <= 0) {
    errors.push('Permission amount must be positive.');
  }
  if (requiresCompetitiveQuotes && params.quotationsCount < 3 && !params.quotationWaiverApproved) {
    warnings.push('Policy notice: Purchases ≥ ₹25,000 normally require at least 3 competitive vendor quotations.');
  }
  if (params.grantBalance) {
    if (amt > params.grantBalance.availableUncommittedBalance) {
      warnings.push(
        `Requested amount (₹${amt.toLocaleString('en-IN')}) exceeds currently verified available cash balance (₹${params.grantBalance.availableUncommittedBalance.toLocaleString('en-IN')}).`
      );
    }
    const sanctionedHeadroom = params.grantBalance.availableSanctionedAllocation ?? (params.grantBalance.sanctionedAmount - params.grantBalance.committedAmount - params.grantBalance.actualExpenditure);
    if (amt > sanctionedHeadroom && params.grantBalance.sanctionedAmount > 0) {
      errors.push(
        `Requested amount exceeds remaining sanctioned allocation ceiling (₹${sanctionedHeadroom.toLocaleString('en-IN')}).`
      );
    }
  }
  if (typeof params.headAvailableBudget === 'number' && amt > params.headAvailableBudget) {
    warnings.push(
      `Exceeds selected Budget Head available balance (₹${params.headAvailableBudget.toLocaleString('en-IN')}); supplementary or grant coverage required.`
    );
  }
  return {
    allowed: errors.length === 0,
    warnings,
    errors,
    requiresCompetitiveQuotes,
  };
}

export interface SalaryGrantAssistanceSummary {
  approvedPayrollTotal: number;
  disbursedPayrollTotal: number;
  unpaidApprovedPayrollTotal: number;
  teachingPayrollTotal: number;
  nonTeachingPayrollTotal: number;
  excludedDraftCount: number;
  approvedRecordCount: number;
  recommendedClaimAmount: number;
  records: Array<{
    salaryId: string;
    employeeId: string;
    employeeName: string;
    category: 'Teaching' | 'Non-Teaching';
    month: number;
    year: number;
    grossSalary: number;
    netPayable: number;
    status: string;
  }>;
}

/**
 * Computes institutional Salary Assistance strictly from Approved / Disbursed
 * Salary Desk records. Draft, review, or rejected payroll rows are excluded so
 * preliminary estimates never inflate SGPC assistance claims.
 */
export function reconcileApprovedSalaryAssistance(params: {
  salaries: Salary[];
  employees: Employee[];
  grantSanctionedSalaryLimit?: number;
  selectedYear?: number;
}): SalaryGrantAssistanceSummary {
  const empMap = new Map<string, Employee>();
  for (const e of params.employees || []) {
    if (e?.id) empMap.set(e.id, e);
  }

  let approvedPayrollTotal = 0;
  let disbursedPayrollTotal = 0;
  let teachingPayrollTotal = 0;
  let nonTeachingPayrollTotal = 0;
  let excludedDraftCount = 0;
  let approvedRecordCount = 0;
  const records: SalaryGrantAssistanceSummary['records'] = [];

  for (const s of params.salaries || []) {
    if (params.selectedYear && Number(s.year) !== params.selectedYear) continue;
    const status = String(s.status || '').toLowerCase();
    if (status !== 'approved' && status !== 'disbursed') {
      if (status === 'draft' || status === 'review' || status === 'submitted' || status === 'pending') {
        excludedDraftCount += 1;
      }
      continue;
    }

    const emp = empMap.get(s.employeeId);
    const deptOrDesig = `${emp?.department || ''} ${emp?.designation || ''}`.toLowerCase();
    const isTeaching =
      deptOrDesig.includes('teach') ||
      deptOrDesig.includes('lectur') ||
      deptOrDesig.includes('prof') ||
      deptOrDesig.includes('master') ||
      deptOrDesig.includes('principal') ||
      deptOrDesig.includes('faculty');

    const gross = Number(s.grossSalary || s.totalEarnings || s.netSalary || 0);
    const net = Number(s.netPayable ?? s.netSalary ?? 0);
    approvedPayrollTotal += gross;
    if (status === 'disbursed' || s.isDisbursed) {
      disbursedPayrollTotal += net;
    }
    if (isTeaching) teachingPayrollTotal += gross;
    else nonTeachingPayrollTotal += gross;
    approvedRecordCount += 1;

    records.push({
      salaryId: s.id,
      employeeId: s.employeeId,
      employeeName: emp?.name || s.employeeId,
      category: isTeaching ? 'Teaching' : 'Non-Teaching',
      month: s.month,
      year: s.year,
      grossSalary: gross,
      netPayable: net,
      status: s.status,
    });
  }

  const unpaidApprovedPayrollTotal = Math.max(0, approvedPayrollTotal - disbursedPayrollTotal);
  const limit = Number(params.grantSanctionedSalaryLimit || 0);
  const recommendedClaimAmount = limit > 0 ? Math.min(limit, approvedPayrollTotal) : approvedPayrollTotal;

  return {
    approvedPayrollTotal,
    disbursedPayrollTotal,
    unpaidApprovedPayrollTotal,
    teachingPayrollTotal,
    nonTeachingPayrollTotal,
    excludedDraftCount,
    approvedRecordCount,
    recommendedClaimAmount,
    records,
  };
}

export function deriveGrantLifecycleStage(grant: Party, breakdown?: GrantBalanceBreakdown): GrantLifecycleStage {
  if (grant.lifecycleStage && GRANT_LIFECYCLE_STAGES.includes(grant.lifecycleStage)) {
    return grant.lifecycleStage;
  }
  if (grant.grantStatus === 'Suspended' || grant.grantStatus === 'Inactive') return 'Closed';
  if (grant.ucStatus === 'Verified') return 'UC Accepted';
  if (grant.ucStatus === 'Submitted') return 'UC Submitted';
  if (grant.ucStatus === 'In Progress') return 'Under Audit';

  const sanctioned = Number(breakdown?.sanctionedAmount ?? grant.sanctionedAmount ?? grant.preapprovedAmount ?? 0);
  const received = Number(breakdown?.receivedAmount ?? grant.receivedAmount ?? 0);
  const actual = Number(breakdown?.actualExpenditure ?? grant.utilizedAmount ?? 0);

  if (actual > 0) return 'Under Utilisation';
  if (sanctioned > 0 && received >= sanctioned) return 'Fully Received';
  if (received > 0) return 'Partially Received';
  if (sanctioned > 0) return 'Sanctioned';
  return 'Requested';
}

export interface DuplicateFundingConflict {
  referenceKey: string;
  referenceLabel: string;
  grantIds: string[];
  grantNames: string[];
  amount: number;
}

export interface GrantIntelligenceReport {
  expiringSoon: Array<{ grantId: string; grantName: string; validTo: string; daysRemaining: number; available: number }>;
  expiredGrants: Array<{ grantId: string; grantName: string; validTo: string; unspent: number }>;
  idleGrants: Array<{ grantId: string; grantName: string; received: number; actual: number; utilisationPct: number }>;
  pendingVerificationReceiptsCount: number;
  pendingVerificationReceiptsAmount: number;
  negativeCashGrants: GrantBalanceBreakdown[];
  duplicateFundingConflicts: DuplicateFundingConflict[];
  grantDependencyRatioPct: number;
  ucComplianceScorePct: number;
  pendingUcCount: number;
}

export function detectGrantDiscrepanciesAndIntelligence(params: {
  grants: Party[];
  breakdowns: GrantBalanceBreakdown[];
  expenses: Expense[];
  advances: Advance[];
  bills: Bill[];
  totalBudgetIncome?: number;
  asOfDate?: Date;
}): GrantIntelligenceReport {
  const now = params.asOfDate || new Date();
  const msPerDay = 86400000;
  const grantById = new Map(params.grants.map(g => [g.id, g]));
  const breakdownById = new Map(params.breakdowns.map(b => [b.grantId, b]));

  const expiringSoon: GrantIntelligenceReport['expiringSoon'] = [];
  const expiredGrants: GrantIntelligenceReport['expiredGrants'] = [];
  const idleGrants: GrantIntelligenceReport['idleGrants'] = [];
  const negativeCashGrants: GrantBalanceBreakdown[] = [];

  for (const b of params.breakdowns) {
    const grant = grantById.get(b.grantId);
    if (!grant) continue;

    if (b.unspentCashBalance < 0 || b.availableUncommittedBalance < 0) {
      negativeCashGrants.push(b);
    }

    if (grant.validityTo) {
      const end = new Date(grant.validityTo);
      if (!Number.isNaN(end.getTime())) {
        const days = Math.ceil((end.getTime() - now.getTime()) / msPerDay);
        if (days < 0 && (b.unspentCashBalance > 0 || b.availableUncommittedBalance > 0)) {
          expiredGrants.push({
            grantId: b.grantId,
            grantName: b.grantName,
            validTo: grant.validityTo,
            unspent: b.unspentCashBalance,
          });
        } else if (days >= 0 && days <= 45) {
          expiringSoon.push({
            grantId: b.grantId,
            grantName: b.grantName,
            validTo: grant.validityTo,
            daysRemaining: days,
            available: b.availableUncommittedBalance,
          });
        }
      }
    }

    const utilPct = b.receivedAmount > 0 ? Math.round((b.actualExpenditure / b.receivedAmount) * 100) : 0;
    if (b.receivedAmount > 0 && utilPct < 20 && b.availableUncommittedBalance > 0) {
      idleGrants.push({
        grantId: b.grantId,
        grantName: b.grantName,
        received: b.receivedAmount,
        actual: b.actualExpenditure,
        utilisationPct: utilPct,
      });
    }
  }

  // Pending bank verification receipts
  const pendingReceipts = (params.advances || []).filter(
    a =>
      a.isGrantAdvance &&
      a.status !== 'Rejected' &&
      a.status !== 'Draft' &&
      (a.bankVerificationStatus === 'Pending Verification' || a.status === 'Pending')
  );
  const pendingVerificationReceiptsAmount = pendingReceipts.reduce(
    (s, a) => s + (Number(a.approvedAmount ?? a.amount) || 0),
    0
  );

  // Duplicate funding check: same bill ID or invoice ref linked to more than one grant
  const billToGrants = new Map<string, { grants: Set<string>; amount: number; label: string }>();
  for (const e of params.expenses || []) {
    if (e.status === 'Rejected') continue;
    const gId = e.grantId || (grantById.has(e.partyId) ? e.partyId : undefined);
    if (!gId) continue;
    for (const billId of e.billIds || []) {
      const entry = billToGrants.get(billId) || { grants: new Set<string>(), amount: Number(e.amount) || 0, label: billId };
      entry.grants.add(gId);
      billToGrants.set(billId, entry);
    }
    if (e.billNo) {
      const invKey = `INV:${e.billNo.trim().toUpperCase()}`;
      const entry = billToGrants.get(invKey) || { grants: new Set<string>(), amount: Number(e.amount) || 0, label: `Bill #${e.billNo}` };
      entry.grants.add(gId);
      billToGrants.set(invKey, entry);
    }
  }
  for (const b of params.bills || []) {
    const bGrantId = (b as any).grantId;
    if (bGrantId && b.billNumber) {
      const invKey = `INV:${b.billNumber.trim().toUpperCase()}`;
      const entry = billToGrants.get(invKey) || { grants: new Set<string>(), amount: Number(b.totalAmount ?? b.amount ?? 0), label: `Bill #${b.billNumber}` };
      entry.grants.add(bGrantId);
      billToGrants.set(invKey, entry);
    }
  }

  const duplicateFundingConflicts: DuplicateFundingConflict[] = [];
  billToGrants.forEach((val, key) => {
    if (val.grants.size > 1) {
      const gIds = Array.from(val.grants);
      duplicateFundingConflicts.push({
        referenceKey: key,
        referenceLabel: val.label,
        grantIds: gIds,
        grantNames: gIds.map(id => grantById.get(id)?.name || id),
        amount: val.amount,
      });
    }
  });

  // UC Compliance score
  const ucGrants = params.grants.filter(g => g.type === 'Grant' && g.ucRequired !== false);
  const completedUcs = ucGrants.filter(g => g.ucStatus === 'Submitted' || g.ucStatus === 'Verified').length;
  const ucComplianceScorePct = ucGrants.length > 0 ? Math.round((completedUcs / ucGrants.length) * 100) : 100;
  const pendingUcCount = ucGrants.filter(g => g.ucStatus !== 'Verified' && (breakdownById.get(g.id)?.receivedAmount || 0) > 0).length;

  const totalGrantReceived = params.breakdowns.reduce((s, b) => s + b.receivedAmount, 0);
  const budgetIncome = Number(params.totalBudgetIncome) || 0;
  const grantDependencyRatioPct = budgetIncome > 0 ? Math.round((totalGrantReceived / budgetIncome) * 100) : 0;

  return {
    expiringSoon,
    expiredGrants,
    idleGrants,
    pendingVerificationReceiptsCount: pendingReceipts.length,
    pendingVerificationReceiptsAmount,
    negativeCashGrants,
    duplicateFundingConflicts,
    grantDependencyRatioPct,
    ucComplianceScorePct,
    pendingUcCount,
  };
}

export interface GrantUcData {
  certificateNo: string;
  generatedAt: string;
  grantId: string;
  grantName: string;
  punjabiTitle: string;
  sanctionRef: string;
  sanctionDate: string;
  fiscalYear: string;
  branchName: string;
  sanctionedAmount: number;
  openingUnspentBalance: number;
  verifiedReceiptsInPeriod: number;
  interestEarned: number;
  totalAvailableForUtilisation: number;
  eligibleExpenditure: number;
  outstandingLiabilities: number;
  refundedOrSurrendered: number;
  closingUnspentBalance: number;
  supportingVouchers: Array<{
    date: string;
    voucherRef: string;
    particulars: string;
    partyOrVendor: string;
    headCode: string;
    amount: number;
    paymentMode: string;
    status: string;
  }>;
  qrVerificationText: string;
}

export function buildGrantUtilisationCertificateData(params: {
  grant: Party;
  breakdown: GrantBalanceBreakdown;
  expenses: Expense[];
  purchaseOrders: PurchaseOrder[];
  branchName: string;
  openingUnspent?: number;
  fiscalYearLabel?: string;
}): GrantUcData {
  const { grant, breakdown, expenses, purchaseOrders, branchName } = params;
  const opening = Number(params.openingUnspent ?? 0);
  const interest = Number(grant.interestEarned ?? breakdown.interestEarned ?? 0);
  const verifiedReceipts = Number(breakdown.receivedAmount || 0);
  const refunds = Number(grant.refundedAmount ?? breakdown.refundsTotal ?? 0);
  const eligibleExp = Number(breakdown.actualExpenditure || 0);
  const paymentsMade = Number(breakdown.paymentsMade || 0);
  const outstanding = Math.max(0, eligibleExp - paymentsMade);
  const totalAvail = opening + verifiedReceipts + interest;
  const closingUnspent = totalAvail - paymentsMade - refunds;

  const expVouchers = (expenses || [])
    .filter(e => e.status !== 'Rejected' && (e.grantId === grant.id || e.partyId === grant.id))
    .map(e => ({
      date: e.date || '—',
      voucherRef: e.billNo || e.id,
      particulars: e.description || e.category || 'Grant Expenditure',
      partyOrVendor: e.firmName || grant.name,
      headCode: e.budgetHeadName || e.budgetHeadId || grant.sgpcHeadCode || '—',
      amount: Number(e.amount) || 0,
      paymentMode: e.paymentMode || 'Bank',
      status: e.billStatus || e.status,
    }));

  const expPoIds = new Set((expenses || []).map(e => e.poId).filter(Boolean));
  const poVouchers = (purchaseOrders || [])
    .filter(po => po.grantId === grant.id && po.status === 'Paid' && !expPoIds.has(po.id))
    .map(po => ({
      date: po.createdAt?.slice(0, 10) || '—',
      voucherRef: po.purchaseDetails?.billNumber || po.id,
      particulars: `PO ${po.items?.map(i => i.name).slice(0, 2).join(', ') || ''}`.trim(),
      partyOrVendor: po.purchaseDetails?.vendorName || 'Vendor',
      headCode: po.budgetHeadId || grant.sgpcHeadCode || '—',
      amount: Number(po.purchaseDetails?.totalBillAmount) || 0,
      paymentMode: 'Bank',
      status: po.status,
    }));

  const supportingVouchers = [...expVouchers, ...poVouchers].sort((a, b) => a.date.localeCompare(b.date));
  const certNo = `SGPC-UC-${(grant.sanctionRef || grant.id).replace(/[^A-Z0-9]/gi, '').slice(0, 10)}-${new Date().getFullYear()}`;
  const qrText = JSON.stringify({
    certNo,
    grantId: grant.id,
    grantName: grant.name,
    sanctioned: breakdown.sanctionedAmount,
    received: verifiedReceipts,
    utilised: eligibleExp,
    closing: closingUnspent,
    branch: branchName,
  });

  return {
    certificateNo: certNo,
    generatedAt: new Date().toISOString(),
    grantId: grant.id,
    grantName: grant.name,
    punjabiTitle: grant.punjabiTitle || resolveGrantCategoryMeta(grant.grantCategoryCode || grant.category).punjabiTitle,
    sanctionRef: grant.sanctionRef || 'N/A',
    sanctionDate: grant.sanctionDate || 'N/A',
    fiscalYear: params.fiscalYearLabel || grant.fiscalYear || '2026-27',
    branchName,
    sanctionedAmount: breakdown.sanctionedAmount,
    openingUnspentBalance: opening,
    verifiedReceiptsInPeriod: verifiedReceipts,
    interestEarned: interest,
    totalAvailableForUtilisation: totalAvail,
    eligibleExpenditure: eligibleExp,
    outstandingLiabilities: outstanding,
    refundedOrSurrendered: refunds,
    closingUnspentBalance: closingUnspent,
    supportingVouchers,
    qrVerificationText: qrText,
  };
}

export function getSharedGrantPdfSettings(): PdfSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('sgpc_approved_budget_pdf_settings');
    return raw ? (JSON.parse(raw) as PdfSettings) : null;
  } catch {
    return null;
  }
}

export async function generateGrantUcPdfBlob(uc: GrantUcData): Promise<Blob> {
  const [{ jsPDF }, autoTableModule, { ensureGurmukhiPdfFonts, getGurmukhiFontName }, { generateQrDataUrl }] =
    await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
      import('@/lib/pdf-gurmukhi-fonts'),
      import('@/lib/qr-code'),
    ]);

  const shared = getSharedGrantPdfSettings();
  const orientation = shared?.orientation === 'landscape' ? 'l' : 'p';
  const format = (shared?.pageSize === 'a3' || shared?.pageSize === 'legal' ? shared.pageSize : 'a4') as 'a4' | 'a3' | 'legal';

  const doc = new jsPDF({ orientation, unit: 'mm', format });
  await ensureGurmukhiPdfFonts(doc);
  const gurmukhiFont = getGurmukhiFontName(doc);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = Math.max(10, Math.round(Number(shared?.pageMarginPt ?? 36) * 0.3527));

  // Header
  doc.setFont(gurmukhiFont, 'bold');
  doc.setFontSize(13);
  doc.text('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ ॥', pageWidth / 2, 14, { align: 'center' });
  doc.setFontSize(12);
  doc.text('ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ — ਵਿੱਤੀ ਸਹਾਇਤਾ ਵਰਤੋਂ ਸਰਟੀਫਿਕੇਟ', pageWidth / 2, 21, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`UTILISATION CERTIFICATE (UC) • ${uc.certificateNo}`, pageWidth / 2, 28, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Institution: ${uc.branchName}   |   FY: ${uc.fiscalYear}   |   Sanction Ref: ${uc.sanctionRef} (${uc.sanctionDate})`, pageWidth / 2, 34, { align: 'center' });

  doc.setFont(gurmukhiFont, 'bold');
  doc.setFontSize(10);
  doc.text(`Grant: ${uc.grantName} (${uc.punjabiTitle})`, marginX, 42);

  const fmtInr = (v: number) => `Rs. ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const autoTable = (autoTableModule as any).default || (doc as any).autoTable;
  if (typeof autoTable === 'function') {
    autoTable(doc, {
      startY: 46,
      margin: { left: marginX, right: marginX },
      head: [['Grant Account Particular', 'Amount (INR)']],
      body: [
        ['1. Total Sanctioned Financial Assistance', fmtInr(uc.sanctionedAmount)],
        ['2. Opening Unspent Balance Carried Forward', fmtInr(uc.openingUnspentBalance)],
        ['3. Verified Bank Receipts Released During Period', fmtInr(uc.verifiedReceiptsInPeriod)],
        ['4. Interest Earned / Accrued on Grant Account', fmtInr(uc.interestEarned)],
        ['5. Total Grant Funds Available (2 + 3 + 4)', fmtInr(uc.totalAvailableForUtilisation)],
        ['6. Eligible Expenditure Recognised Against Approved Heads', fmtInr(uc.eligibleExpenditure)],
        ['7. Unpaid Outstanding Liabilities', fmtInr(uc.outstandingLiabilities)],
        ['8. Refunded / Surrendered to SGPC Head Office', fmtInr(uc.refundedOrSurrendered)],
        ['9. Closing Unspent / (Deficit) Cash Balance', fmtInr(uc.closingUnspentBalance)],
      ],
      styles: { font: gurmukhiFont, fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });

    const nextY = ((doc as any).lastAutoTable?.finalY || 120) + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`Supporting Voucher Schedule (${uc.supportingVouchers.length} Vouchers)`, marginX, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      margin: { left: marginX, right: marginX },
      head: [['Date', 'Voucher / Bill No', 'Particulars', 'Vendor / Payee', 'Mode', 'Amount (INR)']],
      body: uc.supportingVouchers.length > 0
        ? uc.supportingVouchers.map(v => [v.date, v.voucherRef, v.particulars, v.partyOrVendor, v.paymentMode, fmtInr(v.amount)])
        : [['—', '—', 'No posted grant vouchers found in period', '—', '—', fmtInr(0)]],
      styles: { font: gurmukhiFont, fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: 'bold' },
      columnStyles: { 5: { halign: 'right' } },
    });
  }

  // Verification QR + Official Signature Block
  const sigY = Math.min(pageHeight - 36, (((doc as any).lastAutoTable?.finalY || 180) + 14));
  try {
    const qrDataUrl = await generateQrDataUrl(uc.qrVerificationText, 120);
    if (qrDataUrl.startsWith('data:image')) {
      doc.addImage(qrDataUrl, 'PNG', pageWidth - marginX - 24, sigY - 8, 22, 22);
    }
  } catch {}

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Certified that the grant amount has been utilised strictly for the sanctioned SGPC educational purpose.', marginX, sigY);
  const cols = [
    'Accountant',
    'Principal',
    'Auditor / Secretary Education',
  ];
  const colW = (pageWidth - marginX * 2 - 28) / 3;
  cols.forEach((label, idx) => {
    const x = marginX + idx * colW;
    doc.line(x, sigY + 14, x + colW - 8, sigY + 14);
    doc.setFont(gurmukhiFont, 'bold');
    doc.text(label, x, sigY + 19);
  });

  return doc.output('blob');
}
