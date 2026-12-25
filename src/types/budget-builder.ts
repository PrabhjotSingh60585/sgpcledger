export type BudgetStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER REVIEW'
  | 'CHANGES REQUESTED'
  | 'APPROVED'
  | 'REGISTERED'
  | 'ACTIVE'
  | 'SUPERSEDED'
  | 'CLOSED'
  | 'VOIDED';

export type BudgetType =
  | 'Annual Budget'
  | 'Revised Budget'
  | 'Supplementary Budget'
  | 'Special Budget';

export type BudgetCategory = 'income' | 'pl_support' | 'expense';

export interface BudgetMasterHead {
  headId: string;
  headCode: string;
  punjabiName: string;
  englishName: string;
  category: BudgetCategory;
  subCategory?: string;
  active: boolean;
  sortOrder: number;
  openingBalanceAllowed: boolean;
  quarterWiseBudgetAllowed: boolean;
  actualTransactionsAllowed: boolean;
  remarks?: string;
}

export interface BudgetHeadRow {
  headId: string;
  headCode: string;
  punjabiName: string;
  englishName: string;
  category: BudgetCategory;
  subCategory?: string;
  sortOrder: number;

  // Historical Years (e.g. 2022-23, 2023-24, 2024-25)
  historicalYears: { [yearKey: string]: number };

  // Opening Data
  openingAmount: number; // Opening Income, Expense, or P/L
  openingAdjustment?: number;
  openingRemarks?: string;

  // Quarters
  q1: number;
  q2: number;
  q3: number;
  // Note: q1_q2_q3 is computed: q1 + q2 + q3
  q4: number;
  // Note: fyTotal is computed: q1 + q2 + q3 + q4

  // Proposed vs Approved
  proposedAmount: number; // Entered during draft / preparation
  approvedAmount: number; // Set upon approval
  demandNextYear: number; // Demand 26-27 or next FY

  // Actuals Tracking (fed automatically from transactions)
  actualOpening?: number;
  actualQ1?: number;
  actualQ2?: number;
  actualQ3?: number;
  actualQ4?: number;

  notes?: string;
}

export interface BudgetDocument {
  id: string; // e.g. "doc-uuid" or "bud-2027-0001"
  budgetId: string; // Official ID e.g. "BUD-2027-0001"
  institutionId: string;
  institutionName: string;
  branchId?: string;
  financialYear: string; // e.g. "2027-2028" or "2026-2027"
  budgetName: string; // e.g. "School Budget 2027–28"
  budgetHead: string; // e.g. "Baba Ajapal Singh Khalsa Public School, Nabha"
  budgetType: BudgetType;
  preparationDate: string;
  effectiveFinancialYear: string;
  description?: string;
  preparedBy: string;
  remarks?: string;

  // Workflow & Approval
  status: BudgetStatus;
  version: number;
  previousVersionId?: string;
  submittedAt?: string;
  submittedBy?: string;
  reviewNotes?: string;
  approvedBy?: string;
  approvedAt?: string;
  registeredAt?: string;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
  instructionId?: string;

  // Historical Year Headers in grid
  historicalYearHeaders: string[]; // e.g. ['2022-23', '2023-24', '2024-25']

  // Rows
  heads: BudgetHeadRow[];
  /** Institution-specific SGPC Budget 2026-27 proforma schedules and annexures. */
  officialProformaData?: Record<string, string | number | boolean | null>;
  /** Official SGPC Budget Portal (CreateGrid) 77-subhead + custom heads/subheads state. */
  officialGridData?: {
    financialYearStart: number;
    entries: Record<
      string,
      {
        y1: number;
        y2: number;
        prevQ4: number;
        y3: number;
        q1: number;
        q2: number;
        q3: number;
        q4: number;
        approved: number;
        demandNext: number;
      }
    >;
    customHeads?: Array<{
      id: string;
      printSNo: number;
      category: 'INCOME' | 'PL' | 'EXPENSE';
      titlePa: string;
      titleEn?: string;
      displayTitle: string;
      isCustom?: boolean;
    }>;
    customSubheads?: Array<{
      id: string;
      printSNo: number;
      category: 'INCOME' | 'PL' | 'EXPENSE';
      headId: string;
      namePa: string;
      nameEn?: string;
      isCustom?: boolean;
    }>;
    updatedAt?: string;
    sourceInstituteId?: string;
  };
  lockedRows?: string[];
  lockedColumns?: string[];
  lockedByAdminId?: string;

  // Totals Cache
  proposedTotal: number;
  financeDataFetchedAt?: string;
  financeSourceFY?: string;
  approvedTotal: number;

  createdAt: string;
  updatedAt: string;
}

export interface BudgetRegistryEntry {
  registryId: string;
  budgetId: string;
  institutionId: string;
  institutionName: string;
  budgetName: string;
  budgetHead: string;
  financialYear: string;
  status: 'ACTIVE' | 'SUPERSEDED' | 'CLOSED';
  approvedAmount: number;
  approvedDate: string;
  approvedBy: string;
  version: number;
  instructionId?: string;
  activeVersion: number;
  documentId: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstructionRegistryEntry {
  id: string;
  instructionId: string; // e.g. "INS-2027-089"
  instructionNumber: string;
  budgetId: string;
  institutionId: string;
  institutionName: string;
  financialYear: string;
  budgetVersion: number;
  approvalStatus: string;
  effectiveDate: string;
  subject: string;
  issuer: string; // e.g. "SGPC Directorate of Education"
  notes?: string;
  signedCopyUrl?: string;
  createdAt: string;
}

export interface BudgetHeadRowOverride {
  sortOrder?: number;
  punjabiName?: string;
  englishName?: string;
  historicalYears?: Record<string, number>;
  q1?: number;
  q2?: number;
  q3?: number;
  q4?: number;
  approvedAmount?: number;
  demandNextYear?: number;
}

export type BudgetRowOverrides = Record<string, BudgetHeadRowOverride>;

export interface BudgetColumnHeaderOverrides {
  sNo?: string;
  accountHead?: string;
  previousYear1?: string;
  previousYear2?: string;
  previousYear3?: string;
  q1?: string;
  q2?: string;
  q3?: string;
  q1q2q3?: string;
  q4?: string;
  fyTotal?: string;
  approved?: string;
  demand?: string;
}

export interface BudgetMetadataOverrides {
  institutionName?: string;
  budgetName?: string;
  budgetHead?: string;
  financialYear?: string;
  version?: string | number;
  status?: string;
}

export type BudgetRevisionRequestType =
  | 'Supplementary Budget'
  | 'Reappropriation'
  | 'Budget Surrender'
  | 'Emergency Expenditure'
  | 'Revised Estimate'
  | 'Capital Project Demand';

export type BudgetRevisionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED';

export interface BudgetRevisionRequest {
  id: string;
  budgetId: string;
  financialYear: string;
  branchId?: string;
  institutionName: string;
  requestType: BudgetRevisionRequestType;
  targetHeadId: string;
  targetHeadCode: string;
  targetHeadName: string;
  sourceHeadId?: string;
  sourceHeadCode?: string;
  sourceHeadName?: string;
  existingAllocation: number;
  actualExpenditure: number;
  committedAmount: number;
  remainingFunds: number;
  requestedAmount: number;
  justification: string;
  supportingDocRef?: string;
  status: BudgetRevisionStatus;
  requestedBy: string;
  requestedByRole?: string;
  requestedAt: string;
  reviewedBy?: string;
  reviewedByRole?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
  appliedAt?: string;
}

export interface BudgetCellHistoryEntry {
  id: string;
  budgetId: string;
  headId: string;
  headCode: string;
  headName: string;
  field: string;
  previousValue: number | string;
  modifiedValue: number | string;
  modifiedBy: string;
  modifiedAt: string;
}


