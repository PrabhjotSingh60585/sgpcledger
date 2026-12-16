/**
 * SGPC Ledger — Admin Budget Management 4.0:
 * Central Budget Master, 16-Group Consolidation, Branch Head Allocation Register & Next-Year Demand Control
 *
 * Pure, framework-free P0/P1 engine:
 * - Integer paise arithmetic (no floating-point drift)
 * - 16 primary consolidation groups covering all 77 official master heads (12 income + 4 P/L support + 61 expense)
 * - Branch Allocation Policy resolver (branches cannot invent or retain unallocated heads)
 * - Group × Head × Branch Consolidated Matrix (Demand, Approved, Revised, Actual, Commitments kept strictly separate)
 */

import type { BudgetCategory, BudgetDocument, BudgetHeadRow, BudgetMasterHead } from '@/types/budget-builder';

export interface BudgetGroupDefinition {
  groupId: string;
  code: string;
  category: BudgetCategory;
  englishName: string;
  punjabiName: string;
  sortOrder: number;
  active: boolean;
}

export interface BranchHeadAssignment {
  branchId: string;
  headId: string;
  included: boolean;
  required: boolean;
  demandCeiling?: number | null;
  notes?: string;
}

export interface BranchAllocationPolicy {
  policyId: string;
  financialYear: string;
  version: number;
  published: boolean;
  publishedAt?: string;
  publishedBy?: string;
  assignments: Record<string, BranchHeadAssignment[]>; // keyed by branchId
}

export interface MissingHeadRequest {
  requestId: string;
  branchId: string;
  financialYear: string;
  proposedEnglishName: string;
  proposedPunjabiName?: string;
  suggestedGroupId?: string;
  reason: string;
  informationalAmount?: number;
  status: 'PENDING' | 'GRANTED' | 'DENIED';
  requestedBy: string;
  requestedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ConsolidatedCell {
  branchId: string;
  state: 'NA' | 'PENDING' | 'VALUE';
  amountPaise: number;
  isExplicitZero: boolean;
}

export interface ConsolidatedHeadRow {
  headId: string;
  headCode: string;
  groupId: string;
  category: BudgetCategory;
  englishName: string;
  punjabiName: string;
  byBranch: Record<string, ConsolidatedCell>;
  allocatedBranchCount: number;
  submittedBranchCount: number;
  totalPaise: number;
}

export interface ConsolidatedGroupSection {
  group: BudgetGroupDefinition;
  heads: ConsolidatedHeadRow[];
  byBranchTotalPaise: Record<string, number>;
  groupTotalPaise: number;
}

export interface ConsolidatedBudgetMatrix {
  financialYear: string;
  scenario: 'demandNextYear' | 'proposedAmount' | 'approvedAmount' | 'actual';
  branches: Array<{ branchId: string; branchName: string; completeness: 'COMPLETE' | 'PENDING' | 'MISSING' }>;
  groups: ConsolidatedGroupSection[];
  categoryTotalsPaise: Record<BudgetCategory, number>;
  byBranchCategoryTotalsPaise: Record<string, Record<BudgetCategory, number>>;
  complete: boolean;
  certified: boolean;
  missingBranches: string[];
}

export function toBudgetPaise(amount: number | string | null | undefined): number {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromBudgetPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export const PROPOSED_BUDGET_GROUPS: BudgetGroupDefinition[] = [
  { groupId: 'GRP-INC-01', code: 'INC-G01', category: 'income', englishName: '01. Student Fees & Arrears', punjabiName: '01. ਵਿਦਿਆਰਥੀ ਫ਼ੀਸਾਂ ਅਤੇ ਬਕਾਏ', sortOrder: 1, active: true },
  { groupId: 'GRP-INC-02', code: 'INC-G02', category: 'income', englishName: '02. Donations & Contributions', punjabiName: '02. ਦਾਨ ਅਤੇ ਭੇਟਾਵਾਂ', sortOrder: 2, active: true },
  { groupId: 'GRP-INC-03', code: 'INC-G03', category: 'income', englishName: '03. Transport & Ancillary Receipts', punjabiName: '03. ਟਰਾਂਸਪੋਰਟ ਅਤੇ ਹੋਰ ਪ੍ਰਾਪਤੀਆਂ', sortOrder: 3, active: true },

  { groupId: 'GRP-PL-01', code: 'PL-G01', category: 'pl_support', englishName: '01. SGPC Central Fund Support', punjabiName: '01. ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਕੇਂਦਰੀ ਫੰਡ ਸਹਾਇਤਾ', sortOrder: 4, active: true },

  { groupId: 'GRP-EXP-01', code: 'EXP-G01', category: 'expense', englishName: '01. Establishment, Payroll & Staff Welfare', punjabiName: '01. ਤਨਖ਼ਾਹਾਂ ਅਤੇ ਸਟਾਫ਼ ਭਲਾਈ', sortOrder: 5, active: true },
  { groupId: 'GRP-EXP-02', code: 'EXP-G02', category: 'expense', englishName: '02. Capital, Building & Civil Infrastructure', punjabiName: '02. ਇਮਾਰਤ ਉਸਾਰੀ ਅਤੇ ਮੁਰੰਮਤ', sortOrder: 6, active: true },
  { groupId: 'GRP-EXP-03', code: 'EXP-G03', category: 'expense', englishName: '03. Academic Equipment, Laboratories & Digital Education', punjabiName: '03. ਅਕਾਦਮਿਕ ਸਾਜ਼ੋ-ਸਾਮਾਨ, ਲੈਬ ਅਤੇ ਡਿਜੀਟਲ ਸਿੱਖਿਆ', sortOrder: 7, active: true },
  { groupId: 'GRP-EXP-04', code: 'EXP-G04', category: 'expense', englishName: '04. Examination, Academic Programs & Student Activities', punjabiName: '04. ਪ੍ਰੀਖਿਆਵਾਂ, ਸਮਾਗਮ ਅਤੇ ਵਿਦਿਆਰਥੀ ਗਤੀਵਿਧੀਆਂ', sortOrder: 8, active: true },
  { groupId: 'GRP-EXP-05', code: 'EXP-G05', category: 'expense', englishName: '05. Transport & Fleet', punjabiName: '05. ਟਰਾਂਸਪੋਰਟ ਅਤੇ ਵਾਹਨ', sortOrder: 9, active: true },
  { groupId: 'GRP-EXP-06', code: 'EXP-G06', category: 'expense', englishName: '06. Utilities, Energy & Electrical', punjabiName: '06. ਬਿਜਲੀ, ਪਾਣੀ ਅਤੇ ਊਰਜਾ', sortOrder: 10, active: true },
  { groupId: 'GRP-EXP-07', code: 'EXP-G07', category: 'expense', englishName: '07. Campus Operations & Maintenance', punjabiName: '07. ਕੈਂਪਸ ਸੰਭਾਲ ਅਤੇ ਸਫ਼ਾਈ', sortOrder: 11, active: true },
  { groupId: 'GRP-EXP-08', code: 'EXP-G08', category: 'expense', englishName: '08. Administration, Communications & Hospitality', punjabiName: '08. ਪ੍ਰਸ਼ਾਸਨ, ਡਾਕ ਅਤੇ ਮਹਿਮਾਨ ਨਿਵਾਜ਼ੀ', sortOrder: 12, active: true },
  { groupId: 'GRP-EXP-09', code: 'EXP-G09', category: 'expense', englishName: '09. Regulatory, Affiliation, Governance & Audit', punjabiName: '09. ਮਾਨਤਾ, ਬੋਰਡ ਫ਼ੀਸ ਅਤੇ ਆਡਿਟ', sortOrder: 13, active: true },
  { groupId: 'GRP-EXP-10', code: 'EXP-G10', category: 'expense', englishName: '10. Safety, Security, Health & Compliance', punjabiName: '10. ਸੁਰੱਖਿਆ, ਸੀ.ਸੀ.ਟੀ.ਵੀ. ਅਤੇ ਸਿਹਤ', sortOrder: 14, active: true },
  { groupId: 'GRP-EXP-11', code: 'EXP-G11', category: 'expense', englishName: '11. Admissions & Publicity', punjabiName: '11. ਦਾਖ਼ਲਾ ਅਤੇ ਇਸ਼ਤਿਹਾਰਬਾਜ਼ੀ', sortOrder: 15, active: true },
  { groupId: 'GRP-EXP-12', code: 'EXP-G12', category: 'expense', englishName: '12. Finance, Banking & Reserves', punjabiName: '12. ਬੈਂਕਿੰਗ ਖ਼ਰਚੇ ਅਤੇ ਰਾਖਵਾਂ ਫੰਡ', sortOrder: 16, active: true },
];

export const OFFICIAL_HEAD_GROUP_MAP: Record<string, string> = {
  // Income (12)
  'INC-01': 'GRP-INC-01', 'INC-02': 'GRP-INC-01', 'INC-03': 'GRP-INC-01', 'INC-04': 'GRP-INC-01',
  'INC-05': 'GRP-INC-02', 'INC-06': 'GRP-INC-02',
  'INC-07': 'GRP-INC-03', 'INC-08': 'GRP-INC-03', 'INC-09': 'GRP-INC-03', 'INC-10': 'GRP-INC-03', 'INC-11': 'GRP-INC-03', 'INC-12': 'GRP-INC-03',
  // P/L Support (4)
  'PL-01': 'GRP-PL-01', 'PL-02': 'GRP-PL-01', 'PL-03': 'GRP-PL-01', 'PL-04': 'GRP-PL-01',
  // Expense (61)
  'EXP-01': 'GRP-EXP-01', 'EXP-02': 'GRP-EXP-01', 'EXP-28': 'GRP-EXP-01', 'EXP-41': 'GRP-EXP-01', 'EXP-52': 'GRP-EXP-01', 'EXP-56': 'GRP-EXP-01',
  'EXP-03': 'GRP-EXP-02', 'EXP-05': 'GRP-EXP-02', 'EXP-06': 'GRP-EXP-02', 'EXP-48': 'GRP-EXP-02',
  'EXP-04': 'GRP-EXP-03', 'EXP-07': 'GRP-EXP-03', 'EXP-08': 'GRP-EXP-03', 'EXP-12': 'GRP-EXP-03', 'EXP-13': 'GRP-EXP-03',
  'EXP-39': 'GRP-EXP-03', 'EXP-40': 'GRP-EXP-03', 'EXP-43': 'GRP-EXP-03', 'EXP-44': 'GRP-EXP-03', 'EXP-60': 'GRP-EXP-03',
  'EXP-14': 'GRP-EXP-04', 'EXP-24': 'GRP-EXP-04', 'EXP-25': 'GRP-EXP-04', 'EXP-26': 'GRP-EXP-04', 'EXP-30': 'GRP-EXP-04',
  'EXP-16': 'GRP-EXP-05', 'EXP-17': 'GRP-EXP-05', 'EXP-18': 'GRP-EXP-05', 'EXP-19': 'GRP-EXP-05', 'EXP-20': 'GRP-EXP-05',
  'EXP-09': 'GRP-EXP-06', 'EXP-21': 'GRP-EXP-06', 'EXP-22': 'GRP-EXP-06', 'EXP-23': 'GRP-EXP-06', 'EXP-53': 'GRP-EXP-06',
  'EXP-10': 'GRP-EXP-07', 'EXP-32': 'GRP-EXP-07', 'EXP-38': 'GRP-EXP-07', 'EXP-54': 'GRP-EXP-07', 'EXP-59': 'GRP-EXP-07', 'EXP-61': 'GRP-EXP-07',
  'EXP-31': 'GRP-EXP-08', 'EXP-34': 'GRP-EXP-08', 'EXP-37': 'GRP-EXP-08', 'EXP-55': 'GRP-EXP-08',
  'EXP-15': 'GRP-EXP-09', 'EXP-35': 'GRP-EXP-09', 'EXP-36': 'GRP-EXP-09', 'EXP-49': 'GRP-EXP-09', 'EXP-50': 'GRP-EXP-09', 'EXP-51': 'GRP-EXP-09',
  'EXP-11': 'GRP-EXP-10', 'EXP-27': 'GRP-EXP-10', 'EXP-42': 'GRP-EXP-10', 'EXP-57': 'GRP-EXP-10', 'EXP-58': 'GRP-EXP-10',
  'EXP-45': 'GRP-EXP-11', 'EXP-46': 'GRP-EXP-11', 'EXP-47': 'GRP-EXP-11',
  'EXP-29': 'GRP-EXP-12', 'EXP-33': 'GRP-EXP-12',
};

export function resolveHeadGroupId(head: Pick<BudgetMasterHead, 'headCode' | 'category'> & { groupId?: string }): string {
  if (head.groupId) return head.groupId;
  const mapped = OFFICIAL_HEAD_GROUP_MAP[String(head.headCode || '').trim().toUpperCase()];
  if (mapped) return mapped;
  if (head.category === 'income') return 'GRP-INC-03';
  if (head.category === 'pl_support') return 'GRP-PL-01';
  return 'GRP-EXP-08';
}

export function resolvePermittedHeadsForBranch(
  masterCatalog: BudgetMasterHead[],
  policy: BranchAllocationPolicy | null | undefined,
  branchId: string,
  targetFY: string
): {
  published: boolean;
  version: number;
  permittedHeads: BudgetMasterHead[];
  requiredHeadIds: Set<string>;
  ceilingsByHeadId: Record<string, number>;
} {
  if (!policy || !policy.published || policy.financialYear !== targetFY || !branchId) {
    return {
      published: false,
      version: policy?.version || 0,
      permittedHeads: [],
      requiredHeadIds: new Set(),
      ceilingsByHeadId: {},
    };
  }
  const branchAssignments = (policy.assignments[branchId] || []).filter((a) => a.included);
  const assignmentByHead = new Map<string, BranchHeadAssignment>();
  const requiredHeadIds = new Set<string>();
  const ceilingsByHeadId: Record<string, number> = {};

  for (const a of branchAssignments) {
    assignmentByHead.set(a.headId, a);
    if (a.required) requiredHeadIds.add(a.headId);
    if (typeof a.demandCeiling === 'number' && Number.isFinite(a.demandCeiling) && a.demandCeiling >= 0) {
      ceilingsByHeadId[a.headId] = a.demandCeiling;
    }
  }

  const permittedHeads = masterCatalog.filter((h) => h.active && assignmentByHead.has(h.headId));
  return {
    published: true,
    version: policy.version,
    permittedHeads,
    requiredHeadIds,
    ceilingsByHeadId,
  };
}

export function validateBranchDraftHeads(
  draftHeads: BudgetHeadRow[],
  permittedHeadIds: Set<string>
): {
  valid: boolean;
  validHeads: BudgetHeadRow[];
  unallocatedConflicts: BudgetHeadRow[];
  duplicateHeadIds: string[];
} {
  const seen = new Set<string>();
  const validHeads: BudgetHeadRow[] = [];
  const unallocatedConflicts: BudgetHeadRow[] = [];
  const duplicateHeadIds: string[] = [];

  for (const h of draftHeads) {
    if (seen.has(h.headId)) {
      duplicateHeadIds.push(h.headId);
      continue;
    }
    seen.add(h.headId);
    if (!permittedHeadIds.has(h.headId)) {
      unallocatedConflicts.push(h);
    } else {
      validHeads.push(h);
    }
  }

  return {
    valid: unallocatedConflicts.length === 0 && duplicateHeadIds.length === 0,
    validHeads,
    unallocatedConflicts,
    duplicateHeadIds,
  };
}

export function buildConsolidatedBudgetMatrix(params: {
  masterCatalog: BudgetMasterHead[];
  groups?: BudgetGroupDefinition[];
  budgets: BudgetDocument[];
  branches: Array<{ branchId: string; branchName: string }>;
  financialYear: string;
  scenario: 'demandNextYear' | 'proposedAmount' | 'approvedAmount' | 'actual';
  policy?: BranchAllocationPolicy | null;
}): ConsolidatedBudgetMatrix {
  const groups = (params.groups || PROPOSED_BUDGET_GROUPS).slice().sort((a, b) => a.sortOrder - b.sortOrder);

  // Pick single authoritative budget document per branchId + financialYear (excluding VOIDED)
  const budgetByBranch = new Map<string, BudgetDocument>();
  for (const b of params.budgets) {
    if (b.financialYear !== params.financialYear) continue;
    if (b.status === 'VOIDED') continue;
    const bId = String(b.branchId || b.institutionId || '').trim();
    if (!bId) continue;
    const prev = budgetByBranch.get(bId);
    if (!prev || (b.version || 0) >= (prev.version || 0)) {
      budgetByBranch.set(bId, b);
    }
  }

  const branchSummaries = params.branches.map((br) => {
    const doc = budgetByBranch.get(br.branchId);
    const completeness: 'COMPLETE' | 'PENDING' | 'MISSING' = !doc
      ? 'MISSING'
      : doc.status === 'DRAFT'
      ? 'PENDING'
      : 'COMPLETE';
    return { ...br, completeness };
  });

  const missingBranches = branchSummaries.filter((b) => b.completeness !== 'COMPLETE').map((b) => b.branchName);

  const byBranchCategoryTotalsPaise: Record<string, Record<BudgetCategory, number>> = {};
  for (const br of branchSummaries) {
    byBranchCategoryTotalsPaise[br.branchId] = { income: 0, pl_support: 0, expense: 0 };
  }
  const categoryTotalsPaise: Record<BudgetCategory, number> = { income: 0, pl_support: 0, expense: 0 };

  const headRowsByGroup = new Map<string, ConsolidatedHeadRow[]>();
  for (const g of groups) headRowsByGroup.set(g.groupId, []);

  for (const head of params.masterCatalog) {
    const groupId = resolveHeadGroupId(head);
    const byBranch: Record<string, ConsolidatedCell> = {};
    let allocatedBranchCount = 0;
    let submittedBranchCount = 0;
    let totalPaise = 0;

    for (const br of branchSummaries) {
      const doc = budgetByBranch.get(br.branchId);
      const isAllocated = params.policy?.published
        ? Boolean((params.policy.assignments[br.branchId] || []).find((a) => a.headId === head.headId && a.included))
        : Boolean(doc?.heads.some((h) => h.headId === head.headId || h.headCode === head.headCode));

      if (!isAllocated) {
        byBranch[br.branchId] = { branchId: br.branchId, state: 'NA', amountPaise: 0, isExplicitZero: false };
        continue;
      }
      allocatedBranchCount += 1;

      const row = doc?.heads.find((h) => h.headId === head.headId || h.headCode === head.headCode);
      if (!doc || !row) {
        byBranch[br.branchId] = { branchId: br.branchId, state: 'PENDING', amountPaise: 0, isExplicitZero: false };
        continue;
      }

      submittedBranchCount += 1;
      let rawAmount = 0;
      if (params.scenario === 'demandNextYear') rawAmount = Number(row.demandNextYear ?? 0);
      else if (params.scenario === 'proposedAmount') rawAmount = Number(row.proposedAmount ?? 0);
      else if (params.scenario === 'approvedAmount') rawAmount = Number(row.approvedAmount ?? 0);
      else {
        rawAmount =
          (Number(row.actualQ1 ?? 0) || 0) +
          (Number(row.actualQ2 ?? 0) || 0) +
          (Number(row.actualQ3 ?? 0) || 0) +
          (Number(row.actualQ4 ?? 0) || 0);
      }

      const paise = toBudgetPaise(rawAmount);
      byBranch[br.branchId] = {
        branchId: br.branchId,
        state: 'VALUE',
        amountPaise: paise,
        isExplicitZero: paise === 0,
      };
      totalPaise += paise;
      byBranchCategoryTotalsPaise[br.branchId][head.category] += paise;
      categoryTotalsPaise[head.category] += paise;
    }

    const bucket = headRowsByGroup.get(groupId);
    if (bucket) {
      bucket.push({
        headId: head.headId,
        headCode: head.headCode,
        groupId,
        category: head.category,
        englishName: head.englishName,
        punjabiName: head.punjabiName,
        byBranch,
        allocatedBranchCount,
        submittedBranchCount,
        totalPaise,
      });
    }
  }

  const groupSections: ConsolidatedGroupSection[] = groups.map((group) => {
    const heads = headRowsByGroup.get(group.groupId) || [];
    const byBranchTotalPaise: Record<string, number> = {};
    let groupTotalPaise = 0;
    for (const br of branchSummaries) byBranchTotalPaise[br.branchId] = 0;
    for (const h of heads) {
      groupTotalPaise += h.totalPaise;
      for (const br of branchSummaries) {
        byBranchTotalPaise[br.branchId] += h.byBranch[br.branchId]?.amountPaise || 0;
      }
    }
    return { group, heads, byBranchTotalPaise, groupTotalPaise };
  });

  const complete = missingBranches.length === 0;
  return {
    financialYear: params.financialYear,
    scenario: params.scenario,
    branches: branchSummaries,
    groups: groupSections,
    categoryTotalsPaise,
    byBranchCategoryTotalsPaise,
    complete,
    certified: complete,
    missingBranches,
  };
}
