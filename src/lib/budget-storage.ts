import { firestore } from '@/firebase/firebase';
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import {
  BudgetDocument,
  BudgetHeadRow,
  BudgetRegistryEntry,
  InstructionRegistryEntry,
  BudgetStatus,
  BudgetType
} from '@/types/budget-builder';
import { SGPC_OFFICIAL_ACCOUNT_HEADS, generateDefaultBudgetHeadRows } from '@/app/dashboard/budgets/budget-master-heads';
import { SEED_SGPC_BUDGET, SEED_BUDGET_REGISTRY, SEED_INSTRUCTION_REGISTRY } from '@/app/dashboard/budgets/seed-sgpc-budget';
import { BudgetOfflineManager } from '@/lib/offline/pilot/budget-offline-manager';

export const budgetOfflineManager = new BudgetOfflineManager();

const STORAGE_KEYS = {
  BUDGETS: 'sgpc_budget_builder_documents_v2',
  REGISTRY: 'sgpc_budget_registry_entries_v2',
  INSTRUCTIONS: 'sgpc_instruction_registry_entries_v2'
};

// -------------------------------------------------------------
// LOCAL REPOSITORY (Works offline, desktop standalone & web)
// -------------------------------------------------------------
export function getLocalBudgets(): BudgetDocument[] {
  if (typeof window === 'undefined') return [SEED_SGPC_BUDGET];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUDGETS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.BUDGETS, JSON.stringify([SEED_SGPC_BUDGET]));
      return [SEED_SGPC_BUDGET];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [SEED_SGPC_BUDGET];
  } catch (e) {
    console.error('Error reading budgets from local storage', e);
    return [SEED_SGPC_BUDGET];
  }
}

export function saveLocalBudgets(budgets: BudgetDocument[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS.BUDGETS, JSON.stringify(budgets));
  } catch (e) {
    console.error('Error saving budgets to local storage', e);
  }
}

export function getLocalRegistry(): BudgetRegistryEntry[] {
  if (typeof window === 'undefined') return [SEED_BUDGET_REGISTRY];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REGISTRY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.REGISTRY, JSON.stringify([SEED_BUDGET_REGISTRY]));
      return [SEED_BUDGET_REGISTRY];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [SEED_BUDGET_REGISTRY];
  } catch (e) {
    console.error('Error reading budget registry from local storage', e);
    return [SEED_BUDGET_REGISTRY];
  }
}

export function saveLocalRegistry(entries: BudgetRegistryEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS.REGISTRY, JSON.stringify(entries));
  } catch (e) {
    console.error('Error saving budget registry to local storage', e);
  }
}

export function getLocalInstructions(): InstructionRegistryEntry[] {
  if (typeof window === 'undefined') return [SEED_INSTRUCTION_REGISTRY];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.INSTRUCTIONS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.INSTRUCTIONS, JSON.stringify([SEED_INSTRUCTION_REGISTRY]));
      return [SEED_INSTRUCTION_REGISTRY];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [SEED_INSTRUCTION_REGISTRY];
  } catch (e) {
    console.error('Error reading instruction registry from local storage', e);
    return [SEED_INSTRUCTION_REGISTRY];
  }
}

export function saveLocalInstructions(entries: InstructionRegistryEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS.INSTRUCTIONS, JSON.stringify(entries));
  } catch (e) {
    console.error('Error saving instruction registry to local storage', e);
  }
}

// -------------------------------------------------------------
// FIRESTORE + LOCAL MERGED OPERATIONS
// -------------------------------------------------------------

export async function fetchAllBudgets(branchId?: string): Promise<BudgetDocument[]> {
  const localList = getLocalBudgets();
  if (!firestore) return localList;

  try {
    const snap = await getDocs(collection(firestore, 'budget_documents'));
    if (!snap.empty) {
      const remoteList: BudgetDocument[] = [];
      snap.forEach(docSnap => {
        remoteList.push(docSnap.data() as BudgetDocument);
      });
      // Safely merge using offline manager: never overwrite local pending drafts!
      const { merged } = await budgetOfflineManager.mergeRemoteBudgets(remoteList, branchId || '');
      saveLocalBudgets(merged);
      return merged;
    }
  } catch (err) {
    console.warn('Firestore fetch budgets fallback to local cache:', err);
  }
  return localList;
}

export async function saveBudgetDocument(budget: BudgetDocument): Promise<BudgetDocument> {
  const updated: BudgetDocument = {
    ...budget,
    updatedAt: new Date().toISOString()
  };

  // Recalculate totals
  const proposedTotal = updated.heads.reduce((sum, h) => sum + (Number(h.proposedAmount) || 0), 0);
  const approvedTotal = updated.heads.reduce((sum, h) => sum + (Number(h.approvedAmount) || 0), 0);
  updated.proposedTotal = proposedTotal;
  updated.approvedTotal = approvedTotal;

  // Local storage update
  const current = getLocalBudgets();
  const existingIdx = current.findIndex(b => b.id === updated.id);
  if (existingIdx >= 0) {
    current[existingIdx] = updated;
  } else {
    current.unshift(updated);
  }
  saveLocalBudgets(current);

  // Durable offline manager & outbox
  try {
    await budgetOfflineManager.saveBudgetDraft(updated, {
      branchId: updated.branchId || 'default_branch',
      queueForSync: true,
    });
  } catch (offlineErr) {
    console.warn('Budget offline storage notice:', offlineErr);
  }

  // Firestore update
  if (firestore) {
    try {
      await setDoc(doc(firestore, 'budget_documents', updated.id), updated, { merge: true });
      const pendingOps = await budgetOfflineManager.getOutbox().getPendingOperations(updated.branchId);
      const match = pendingOps.find(op => op.entityId === updated.id);
      if (match) {
        await budgetOfflineManager.getOutbox().markSynced(match.id);
      }
    } catch (e) {
      console.warn('Could not save budget document to Firestore, queued in durable offline outbox:', e);
    }
  }

  return updated;
}

export async function deleteBudgetDocument(id: string): Promise<void> {
  const current = getLocalBudgets().filter(b => b.id !== id);
  saveLocalBudgets(current);

  if (firestore) {
    try {
      await deleteDoc(doc(firestore, 'budget_documents', id));
    } catch (e) {
      console.warn('Firestore delete error:', e);
    }
  }
}

// -------------------------------------------------------------
// WORKFLOW LIFECYCLE & REGISTRY INTEGRATION
// -------------------------------------------------------------

export async function updateBudgetStatus(
  budgetId: string,
  newStatus: BudgetStatus,
  user: string,
  notes?: string
): Promise<BudgetDocument | null> {
  const budgets = await fetchAllBudgets();
  const target = budgets.find(b => b.id === budgetId || b.budgetId === budgetId);
  if (!target) return null;

  target.status = newStatus;
  target.updatedAt = new Date().toISOString();

  if (newStatus === 'SUBMITTED') {
    target.submittedAt = new Date().toISOString();
    target.submittedBy = user;
  } else if (newStatus === 'CHANGES REQUESTED') {
    target.reviewNotes = notes || 'Changes requested by management.';
  } else if (newStatus === 'APPROVED' || newStatus === 'REGISTERED' || newStatus === 'ACTIVE') {
    target.approvedBy = user;
    target.approvedAt = new Date().toISOString();
    if (!target.registeredAt) target.registeredAt = new Date().toISOString();

    // Auto-populate approvedAmount if not set
    target.heads.forEach(h => {
      if (!h.approvedAmount || h.approvedAmount === 0) {
        h.approvedAmount = h.proposedAmount || (h.q1 + h.q2 + h.q3 + h.q4) || 0;
      }
    });

    // Auto Register
    await registerApprovedBudget(target, user, notes);
  }

  await saveBudgetDocument(target);
  return target;
}

// Automatically create Budget Registry entry & link to Instruction Registry
export async function registerApprovedBudget(
  budget: BudgetDocument,
  approvedBy: string,
  instructionNumber?: string
): Promise<{ registry: BudgetRegistryEntry; instruction?: InstructionRegistryEntry }> {
  const registryEntries = getLocalRegistry();

  // Mark previous versions for same institution & FY as SUPERSEDED
  registryEntries.forEach(entry => {
    if (
      entry.institutionId === budget.institutionId &&
      entry.financialYear === budget.financialYear &&
      entry.budgetId !== budget.budgetId
    ) {
      entry.status = 'SUPERSEDED';
    }
  });

  const registryId = `reg_${budget.budgetId.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const totalApproved = budget.heads
    .filter(h => h.category === 'expense')
    .reduce((sum, h) => sum + (Number(h.approvedAmount) || 0), 0);

  const registryEntry: BudgetRegistryEntry = {
    registryId,
    budgetId: budget.budgetId,
    institutionId: budget.institutionId,
    institutionName: budget.institutionName,
    budgetName: budget.budgetName,
    budgetHead: budget.budgetHead,
    financialYear: budget.financialYear,
    status: 'ACTIVE',
    approvedAmount: totalApproved || budget.approvedTotal || 0,
    approvedDate: new Date().toISOString().split('T')[0],
    approvedBy: approvedBy || budget.approvedBy || 'SGPC Authority',
    version: budget.version,
    instructionId: budget.instructionId || `INS-${budget.financialYear.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
    activeVersion: budget.version,
    documentId: budget.id,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const existingIdx = registryEntries.findIndex(e => e.registryId === registryId || e.budgetId === budget.budgetId);
  if (existingIdx >= 0) {
    registryEntries[existingIdx] = registryEntry;
  } else {
    registryEntries.unshift(registryEntry);
  }
  saveLocalRegistry(registryEntries);

  if (firestore) {
    try {
      await setDoc(doc(firestore, 'budget_registry', registryId), registryEntry, { merge: true });
    } catch (e) {
      console.warn('Firestore registry save error:', e);
    }
  }

  // Create or link Instruction Registry Entry
  let instructionEntry: InstructionRegistryEntry | undefined;
  if (registryEntry.instructionId) {
    const instructions = getLocalInstructions();
    const instId = `ins_${registryEntry.instructionId.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    instructionEntry = {
      id: instId,
      instructionId: registryEntry.instructionId,
      instructionNumber: instructionNumber || `SGPC/BUD/${budget.financialYear}/${registryEntry.instructionId.split('-').pop()}`,
      budgetId: budget.budgetId,
      institutionId: budget.institutionId,
      institutionName: budget.institutionName,
      financialYear: budget.financialYear,
      budgetVersion: budget.version,
      approvalStatus: 'APPROVED',
      effectiveDate: `${budget.financialYear.slice(0, 4)}-04-01`,
      subject: `Approved Financial Allocation Order for ${budget.budgetHead} (${budget.financialYear})`,
      issuer: 'Directorate of Education / SGPC Finance Wing, Amritsar',
      notes: `Official Sanction Order for Budget ID ${budget.budgetId}. Total Approved Cap: ₹${registryEntry.approvedAmount.toLocaleString()}`,
      createdAt: new Date().toISOString()
    };

    const exInstIdx = instructions.findIndex(i => i.instructionId === instructionEntry?.instructionId);
    if (exInstIdx >= 0) {
      instructions[exInstIdx] = instructionEntry;
    } else {
      instructions.unshift(instructionEntry);
    }
    saveLocalInstructions(instructions);

    if (firestore) {
      try {
        await setDoc(doc(firestore, 'instruction_registry', instId), instructionEntry, { merge: true });
      } catch (e) {
        console.warn('Firestore instruction save error:', e);
      }
    }
  }

  return { registry: registryEntry, instruction: instructionEntry };
}

// Create a new version of an approved budget (Budget Revision Workflow)
export async function createBudgetRevision(
  originalBudgetId: string,
  user: string,
  revisionRemarks: string
): Promise<BudgetDocument | null> {
  const budgets = await fetchAllBudgets();
  const original = budgets.find(b => b.id === originalBudgetId || b.budgetId === originalBudgetId);
  if (!original) return null;

  const newVersionNumber = (original.version || 1) + 1;
  const newBudgetId = `${original.budgetId.split('-v')[0]}-v${newVersionNumber}`;
  const newDocId = `doc_${newBudgetId.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

  const clonedHeads: BudgetHeadRow[] = original.heads.map(h => ({
    ...h,
    proposedAmount: h.approvedAmount || h.proposedAmount // start revision with current approved baseline
  }));

  const revisedBudget: BudgetDocument = {
    ...original,
    id: newDocId,
    budgetId: newBudgetId,
    budgetName: `${original.budgetName} (Rev. v${newVersionNumber})`,
    budgetType: 'Revised Budget',
    version: newVersionNumber,
    previousVersionId: original.budgetId,
    status: 'DRAFT',
    preparedBy: user,
    preparationDate: new Date().toISOString().split('T')[0],
    remarks: revisionRemarks,
    submittedAt: undefined,
    submittedBy: undefined,
    approvedAt: undefined,
    approvedBy: undefined,
    registeredAt: undefined,
    heads: clonedHeads,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  await saveBudgetDocument(revisedBudget);
  return revisedBudget;
}

// -------------------------------------------------------------
// DYNAMIC TRANSACTION INGESTION & QUARTERLY CALCULATION
// -------------------------------------------------------------

// Determines quarter index (1, 2, 3, 4) for an April–March financial year
export function getQuarterFromDate(dateInput: string | Date, financialYearStartYear?: number): 1 | 2 | 3 | 4 {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return 1;
  const month = d.getMonth(); // 0 = Jan, 3 = Apr, 6 = Jul, 9 = Oct

  // Standard Indian FY: April to March
  if (month >= 3 && month <= 5) return 1; // Apr - Jun
  if (month >= 6 && month <= 8) return 2; // Jul - Sep
  if (month >= 9 && month <= 11) return 3; // Oct - Dec
  return 4; // Jan - Mar
}

// Feeds actual financial ledger transactions into the budget heads
export function calculateBudgetActualsFromLedger(
  budget: BudgetDocument,
  transactions: any[]
): BudgetDocument {
  const updatedHeads = budget.heads.map(head => {
    let actualQ1 = 0;
    let actualQ2 = 0;
    let actualQ3 = 0;
    let actualQ4 = 0;

    const headNameLower = head.punjabiName.toLowerCase();
    const englishNameLower = head.englishName.toLowerCase();
    const headCodeLower = head.headCode.toLowerCase();

    transactions.forEach(tx => {
      // Check branch / institution match if provided
      if (budget.institutionId && tx.branchId && tx.branchId !== budget.institutionId && tx.branchId !== budget.branchId) {
        return;
      }

      // Check category match
      const txCategory = tx.category || tx.type || '';
      const txDesc = (tx.description || tx.head || tx.title || tx.budgetHeadName || '').toLowerCase();
      const txHead = (tx.budgetHeadId || tx.headId || tx.accountHead || '').toLowerCase();

      const matchesHead =
        txHead.includes(headCodeLower) ||
        txDesc.includes(headNameLower) ||
        txDesc.includes(englishNameLower) ||
        (head.subCategory && txCategory.toLowerCase().includes(head.subCategory.toLowerCase()));

      if (matchesHead) {
        const txAmount = Number(tx.amount || tx.debit || tx.credit || 0);
        const q = getQuarterFromDate(tx.date || tx.createdAt || new Date());
        if (q === 1) actualQ1 += txAmount;
        else if (q === 2) actualQ2 += txAmount;
        else if (q === 3) actualQ3 += txAmount;
        else if (q === 4) actualQ4 += txAmount;
      }
    });

    return {
      ...head,
      actualOpening: head.openingAmount || 0,
      actualQ1: actualQ1 || head.actualQ1 || 0,
      actualQ2: actualQ2 || head.actualQ2 || 0,
      actualQ3: actualQ3 || head.actualQ3 || 0,
      actualQ4: actualQ4 || head.actualQ4 || 0
    };
  });

  return {
    ...budget,
    heads: updatedHeads
  };
}

// -------------------------------------------------------------
// EXCEL EXPORT (Faithful replica of Budget_Report_2025.xlsx)
// -------------------------------------------------------------

export function exportBudgetToExcelFile(budget: BudgetDocument): Uint8Array {
  const wb = XLSX.utils.book_new();

  const historicalHeaders = budget.historicalYearHeaders && budget.historicalYearHeaders.length === 3
    ? budget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  const rows: any[][] = [];

  // Header rows
  rows.push(['ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥']);
  rows.push([`BUDGET REPORT ${budget.financialYear}`]);
  rows.push([`${budget.budgetName} — ${budget.budgetHead} [ID: ${budget.budgetId} | Ver: ${budget.version} | Status: ${budget.status}]`]);
  rows.push([
    'S.No',
    'ਨਾਮ ਖਾਤਾ',
    historicalHeaders[0],
    historicalHeaders[1],
    historicalHeaders[2],
    'Q1',
    'Q2',
    'Q3',
    'Q1+Q2+Q3',
    'Q4',
    `${budget.financialYear} Total`,
    `Approved Budget (${budget.financialYear.slice(-5)})`,
    `Demand (Proposed)`
  ]);

  // Split into Income, P/L Support, and Expense
  const incomeHeads = budget.heads.filter(h => h.category === 'income').sort((a, b) => a.sortOrder - b.sortOrder);
  const plHeads = budget.heads.filter(h => h.category === 'pl_support').sort((a, b) => a.sortOrder - b.sortOrder);
  const expenseHeads = budget.heads.filter(h => h.category === 'expense').sort((a, b) => a.sortOrder - b.sortOrder);

  // Helper for computing row values
  const computeHeadCols = (h: BudgetHeadRow) => {
    const y1 = h.historicalYears[historicalHeaders[0]] || 0;
    const y2 = h.historicalYears[historicalHeaders[1]] || 0;
    const y3 = h.historicalYears[historicalHeaders[2]] || 0;
    const q1 = Number(h.q1) || 0;
    const q2 = Number(h.q2) || 0;
    const q3 = Number(h.q3) || 0;
    const q1q2q3 = q1 + q2 + q3;
    const q4 = Number(h.q4) || 0;
    const fyTotal = q1q2q3 + q4;
    const approved = Number(h.approvedAmount) || 0;
    const demand = Number(h.demandNextYear) || Number(h.proposedAmount) || 0;
    return [y1, y2, y3, q1, q2, q3, q1q2q3, q4, fyTotal, approved, demand];
  };

  // Section 1: INCOME
  rows.push(['INCOME']);
  incomeHeads.forEach(h => {
    rows.push([h.sortOrder, h.punjabiName, ...computeHeadCols(h)]);
  });

  // Calculate Income sums
  const incomeSums = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  incomeHeads.forEach(h => {
    const cols = computeHeadCols(h);
    cols.forEach((val, idx) => {
      incomeSums[idx] += val;
    });
  });
  rows.push(['', 'ਆਮਦਨ ਜੋੜ', ...incomeSums]);

  // Section 2: P/L Support
  rows.push(['', 'ਘਾਟਾ', ...incomeSums.map(() => '-')]);
  rows.push(['P/L']);
  plHeads.forEach(h => {
    rows.push([h.sortOrder, h.punjabiName, ...computeHeadCols(h)]);
  });

  const plSums = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  plHeads.forEach(h => {
    const cols = computeHeadCols(h);
    cols.forEach((val, idx) => {
      plSums[idx] += val;
    });
  });
  rows.push(['', 'ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋ', ...plSums]);
  rows.push(['', 'ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ', ...plSums.map(() => '-')]);

  const totalIncomeAndSupport = incomeSums.map((inc, i) => inc + plSums[i]);
  rows.push(['', 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)', ...totalIncomeAndSupport]);

  // Section 3: EXPENSE
  rows.push(['EXPENSE']);
  expenseHeads.forEach(h => {
    rows.push([h.sortOrder, h.punjabiName, ...computeHeadCols(h)]);
  });

  const expenseSums = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  expenseHeads.forEach(h => {
    const cols = computeHeadCols(h);
    cols.forEach((val, idx) => {
      expenseSums[idx] += val;
    });
  });
  rows.push(['', 'ਕੁੱਲ ਖਰਚ ਜੋੜ', ...expenseSums]);

  // Surplus / Deficit
  const surplusSums = totalIncomeAndSupport.map((avail, i) => {
    const diff = avail - expenseSums[i];
    return diff > 0 ? diff : 0;
  });
  rows.push(['', 'ਬੱਚਤ', ...surplusSums]);
  rows.push(['', 'ਕੁੱਲ ਜੋੜ', ...expenseSums]);

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Set column widths
  ws['!cols'] = [
    { wch: 8 },  // S.No
    { wch: 38 }, // Head Name
    { wch: 14 }, // Y1
    { wch: 14 }, // Y2
    { wch: 14 }, // Y3
    { wch: 14 }, // Q1
    { wch: 14 }, // Q2
    { wch: 14 }, // Q3
    { wch: 16 }, // Q1+Q2+Q3
    { wch: 14 }, // Q4
    { wch: 16 }, // FY Total
    { wch: 20 }, // Approved Budget
    { wch: 18 }  // Demand
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Budget Report');
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(buffer);
}

// -------------------------------------------------------------
// EXCEL IMPORT ENGINE (Auto detects format & maps heads)
// -------------------------------------------------------------

export function parseBudgetFromExcelFile(
  fileBuffer: ArrayBuffer,
  meta: {
    institutionId: string;
    institutionName: string;
    budgetName: string;
    budgetHead: string;
    financialYear: string;
    budgetType: BudgetType;
    preparedBy: string;
  }
): BudgetDocument {
  const wb = XLSX.read(fileBuffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

  // Baseline template with all 77 official heads
  const defaultHeads = generateDefaultBudgetHeadRows();

  // Try to find historical headers from Row 3 or anywhere in top 10 rows
  let historicalHeaders = ['2022-23', '2023-24', '2024-25'];
  for (let r = 0; r < Math.min(10, data.length); r++) {
    const row = data[r];
    if (row && (row[0] === 'S.No' || row[1] === 'ਨਾਮ ਖਾਤਾ')) {
      if (row[2] && row[3] && row[4]) {
        historicalHeaders = [String(row[2]), String(row[3]), String(row[4])];
      }
      break;
    }
  }

  // Iterate over rows and map by Punjabi / English head name
  let currentCategory: 'income' | 'pl_support' | 'expense' = 'income';

  for (let r = 0; r < data.length; r++) {
    const row = data[r];
    if (!row || row.length === 0) continue;

    const firstCell = String(row[0] || '').trim();
    const secondCell = String(row[1] || '').trim();

    if (firstCell === 'INCOME' || secondCell === 'INCOME') {
      currentCategory = 'income';
      continue;
    }
    if (firstCell === 'P/L' || secondCell === 'P/L') {
      currentCategory = 'pl_support';
      continue;
    }
    if (firstCell === 'EXPENSE' || secondCell === 'EXPENSE') {
      currentCategory = 'expense';
      continue;
    }

    // Skip summary rows
    if (
      secondCell.includes('ਆਮਦਨ ਜੋੜ') ||
      secondCell.includes('ਘਾਟਾ') ||
      secondCell.includes('ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ') ||
      secondCell.includes('ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ') ||
      secondCell.includes('ਕੁੱਲ ਜੋੜ') ||
      secondCell.includes('ਬੱਚਤ')
    ) {
      continue;
    }

    const headName = secondCell || firstCell;
    if (!headName) continue;

    // Find match in default heads
    const targetHead = defaultHeads.find(h =>
      h.category === currentCategory && (
        h.punjabiName.replace(/\s+/g, '') === headName.replace(/\s+/g, '') ||
        headName.includes(h.punjabiName) ||
        h.punjabiName.includes(headName)
      )
    );

    if (targetHead) {
      targetHead.historicalYears[historicalHeaders[0]] = Number(row[2]) || 0;
      targetHead.historicalYears[historicalHeaders[1]] = Number(row[3]) || 0;
      targetHead.historicalYears[historicalHeaders[2]] = Number(row[4]) || 0;
      targetHead.q1 = Number(row[5]) || 0;
      targetHead.q2 = Number(row[6]) || 0;
      targetHead.q3 = Number(row[7]) || 0;
      targetHead.q4 = Number(row[9]) || 0;
      targetHead.approvedAmount = Number(row[11]) || Number(row[10]) || 0;
      targetHead.proposedAmount = Number(row[12]) || Number(row[10]) || 0;
      targetHead.demandNextYear = Number(row[12]) || 0;
      targetHead.openingAmount = targetHead.q1 ? Math.round(targetHead.q1 * 0.1) : 0;
    }
  }

  const budgetId = `BUD-${meta.financialYear.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`;
  const docId = `doc_${budgetId.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

  const proposedTotal = defaultHeads.reduce((s, h) => s + (Number(h.proposedAmount) || 0), 0);
  const approvedTotal = defaultHeads.reduce((s, h) => s + (Number(h.approvedAmount) || 0), 0);

  return {
    id: docId,
    budgetId,
    institutionId: meta.institutionId,
    institutionName: meta.institutionName,
    branchId: meta.institutionId,
    financialYear: meta.financialYear,
    budgetName: meta.budgetName,
    budgetHead: meta.budgetHead,
    budgetType: meta.budgetType || 'Annual Budget',
    preparationDate: new Date().toISOString().split('T')[0],
    effectiveFinancialYear: meta.financialYear,
    description: `Imported from Excel Budget Report on ${new Date().toLocaleDateString()}`,
    preparedBy: meta.preparedBy || 'Accounts Wing',
    status: 'DRAFT',
    version: 1,
    historicalYearHeaders: historicalHeaders,
    heads: defaultHeads,
    proposedTotal,
    approvedTotal,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

// -------------------------------------------------------------
// DYNAMIC PDF REPORT (Matches 2-Page Official SGPC Summary Format)
// -------------------------------------------------------------

export function generateBudgetSummaryPdf(budget: BudgetDocument): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const historicalHeaders = budget.historicalYearHeaders && budget.historicalYearHeaders.length === 3
    ? budget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  // Top Gurmukhi Header
  doc.setFontSize(14);
  doc.setTextColor(30, 41, 59);
  doc.text('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥', pageWidth / 2, 30, { align: 'center' });

  // Institution & Budget Metadata
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(budget.institutionName || budget.budgetHead, pageWidth / 2, 50, { align: 'center' });

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    `BUDGET NAME: ${budget.budgetName.toUpperCase()}  •  BUDGET HEAD: ${budget.budgetHead.toUpperCase()}  •  FINANCIAL YEAR: ${budget.financialYear}`,
    pageWidth / 2,
    68,
    { align: 'center' }
  );

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `BUDGET ID: ${budget.budgetId}  |  VERSION: ${budget.version}  |  STATUS: ${budget.status}  |  DATE: ${budget.preparationDate || new Date().toISOString().split('T')[0]}`,
    pageWidth / 2,
    82,
    { align: 'center' }
  );

  // Table Columns
  const tableHeaders = [
    'S.No',
    'Account Head (ਨਾਮ ਖਾਤਾ)',
    historicalHeaders[0],
    historicalHeaders[1],
    historicalHeaders[2],
    'Q1',
    'Q2',
    'Q3',
    'Q1+Q2+Q3',
    'Q4',
    `${budget.financialYear} Total`,
    'Approved Budget',
    'Proposed Demand'
  ];

  const incomeHeads = budget.heads.filter(h => h.category === 'income').sort((a, b) => a.sortOrder - b.sortOrder);
  const plHeads = budget.heads.filter(h => h.category === 'pl_support').sort((a, b) => a.sortOrder - b.sortOrder);
  const expenseHeads = budget.heads.filter(h => h.category === 'expense').sort((a, b) => a.sortOrder - b.sortOrder);

  const formatNum = (num: number) => (num ? num.toLocaleString('en-IN') : '-');

  const buildHeadRow = (h: BudgetHeadRow) => {
    const y1 = h.historicalYears[historicalHeaders[0]] || 0;
    const y2 = h.historicalYears[historicalHeaders[1]] || 0;
    const y3 = h.historicalYears[historicalHeaders[2]] || 0;
    const q1 = Number(h.q1) || 0;
    const q2 = Number(h.q2) || 0;
    const q3 = Number(h.q3) || 0;
    const q1q2q3 = q1 + q2 + q3;
    const q4 = Number(h.q4) || 0;
    const fyTotal = q1q2q3 + q4;
    const approved = Number(h.approvedAmount) || 0;
    const demand = Number(h.demandNextYear) || Number(h.proposedAmount) || 0;

    return [
      String(h.sortOrder),
      `${h.punjabiName} (${h.englishName})`,
      formatNum(y1),
      formatNum(y2),
      formatNum(y3),
      formatNum(q1),
      formatNum(q2),
      formatNum(q3),
      formatNum(q1q2q3),
      formatNum(q4),
      formatNum(fyTotal),
      formatNum(approved),
      formatNum(demand)
    ];
  };

  const bodyData: any[][] = [];

  // 1. Income Section
  bodyData.push([{ content: 'SECTION 1: REVENUE & INCOME HEADS (ਆਮਦਨ)', colSpan: 13, styles: { fontStyle: 'bold', fillColor: [238, 242, 255], textColor: [30, 58, 138] } }]);
  incomeHeads.forEach(h => bodyData.push(buildHeadRow(h)));

  const incomeSumValues = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  incomeHeads.forEach(h => {
    const y1 = h.historicalYears[historicalHeaders[0]] || 0;
    const y2 = h.historicalYears[historicalHeaders[1]] || 0;
    const y3 = h.historicalYears[historicalHeaders[2]] || 0;
    const q1 = Number(h.q1) || 0;
    const q2 = Number(h.q2) || 0;
    const q3 = Number(h.q3) || 0;
    const q4 = Number(h.q4) || 0;
    const approved = Number(h.approvedAmount) || 0;
    const demand = Number(h.demandNextYear) || Number(h.proposedAmount) || 0;

    incomeSumValues[0] += y1;
    incomeSumValues[1] += y2;
    incomeSumValues[2] += y3;
    incomeSumValues[3] += q1;
    incomeSumValues[4] += q2;
    incomeSumValues[5] += q3;
    incomeSumValues[6] += (q1 + q2 + q3);
    incomeSumValues[7] += q4;
    incomeSumValues[8] += (q1 + q2 + q3 + q4);
    incomeSumValues[9] += approved;
    incomeSumValues[10] += demand;
  });

  bodyData.push([
    '',
    'ਆਮਦਨ ਜੋੜ (TOTAL REVENUE INCOME)',
    ...incomeSumValues.map(v => formatNum(v))
  ]);

  // 2. P/L Support Section
  bodyData.push([{ content: 'SECTION 2: P/L & SGPC CENTRAL FINANCIAL ASSISTANCE (ਵਿੱਤੀ ਸਹਾਇਤਾ)', colSpan: 13, styles: { fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } }]);
  plHeads.forEach(h => bodyData.push(buildHeadRow(h)));

  const plSumValues = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  plHeads.forEach(h => {
    const y1 = h.historicalYears[historicalHeaders[0]] || 0;
    const y2 = h.historicalYears[historicalHeaders[1]] || 0;
    const y3 = h.historicalYears[historicalHeaders[2]] || 0;
    const q1 = Number(h.q1) || 0;
    const q2 = Number(h.q2) || 0;
    const q3 = Number(h.q3) || 0;
    const q4 = Number(h.q4) || 0;
    const approved = Number(h.approvedAmount) || 0;
    const demand = Number(h.demandNextYear) || Number(h.proposedAmount) || 0;

    plSumValues[0] += y1;
    plSumValues[1] += y2;
    plSumValues[2] += y3;
    plSumValues[3] += q1;
    plSumValues[4] += q2;
    plSumValues[5] += q3;
    plSumValues[6] += (q1 + q2 + q3);
    plSumValues[7] += q4;
    plSumValues[8] += (q1 + q2 + q3 + q4);
    plSumValues[9] += approved;
    plSumValues[10] += demand;
  });

  bodyData.push([
    '',
    'ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ (TOTAL SGPC SUPPORT)',
    ...plSumValues.map(v => formatNum(v))
  ]);

  // Combined Available Funds Row
  const totalFunds = incomeSumValues.map((v, i) => v + plSumValues[i]);
  bodyData.push([
    '',
    'ਕੁੱਲ ਆਮਦਨ + ਸਹਾਇਤਾ ਜੋੜ (AVAILABLE FUNDS)',
    ...totalFunds.map(v => formatNum(v))
  ]);

  // 3. Expense Section
  bodyData.push([{ content: 'SECTION 3: INSTITUTIONAL OPERATING EXPENDITURE (ਖਰਚੇ)', colSpan: 13, styles: { fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [153, 27, 27] } }]);
  expenseHeads.forEach(h => bodyData.push(buildHeadRow(h)));

  const expenseSumValues = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  expenseHeads.forEach(h => {
    const y1 = h.historicalYears[historicalHeaders[0]] || 0;
    const y2 = h.historicalYears[historicalHeaders[1]] || 0;
    const y3 = h.historicalYears[historicalHeaders[2]] || 0;
    const q1 = Number(h.q1) || 0;
    const q2 = Number(h.q2) || 0;
    const q3 = Number(h.q3) || 0;
    const q4 = Number(h.q4) || 0;
    const approved = Number(h.approvedAmount) || 0;
    const demand = Number(h.demandNextYear) || Number(h.proposedAmount) || 0;

    expenseSumValues[0] += y1;
    expenseSumValues[1] += y2;
    expenseSumValues[2] += y3;
    expenseSumValues[3] += q1;
    expenseSumValues[4] += q2;
    expenseSumValues[5] += q3;
    expenseSumValues[6] += (q1 + q2 + q3);
    expenseSumValues[7] += q4;
    expenseSumValues[8] += (q1 + q2 + q3 + q4);
    expenseSumValues[9] += approved;
    expenseSumValues[10] += demand;
  });

  bodyData.push([
    '',
    'ਕੁੱਲ ਖਰਚ ਜੋੜ (TOTAL OPERATING EXPENDITURE)',
    ...expenseSumValues.map(v => formatNum(v))
  ]);

  // Surplus / Deficit
  const surplusDeficit = totalFunds.map((avail, i) => avail - expenseSumValues[i]);
  bodyData.push([
    '',
    'ਬੱਚਤ / (ਘਾਟਾ) NET SURPLUS / (DEFICIT)',
    ...surplusDeficit.map(v => formatNum(v))
  ]);

  (doc as any).autoTable({
    startY: 95,
    head: [tableHeaders],
    body: bodyData,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 3,
      valign: 'middle',
      font: 'helvetica'
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center'
    },
    columnStyles: {
      0: { cellWidth: 28, halign: 'center' },
      1: { cellWidth: 160 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right', fontStyle: 'bold' },
      9: { halign: 'right' },
      10: { halign: 'right', fontStyle: 'bold' },
      11: { halign: 'right', fontStyle: 'bold' },
      12: { halign: 'right' }
    },
    didDrawPage: (data: any) => {
      // Signature lines on final page
      const pageCount = doc.internal.pages.length - 1;
      if (data.pageNumber === pageCount) {
        const bottomY = doc.internal.pageSize.getHeight() - 40;
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Prepared By: ___________________', 40, bottomY);
        doc.text('Verified By: ___________________', pageWidth / 3, bottomY);
        doc.text('Audited By: ___________________', (pageWidth / 3) * 2, bottomY);
        doc.text('Approved By (SGPC): ___________________', pageWidth - 190, bottomY);
      }
    }
  });

  return doc;
}
