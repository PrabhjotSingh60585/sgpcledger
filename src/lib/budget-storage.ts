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
import '@/lib/pdf/autotable-compat';
import {
  BudgetDocument,
  BudgetHeadRow,
  BudgetRegistryEntry,
  InstructionRegistryEntry,
  BudgetStatus,
  BudgetType,
  BudgetRowOverrides,
  BudgetColumnHeaderOverrides,
  BudgetMetadataOverrides
} from '@/types/budget-builder';
import type { PdfSettings, BudgetPdfColumnKey } from '@/lib/types';
import { SGPC_OFFICIAL_ACCOUNT_HEADS, generateDefaultBudgetHeadRows } from '@/app/dashboard/budgets/budget-master-heads';
import { BudgetOfflineManager } from '@/lib/offline/pilot/budget-offline-manager';
import { generateQrDataUrl } from '@/lib/qr-code';
import { ensureGurmukhiPdfFonts, getGurmukhiFontName } from '@/lib/pdf-gurmukhi-fonts';

export const budgetOfflineManager = new BudgetOfflineManager();

const STORAGE_KEYS = {
  BUDGETS: 'sgpc_budget_builder_documents_v2',
  REGISTRY: 'sgpc_budget_registry_entries_v2',
  INSTRUCTIONS: 'sgpc_instruction_registry_entries_v2'
};

// -------------------------------------------------------------
// LOCAL REPOSITORY (Works offline, desktop standalone & web)
// -------------------------------------------------------------

const PUNJABI_AUTO_HEAL_MAP: [RegExp | string, string][] = [
  [/ਸਲਾਨਾ/g, 'ਸਾਲਾਨਾ'],
  [/ਦਾਖਲਾ/g, 'ਦਾਖ਼ਲਾ'],
  [/ਟਿਉ[ਸ਼ਸ]ਨ/g, 'ਟਿਊਸ਼ਨ'],
  [/ਪਹਿਲੇ ਸਾਲ ਦੀ ਬਕਾਇਆ/g, 'ਪਿਛਲੇ ਸਾਲ ਦੀ ਬਕਾਇਆ'],
  [/ਕਰਾਇਆ/g, 'ਕਿਰਾਇਆ'],
  [/ਵਤੀ ਸਹਾਇਤਾ/g, 'ਵਿੱਤੀ ਸਹਾਇਤਾ'],
  [/ਵਿਤੀ ਸਹਾਇਤਾ/g, 'ਵਿੱਤੀ ਸਹਾਇਤਾ'],
  [/[ਵਵੱ]ੰਡੀ ਸਹਾਇਤਾ/g, 'ਵਿੱਤੀ ਸਹਾਇਤਾ'],
  [/[ਵਵੱ]ੱਡੀ ਸਹਾਇਤਾ/g, 'ਵਿੱਤੀ ਸਹਾਇਤਾ'],
  [/ਯੂਨੀਫਾਰਮੋ ਕਮੇਟੀ/g, 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ'],
  [/ਯੂਨੀਫਾਰਮੋ/g, 'ਸ਼੍ਰੋਮਣੀ'],
  [/ਇੰਫਰਾਸਟਰ[ੱਕਕ]+ਚਰ/g, 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ'],
  [/ਤਰੱਕੀ ਇਮਾਰਤਾਂ/g, 'ਨਵੀਂ ਇਮਾਰਤ ਉਸਾਰੀ ਅਤੇ ਵਾਧੇ ਲਈ ਸਹਾਇਤਾ'],
  [/ਅੇਲ\.ਈ\.ਡੀ\./g, 'ਐਲ.ਈ.ਡੀ.'],
  [/ਖੇਡਿੰਗ ਖਰਚ/g, 'ਖੇਡਾਂ ਦਾ ਸਾਮਾਨ'],
  [/ਸਕਿਉੁਰਟੀ/g, 'ਕੈਂਪਸ ਸੁਰੱਖਿਆ ਸੇਵਾਵਾਂ (ਸਕਿਓਰਿਟੀ ਗਾਰਡ)'],
  [/ਰਪੇਅਰ/g, 'ਰਿਪੇਅਰ'],
  [/ਰਪੋਰਟ/g, 'ਰਿਪੋਰਟ'],
  [/ਪ੍ਰਵਾਨਗਿਤ ਬਜਟ/g, 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ'],
  [/ਪ੍ਰਵਾਨਗਿਤ/g, 'ਪ੍ਰਵਾਨਿਤ'],
  [/ਪ੍ਰਵਾਨਤ ਬਜਟ/g, 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ'],
  [/ਪ੍ਰਵਾਨਤ/g, 'ਪ੍ਰਵਾਨਿਤ'],
  [/ਮੱਦ ਖਾਤਾ/g, 'ਨਾਮ ਖਾਤਾ'],
  [/ਲੇਬਜ਼/g, 'ਲੈਬਾਂ'],
  [/ਲੈਬ-ਵੈਬ ਲੈਬਜ਼ ਦੇ ਖਰਚ/g, 'ਵੱਖ-ਵੱਖ ਲੈਬਾਂ ਦਾ ਖ਼ਰਚਾ'],
  [/ਲੈਬ-ਵੈਬ ਲੈਬਜ਼/g, 'ਵੱਖ-ਵੱਖ ਲੈਬਾਂ'],
  [/ਲੈਬ-ਵੈਬ/g, 'ਵੱਖ-ਵੱਖ ਲੈਬਾਂ'],
  [/ਅਨਕਵਰਡ ਸਟਾਫ/g, 'ਅਣਕਵਰਡ ਸਟਾਫ਼'],
  [/ਅਨਕਵਰਡ/g, 'ਅਣਕਵਰਡ'],
  [/ਫ਼ਤਹ॥/g, 'ਫ਼ਤਹਿ॥'],
  [/ਫਤਹ॥/g, 'ਫ਼ਤਹਿ॥'],
  [/ਫਤਹ(?!\w)/g, 'ਫ਼ਤਹਿ'],
  [/ਸੇਵਿੰਗ ਬੈਂਕ ਖਾਤੇ ਦਾ ਵਿਆਜ/g, 'ਬੱਚਤ ਬੈਂਕ ਖਾਤੇ ਦਾ ਵਿਆਜ'],
  [/ਸੇਵਿੰਗਜ਼ ਬੈਂਕ ਖਾਤੇ ਦਾ ਵਿਆਜ/g, 'ਬੱਚਤ ਬੈਂਕ ਖਾਤੇ ਦਾ ਵਿਆਜ'],
  [/ਹੋਰ ਵਸੀਲੇ ਤੋਂ ਆਮਦਨ/g, 'ਹੋਰ ਵਸੀਲਿਆਂ ਤੋਂ ਆਮਦਨ'],
  [/ਫੋਟੋ ਸਟੇਟ/g, 'ਫੋਟੋਸਟੇਟ'],
  [/ਡਾਇਰੈਕਟਰੇਟ/g, 'ਡਾਇਰੈਕਟੋਰੇਟ'],
];

export function cleanPunjabiGurmukhiText(text: string): string {
  if (!text) return text;
  let res = text;
  for (const [pattern, replacement] of PUNJABI_AUTO_HEAL_MAP) {
    res = res.replace(pattern, replacement);
  }
  return res;
}

export function normalizeBudgetDocument(budget: BudgetDocument): BudgetDocument {
  if (!budget || !Array.isArray(budget.heads)) return budget;

  const masterByCode = new Map(SGPC_OFFICIAL_ACCOUNT_HEADS.map(m => [m.headCode, m]));
  const masterById = new Map(SGPC_OFFICIAL_ACCOUNT_HEADS.map(m => [m.headId, m]));
  const masterByEng = new Map(SGPC_OFFICIAL_ACCOUNT_HEADS.map(m => [m.englishName.trim().toLowerCase(), m]));

  const updatedHeads = budget.heads.map(head => {
    const engKey = head.englishName ? head.englishName.trim().toLowerCase() : '';
    const master = masterByCode.get(head.headCode) || masterById.get(head.headId) || (engKey ? masterByEng.get(engKey) : undefined);
    let punjabiName = head.punjabiName;
    let englishName = head.englishName;

    if (master) {
      punjabiName = master.punjabiName;
      englishName = master.englishName;
    } else {
      punjabiName = cleanPunjabiGurmukhiText(punjabiName);
    }

    // Apply secondary safety pass for Gurmukhi purity
    punjabiName = cleanPunjabiGurmukhiText(punjabiName);

    return {
      ...head,
      punjabiName,
      englishName
    };
  });

  return {
    ...budget,
    budgetName: cleanPunjabiGurmukhiText(budget.budgetName || ''),
    budgetHead: cleanPunjabiGurmukhiText(budget.budgetHead || ''),
    institutionName: cleanPunjabiGurmukhiText(budget.institutionName || ''),
    heads: updatedHeads
  };
}

const DEMO_BUDGET_IDS = new Set(['doc_bud_2027_0001', 'BUD-2027-0001']);
const DEMO_REGISTRY_IDS = new Set(['REG-2027-0001']);
const DEMO_INSTRUCTION_IDS = new Set(['INS-2026-0042']);

export function createBlankBranchBudgetDocument(params?: {
  branchId?: string;
  institutionName?: string;
  financialYear?: string;
  preparedBy?: string;
}): BudgetDocument {
  const fy = params?.financialYear || '2026-2027';
  const branch = params?.branchId || '';
  const name = params?.institutionName || (branch ? `Branch (${branch})` : 'Active Branch');
  return {
    id: `branch_live_${branch || 'default'}_${fy}`,
    budgetId: `BUD-LIVE-${fy}`,
    institutionId: branch || 'live-branch',
    institutionName: name,
    branchId: branch,
    financialYear: fy,
    budgetName: `${name} Budget (${fy})`,
    budgetHead: name,
    budgetType: 'Annual Budget',
    preparationDate: new Date().toISOString().slice(0, 10),
    effectiveFinancialYear: fy,
    description: 'Live branch budget synchronized directly with branch financial accounts.',
    preparedBy: params?.preparedBy || 'Branch Accounts Section',
    status: 'DRAFT',
    version: 1,
    historicalYearHeaders: [],
    heads: generateDefaultBudgetHeadRows(),
    proposedTotal: 0,
    approvedTotal: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function getLocalBudgets(): BudgetDocument[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUDGETS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const rawList: BudgetDocument[] = Array.isArray(parsed) ? parsed : [];
    const nonDemoList = rawList.filter(
      b => b && !DEMO_BUDGET_IDS.has(b.id) && !DEMO_BUDGET_IDS.has(b.budgetId) && b.institutionId !== 'inst_nabha_01'
    );
    const normalizedList = nonDemoList.map(b => normalizeBudgetDocument(b));

    // Persist cleaned list if demo items were stripped or Gurmukhi sanitized
    try {
      const normalizedJson = JSON.stringify(normalizedList);
      if (normalizedJson !== raw) {
        localStorage.setItem(STORAGE_KEYS.BUDGETS, normalizedJson);
      }
    } catch {}

    return normalizedList;
  } catch (e) {
    console.error('Error reading budgets from local storage', e);
    return [];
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
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REGISTRY);
    if (!raw) return [];
    const parsed: BudgetRegistryEntry[] = JSON.parse(raw);
    const cleaned = Array.isArray(parsed) ? parsed.filter(r => r && !DEMO_REGISTRY_IDS.has(r.registryId)) : [];
    if (cleaned.length !== (Array.isArray(parsed) ? parsed.length : 0)) {
      localStorage.setItem(STORAGE_KEYS.REGISTRY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch (e) {
    console.error('Error reading budget registry from local storage', e);
    return [];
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
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.INSTRUCTIONS);
    if (!raw) return [];
    const parsed: InstructionRegistryEntry[] = JSON.parse(raw);
    const cleaned = Array.isArray(parsed) ? parsed.filter(i => i && !DEMO_INSTRUCTION_IDS.has(i.id) && !DEMO_INSTRUCTION_IDS.has(i.instructionId)) : [];
    if (cleaned.length !== (Array.isArray(parsed) ? parsed.length : 0)) {
      localStorage.setItem(STORAGE_KEYS.INSTRUCTIONS, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch (e) {
    console.error('Error reading instruction registry from local storage', e);
    return [];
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
  const localList = getLocalBudgets().filter(
    b => !branchId || !b.branchId || b.branchId === branchId || b.institutionId === branchId
  );
  if (!firestore) return localList;

  try {
    const snap = await getDocs(collection(firestore, 'budget_documents'));
    if (!snap.empty) {
      const remoteList: BudgetDocument[] = [];
      snap.forEach(docSnap => {
        const data = docSnap.data() as BudgetDocument;
        if (DEMO_BUDGET_IDS.has(data.id) || DEMO_BUDGET_IDS.has(data.budgetId) || data.institutionId === 'inst_nabha_01') {
          return;
        }
        if (branchId && data.branchId && data.branchId !== branchId && data.institutionId !== branchId) {
          return;
        }
        remoteList.push(data);
      });
      // Safely merge using offline manager: never overwrite local pending drafts!
      const { merged } = await budgetOfflineManager.mergeRemoteBudgets(remoteList, branchId || '');
      const cleanedMerged = merged.filter(
        b => !DEMO_BUDGET_IDS.has(b.id) && !DEMO_BUDGET_IDS.has(b.budgetId) && b.institutionId !== 'inst_nabha_01'
      );
      saveLocalBudgets(cleanedMerged);
      return cleanedMerged;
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

  // Do not let normal edits silently reactivate an archived budget.
  // A VOIDED document may only be persisted by the dedicated archive path.
  if (updated.status !== 'VOIDED') {
    const existing = getLocalBudgets().find(item => item.id === updated.id);
    if (existing?.status === 'VOIDED') {
      throw new Error('Cannot overwrite a voided budget. Create a replacement.');
    }
  }

  // Recalculate totals
  const proposedTotal = updated.heads.reduce((sum, h) => sum + (Number(h.proposedAmount) || 0), 0);
  const approvedTotal = updated.heads.reduce((sum, h) => sum + (Number(h.approvedAmount) || 0), 0);
  updated.proposedTotal = proposedTotal;
  updated.approvedTotal = approvedTotal;

  // Approved-budget voiding is an authoritative financial-control operation.
  // Never report success from a local cache/outbox if the central write failed.
  // Keep local and remote state unchanged on failure so another branch cannot
  // continue using an incorrect budget while this browser shows it as voided.
  if (updated.status === 'VOIDED') {
    throw new Error('Approved budgets can only be archived through the server-verified, event-bound one-time permission workflow.');
  }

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
  // Approved financial records are immutable: use the audited void/replacement
  // workflow, never a destructive delete. Check the authoritative record first.
  if (!firestore) throw new Error('Budget deletion requires a live database connection.');
  const remote = await getDoc(doc(firestore, 'budget_documents', id));
  const existing = remote.exists() ? remote.data() as BudgetDocument : getLocalBudgets().find(b => b.id === id);
  if (!existing) throw new Error('Budget not found; refusing an unverified deletion.');
  if (existing.status !== 'DRAFT') {
    throw new Error('Only draft budgets may be deleted. Approved, mapped, registered and voided budgets must be retained for audit.');
  }
  // Delete remotely first; never hide a failed deletion behind a local update.
  await deleteDoc(doc(firestore, 'budget_documents', id));
  saveLocalBudgets(getLocalBudgets().filter(b => b.id !== id));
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

  // Never resurrect an archived sanctioned budget through a stale UI or import.
  if (target.status === 'VOIDED' && newStatus !== 'VOIDED') {
    throw new Error('Voided budgets are immutable. Create a replacement budget instead.');
  }
  // The archive operation has its own authenticated flow and mandatory audit metadata.
  if (newStatus === 'VOIDED') {
    throw new Error('Use the approved-budget archive workflow with a reason and verified authorization.');
  }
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

    // Populate approvedAmount only when explicitly undefined/null (preserve explicit 0 sanction)
    target.heads.forEach(h => {
      if (h.approvedAmount === undefined || h.approvedAmount === null) {
        h.approvedAmount = 0;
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
      // Strict branch match: never allocate missing-branch transactions into a branch head
      const expectedBranch = budget.branchId || budget.institutionId;
      if (expectedBranch && (!tx.branchId || (tx.branchId !== budget.branchId && tx.branchId !== budget.institutionId))) {
        return;
      }
      const rawTxDate = tx.date || tx.createdAt;
      if (!rawTxDate) {
        return;
      }

      // Check exact mapped head ID/code first; fallback to exact headCode match only (no substring category duplication)
      const txDesc = (tx.description || tx.head || tx.title || tx.budgetHeadName || '').toLowerCase();
      const txHead = (tx.budgetHeadId || tx.headId || tx.accountHead || '').toLowerCase();

      const matchesHead =
        txHead === head.headId.toLowerCase() ||
        txHead === headCodeLower ||
        txDesc.includes(headCodeLower) ||
        txDesc === englishNameLower ||
        txDesc === headNameLower;

      if (matchesHead) {
        const txAmount = Number(tx.amount || tx.debit || tx.credit || 0);
        const q = getQuarterFromDate(rawTxDate);
        if (q === 1) actualQ1 += txAmount;
        else if (q === 2) actualQ2 += txAmount;
        else if (q === 3) actualQ3 += txAmount;
        else if (q === 4) actualQ4 += txAmount;
      }
    });

    return {
      ...head,
      actualOpening: head.openingAmount || 0,
      actualQ1,
      actualQ2,
      actualQ3,
      actualQ4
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

export type BudgetReportLanguageMode = 'pa' | 'bilingual' | 'en';

export function exportBudgetToExcelFile(
  rawBudget: BudgetDocument,
  options: {
    langMode?: BudgetReportLanguageMode;
    overrides?: BudgetRowOverrides;
    columnHeaderOverrides?: BudgetColumnHeaderOverrides;
    metadataOverrides?: BudgetMetadataOverrides;
  } = {}
): Uint8Array {
  const budget = normalizeBudgetDocument(rawBudget);
  const langMode = options.langMode || 'bilingual';
  const wb = XLSX.utils.book_new();

  const colOverrides = options.columnHeaderOverrides || {};
  const metaOverrides = options.metadataOverrides || {};

  const effectiveBudget = {
    ...budget,
    institutionName: metaOverrides.institutionName || budget.institutionName,
    budgetName: metaOverrides.budgetName || budget.budgetName,
    budgetHead: metaOverrides.budgetHead || budget.budgetHead,
    financialYear: metaOverrides.financialYear || budget.financialYear,
    version: metaOverrides.version !== undefined ? metaOverrides.version : budget.version,
    status: (metaOverrides.status as any) || budget.status,
  };

  const historicalHeaders = effectiveBudget.historicalYearHeaders && effectiveBudget.historicalYearHeaders.length === 3
    ? effectiveBudget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  const rows: any[][] = [];
  const localized = (pa: string, en: string) =>
    langMode === 'pa' ? pa : langMode === 'en' ? en : `${pa} / ${en}`;
  const headName = (head: BudgetHeadRow) =>
    langMode === 'pa' ? head.punjabiName : langMode === 'en' ? head.englishName : `${head.punjabiName} (${head.englishName})`;
  const punjabiStatus = (({ DRAFT: 'ਮਸੌਦਾ', SUBMITTED: 'ਜਮ੍ਹਾਂ', 'UNDER REVIEW': 'ਸਮੀਖਿਆ ਅਧੀਨ', 'CHANGES REQUESTED': 'ਸੋਧਾਂ ਦੀ ਬੇਨਤੀ', APPROVED: 'ਪ੍ਰਵਾਨਿਤ', REGISTERED: 'ਦਰਜ', ACTIVE: 'ਚਾਲੂ', SUPERSEDED: 'ਬਦਲਿਆ ਗਿਆ', CLOSED: 'ਬੰਦ', VOIDED: 'ਰੱਦ ਕੀਤਾ ਗਿਆ' } as Record<string, string>)[effectiveBudget.status] || '');
  const statusLabel = langMode === 'pa'
    ? punjabiStatus
    : langMode === 'en'
      ? effectiveBudget.status
      : `${punjabiStatus} / ${effectiveBudget.status}`;

  // Header rows
  rows.push([localized('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ॥', 'IK ONKAR WAHEGURU JI KI FATEH')]);
  rows.push([`${localized('ਬਜਟ ਰਿਪੋਰਟ', 'BUDGET REPORT')} ${effectiveBudget.financialYear}`]);
  rows.push([
    `${effectiveBudget.budgetName} — ${effectiveBudget.budgetHead} [${localized('ਆਈ.ਡੀ.', 'ID')}: ${effectiveBudget.budgetId} | ${localized('ਵਰਜਨ', 'Version')}: ${effectiveBudget.version} | ${localized('ਸਥਿਤੀ', 'Status')}: ${statusLabel}]`
  ]);
  rows.push([
    colOverrides.sNo || localized('ਲੜੀ', 'S.No'),
    colOverrides.accountHead || localized('ਨਾਮ ਖਾਤਾ', 'Account Head'),
    colOverrides.previousYear1 || historicalHeaders[0],
    colOverrides.previousYear2 || historicalHeaders[1],
    colOverrides.previousYear3 || historicalHeaders[2],
    colOverrides.q1 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੧' : langMode === 'en' ? 'Q1' : 'ਤਿਮਾਹੀ ੧ / Q1'),
    colOverrides.q2 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੨' : langMode === 'en' ? 'Q2' : 'ਤਿਮਾਹੀ ੨ / Q2'),
    colOverrides.q3 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੩' : langMode === 'en' ? 'Q3' : 'ਤਿਮਾਹੀ ੩ / Q3'),
    colOverrides.q1q2q3 || (langMode === 'pa' ? '੯ ਮਹੀਨੇ ਜੋੜ' : langMode === 'en' ? 'Q1+Q2+Q3' : '੯ ਮਹੀਨੇ ਜੋੜ / Q1+Q2+Q3'),
    colOverrides.q4 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੪' : langMode === 'en' ? 'Q4' : 'ਤਿਮਾਹੀ ੪ / Q4'),
    colOverrides.fyTotal || (langMode === 'pa' ? `${effectiveBudget.financialYear} ਸਾਲਾਨਾ ਕੁੱਲ` : langMode === 'en' ? `${effectiveBudget.financialYear} Total` : `${effectiveBudget.financialYear} ਸਾਲਾਨਾ ਕੁੱਲ / Total`),
    colOverrides.approved || (langMode === 'pa' ? `ਪ੍ਰਵਾਨਿਤ ਬਜਟ (${effectiveBudget.financialYear.slice(-5)})` : langMode === 'en' ? `Approved Budget (${effectiveBudget.financialYear.slice(-5)})` : `ਪ੍ਰਵਾਨਿਤ ਬਜਟ / Approved (${effectiveBudget.financialYear.slice(-5)})`),
    colOverrides.demand || localized('ਅਗਲੇ ਸਾਲ ਦੀ ਮੰਗ', 'Demand Next FY')
  ]);

  const applyOverridesToHead = (h: BudgetHeadRow): BudgetHeadRow => {
    const ov = options.overrides?.[h.headId];
    if (!ov) return h;
    return {
      ...h,
      sortOrder: ov.sortOrder !== undefined ? ov.sortOrder : h.sortOrder,
      punjabiName: ov.punjabiName !== undefined ? ov.punjabiName : h.punjabiName,
      englishName: ov.englishName !== undefined ? ov.englishName : h.englishName,
      historicalYears: ov.historicalYears ? { ...h.historicalYears, ...ov.historicalYears } : h.historicalYears,
      q1: ov.q1 !== undefined ? ov.q1 : h.q1,
      q2: ov.q2 !== undefined ? ov.q2 : h.q2,
      q3: ov.q3 !== undefined ? ov.q3 : h.q3,
      q4: ov.q4 !== undefined ? ov.q4 : h.q4,
      approvedAmount: ov.approvedAmount !== undefined ? ov.approvedAmount : h.approvedAmount,
      demandNextYear: ov.demandNextYear !== undefined ? ov.demandNextYear : h.demandNextYear,
      proposedAmount: ov.demandNextYear !== undefined ? ov.demandNextYear : h.proposedAmount,
    };
  };

  // Split into Income, P/L Support, and Expense with overrides applied
  const incomeHeads = budget.heads.filter(h => h.category === 'income').map(applyOverridesToHead).sort((a, b) => a.sortOrder - b.sortOrder);
  const plHeads = budget.heads.filter(h => h.category === 'pl_support').map(applyOverridesToHead).sort((a, b) => a.sortOrder - b.sortOrder);
  const expenseHeads = budget.heads.filter(h => h.category === 'expense').map(applyOverridesToHead).sort((a, b) => a.sortOrder - b.sortOrder);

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
  rows.push([localized('ਆਮਦਨ', 'INCOME')]);
  incomeHeads.forEach(h => {
    rows.push([h.sortOrder, headName(h), ...computeHeadCols(h)]);
  });

  // Calculate Income sums
  const incomeSums = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  incomeHeads.forEach(h => {
    const cols = computeHeadCols(h);
    cols.forEach((val, idx) => {
      incomeSums[idx] += val;
    });
  });
  rows.push(['', localized('ਆਮਦਨ ਜੋੜ', 'TOTAL INCOME'), ...incomeSums]);

  // Section 2: P/L Support
  rows.push(['', localized('ਘਾਟਾ', 'DEFICIT'), ...incomeSums.map(() => '-')]);
  rows.push([localized('ਵਿੱਤੀ ਸਹਾਇਤਾ', 'P/L SUPPORT')]);
  plHeads.forEach(h => {
    rows.push([h.sortOrder, headName(h), ...computeHeadCols(h)]);
  });

  const plSums = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  plHeads.forEach(h => {
    const cols = computeHeadCols(h);
    cols.forEach((val, idx) => {
      plSums[idx] += val;
    });
  });
  rows.push(['', localized('ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ', 'TOTAL FINANCIAL SUPPORT FROM SGPC'), ...plSums]);
  rows.push(['', localized('ਸਹਾਇਤਾ ਤੋਂ ਬਾਅਦ ਘਾਟਾ', 'DEFICIT AFTER SUPPORT'), ...plSums.map(() => '-')]);

  const totalIncomeAndSupport = incomeSums.map((inc, i) => inc + plSums[i]);
  rows.push(['', localized('ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)', 'TOTAL (INCOME + SUPPORT)'), ...totalIncomeAndSupport]);

  // Section 3: EXPENSE
  rows.push([localized('ਖ਼ਰਚੇ', 'EXPENDITURE')]);
  expenseHeads.forEach(h => {
    rows.push([h.sortOrder, headName(h), ...computeHeadCols(h)]);
  });

  const expenseSums = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  expenseHeads.forEach(h => {
    const cols = computeHeadCols(h);
    cols.forEach((val, idx) => {
      expenseSums[idx] += val;
    });
  });
  rows.push(['', localized('ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ', 'TOTAL EXPENDITURE'), ...expenseSums]);

  // Surplus / Deficit
  const surplusSums = totalIncomeAndSupport.map((avail, i) => {
    const diff = avail - expenseSums[i];
    return diff > 0 ? diff : 0;
  });
  rows.push(['', localized('ਬੱਚਤ / ਘਾਟਾ', 'SURPLUS / DEFICIT'), ...surplusSums]);
  rows.push(['', localized('ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ', 'GRAND TOTAL BALANCED'), ...expenseSums]);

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

  XLSX.utils.book_append_sheet(
    wb,
    ws,
    langMode === 'pa'
      ? 'ਬਜਟ ਰਿਪੋਰਟ'
      : langMode === 'en'
        ? 'Budget Report'
        : 'ਬਜਟ ਰਿਪੋਰਟ - Budget Report'
  );
  if (budget.officialProformaData && Object.keys(budget.officialProformaData).length) {
    const proformaRows: (string | number | boolean | null)[][] = [
      ['Official SGPC Budget Proforma', budget.financialYear],
      ['Institution', budget.institutionName],
      ['Financial Year', budget.financialYear],
      ['Field', 'Value'],
    ];
    Object.entries(budget.officialProformaData).forEach(([label, value]) => {
      proformaRows.push([label, value ?? '']);
    });
    const proformaSheet = XLSX.utils.aoa_to_sheet(proformaRows);
    proformaSheet['!cols'] = [{ wch: 72 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, proformaSheet, 'Official Proforma');
  }
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(buffer);
}

function normalizeGurmukhiForMatch(str: string): string {
  if (!str) return '';
  return str
    .replace(/[\u0A3C\u0A4D\u0A70\u0A71]/g, '') // strip nukta, virama, tippi, addak
    .replace(/\u0A5B/g, '\u0A16') // ਖ਼ -> ਖ
    .replace(/\u0A59/g, '\u0A17') // ਗ਼ -> ਗ
    .replace(/\u0A5A/g, '\u0A1C') // ਜ਼ -> ਜ
    .replace(/\u0A5E/g, '\u0A2B') // ਫ਼ -> ਫ
    .replace(/\u0A36/g, '\u0A38') // ਸ਼ -> ਸ
    .replace(/\u0A33/g, '\u0A32') // ਲ਼ -> ਲ
    .replace(/[\u0A09\u0A41\u0A42]/g, '') // normalize u/oo vowel diacritics
    .replace(/[^\u0A00-\u0A7F]/g, '') // keep Gurmukhi base characters
    .trim();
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

    // Skip summary rows and title/header lines
    if (
      secondCell.includes('ਆਮਦਨ ਜੋੜ') ||
      secondCell.includes('ਘਾਟਾ') ||
      secondCell.includes('ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ') ||
      secondCell.includes('ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ') ||
      secondCell.includes('ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ') ||
      secondCell.includes('ਸਹਾਇਤਾ ਤੋਂ ਬਾਅਦ') ||
      secondCell.includes('ਕੁੱਲ ਜੋੜ') ||
      secondCell.includes('ਬੱਚਤ') ||
      firstCell.includes('ੴ') ||
      firstCell.includes('BUDGET REPORT') ||
      firstCell === 'S.No'
    ) {
      continue;
    }

    const headName = secondCell || firstCell;
    if (!headName) continue;

    const srNo = typeof row[0] === 'number' ? row[0] : null;
    const normExcel = normalizeGurmukhiForMatch(headName);

    // Prioritize exact S.No match within section, fallback to phonetic Gurmukhi name match
    let targetHead = null;
    if (srNo) {
      targetHead = defaultHeads.find(h => h.category === currentCategory && h.sortOrder === srNo);
    }
    if (!targetHead) {
      targetHead = defaultHeads.find(h =>
        h.category === currentCategory && (
          normalizeGurmukhiForMatch(h.punjabiName) === normExcel ||
          normExcel.includes(normalizeGurmukhiForMatch(h.punjabiName)) ||
          normalizeGurmukhiForMatch(h.punjabiName).includes(normExcel)
        )
      );
    }

    if (targetHead) {
      targetHead.historicalYears[historicalHeaders[0]] = Number(row[2]) || 0;
      targetHead.historicalYears[historicalHeaders[1]] = Number(row[3]) || 0;
      targetHead.historicalYears[historicalHeaders[2]] = Number(row[4]) || 0;
      targetHead.q1 = Number(row[5]) || 0;
      targetHead.q2 = Number(row[6]) || 0;
      targetHead.q3 = Number(row[7]) || 0;
      targetHead.q4 = Number(row[9]) || 0;
      targetHead.approvedAmount = Number(row[11]) || 0;
      targetHead.proposedAmount = Number(row[12]) || 0;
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
/** The 13 physical columns in the approved budget PDF, in export order. */
export const BUDGET_PDF_COLUMNS: ReadonlyArray<{
  key: BudgetPdfColumnKey; label: string; width: number;
  align: 'left' | 'center' | 'right'; bold?: boolean;
}> = [
  { key: 'sNo', label: 'S.No', width: 26, align: 'center' },
  { key: 'accountHead', label: 'Account Head', width: 154, align: 'left' },
  { key: 'previousYear1', label: 'Previous Year 1', width: 50, align: 'right' },
  { key: 'previousYear2', label: 'Previous Year 2', width: 50, align: 'right' },
  { key: 'previousYear3', label: 'Previous Year 3', width: 50, align: 'right' },
  { key: 'q1', label: 'Q1', width: 46, align: 'right' },
  { key: 'q2', label: 'Q2', width: 46, align: 'right' },
  { key: 'q3', label: 'Q3', width: 46, align: 'right' },
  { key: 'q1q2q3', label: 'Q1 + Q2 + Q3', width: 56, align: 'right', bold: true },
  { key: 'q4', label: 'Q4', width: 46, align: 'right' },
  { key: 'fyTotal', label: 'Financial Year Total', width: 62, align: 'right', bold: true },
  { key: 'approved', label: 'Approved Budget', width: 65, align: 'right', bold: true },
  { key: 'demand', label: 'Demand Next Year', width: 65, align: 'right', bold: true },
];

// DYNAMIC PDF REPORT (Matches Official SGPC Comparative Matrix & Excel Export)
// -------------------------------------------------------------

export interface GenerateBudgetPdfOptions {
  langMode?: 'pa' | 'bilingual' | 'en';
  useGurmukhiDigits?: boolean;
  pdfSettings?: PdfSettings;
  overrides?: BudgetRowOverrides;
  columnHeaderOverrides?: BudgetColumnHeaderOverrides;
  metadataOverrides?: BudgetMetadataOverrides;
}

const cachedRaaviBase64: string | null = null;

async function ensureRaaviFont(doc: jsPDF): Promise<boolean> {
  return await ensureGurmukhiPdfFonts(doc);
}

export async function generateBudgetSummaryPdf(
  rawBudget: BudgetDocument,
  options?: GenerateBudgetPdfOptions
): Promise<jsPDF> {
  const budget = normalizeBudgetDocument(rawBudget);
  const ps = options?.pdfSettings;
  const orientation: 'portrait' | 'landscape' = ps?.orientation === 'portrait' ? 'portrait' : 'landscape';
  const rawPageSize = ps?.pageSize || 'a4';
  const formatOption: string | number[] =
    rawPageSize === 'custom' && Number(ps?.customWidthPt) >= 300 && Number(ps?.customHeightPt) >= 300
      ? [Number(ps!.customWidthPt), Number(ps!.customHeightPt)]
      : rawPageSize === 'a3' || rawPageSize === 'legal' || rawPageSize === 'a4'
        ? rawPageSize
        : 'a4';
  const doc = new jsPDF({ orientation, unit: 'pt', format: formatOption });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageMargin = Math.max(12, Math.min(48, Number(ps?.pageMarginPt ?? 24)));

  const langMode = options?.langMode || 'bilingual';
  const useGurmukhiDigits = Boolean(options?.useGurmukhiDigits);
  const colOverrides = options?.columnHeaderOverrides || {};
  const metaOverrides = options?.metadataOverrides || {};

  const effectiveBudget = {
    ...budget,
    institutionName: metaOverrides.institutionName || budget.institutionName,
    budgetName: metaOverrides.budgetName || budget.budgetName,
    budgetHead: metaOverrides.budgetHead || budget.budgetHead,
    financialYear: metaOverrides.financialYear || budget.financialYear,
    version: metaOverrides.version !== undefined ? metaOverrides.version : budget.version,
    status: (metaOverrides.status as any) || budget.status,
  };

  const reportLabel = (punjabi: string, english: string) =>
    langMode === 'pa' ? punjabi : langMode === 'en' ? english : `${punjabi}\n${english}`;
  const punjabiStatus = (({ DRAFT: 'ਮਸੌਦਾ', SUBMITTED: 'ਜਮ੍ਹਾਂ', 'UNDER REVIEW': 'ਸਮੀਖਿਆ ਅਧੀਨ', 'CHANGES REQUESTED': 'ਸੋਧਾਂ ਦੀ ਬੇਨਤੀ', APPROVED: 'ਪ੍ਰਵਾਨਿਤ', REGISTERED: 'ਦਰਜ', ACTIVE: 'ਚਾਲੂ', SUPERSEDED: 'ਬਦਲਿਆ ਗਿਆ', CLOSED: 'ਬੰਦ', VOIDED: 'ਰੱਦ ਕੀਤਾ ਗਿਆ' } as Record<string, string>)[effectiveBudget.status] || '');
  const statusLabel = reportLabel(punjabiStatus, effectiveBudget.status.toUpperCase());

  const hasRaavi = await ensureRaaviFont(doc);
  const fontMain = hasRaavi ? getGurmukhiFontName(doc) : 'helvetica';

  const historicalHeaders = effectiveBudget.historicalYearHeaders && effectiveBudget.historicalYearHeaders.length === 3
    ? effectiveBudget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  const toGDigits = (val: string | number) => {
    const gurmukhiDigits = ['੦', '੧', '੨', '੩', '੪', '੫', '੬', '੭', '੮', '੯'];
    return String(val).replace(/[0-9]/g, (d) => gurmukhiDigits[Number(d)]);
  };

  const fmt = (num: number) => {
    if (!num) return '-';
    const standard = num.toLocaleString('en-IN');
    return useGurmukhiDigits ? toGDigits(standard) : standard;
  };

  const fmtSort = (n: number) => {
    return useGurmukhiDigits ? toGDigits(n) : String(n);
  };

  // 1. QR Code
  if (options?.pdfSettings?.showQr !== false) {
    try {
      const qrPayload = `https://www.sgpcledger.org/verify?type=BUDGET_AUDIT&id=${effectiveBudget.budgetId}&fy=${effectiveBudget.financialYear}&inst=${encodeURIComponent(effectiveBudget.institutionName || effectiveBudget.budgetHead || '')}`;
      const qrDataUrl = await generateQrDataUrl(qrPayload, 160);
      // Keep verification QR in the reserved top-right corner so it never
      // covers the official budget table or signature content.
      doc.addImage(qrDataUrl, 'PNG', pageWidth - pageMargin - 30, 8, 30, 30);
    } catch {}
  }

  // 2. Official Header (balanced vertical spacing — zero overlap)
  doc.setFont(fontMain, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  if (langMode === 'en' || !hasRaavi) {
    doc.text('IK ONKAR WAHEGURU JI KI FATEH', pageWidth / 2, 19, { align: 'center' });
  } else if (langMode === 'bilingual') {
    doc.text('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ॥', pageWidth / 2, 18, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('IK ONKAR WAHEGURU JI KI FATEH', pageWidth / 2, 28, { align: 'center' });
  } else {
    doc.text('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ॥', pageWidth / 2, 21, { align: 'center' });
  }

  doc.setFont(fontMain, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    langMode === 'pa'
      ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ'
      : langMode === 'en'
        ? 'Shiromani Gurdwara Parbandhak Committee, Sri Amritsar'
        : 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ (Shiromani Gurdwara Parbandhak Committee)',
    pageWidth / 2,
    39,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(120, 53, 15);
  const instName = (effectiveBudget.institutionName || effectiveBudget.budgetHead || 'SGPC Institutional Unit').toUpperCase();
  doc.text(instName, pageWidth / 2, 52, { align: 'center' });

  doc.setFont(fontMain, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(
    langMode === 'pa'
      ? `ਬਜਟ ਦਾ ਨਾਮ: ${effectiveBudget.budgetName.toUpperCase()}  •  ਬਜਟ ਮੱਦ: ${effectiveBudget.budgetHead.toUpperCase()}`
      : langMode === 'en'
        ? `BUDGET NAME: ${effectiveBudget.budgetName.toUpperCase()}  •  BUDGET HEAD: ${effectiveBudget.budgetHead.toUpperCase()}`
        : `ਬਜਟ ਦਾ ਨਾਮ / BUDGET NAME: ${effectiveBudget.budgetName.toUpperCase()}  •  ਬਜਟ ਮੱਦ / BUDGET HEAD: ${effectiveBudget.budgetHead.toUpperCase()}`,
    pageWidth / 2,
    63,
    { align: 'center' }
  );

  doc.setFont(fontMain, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  const fyFormatted = useGurmukhiDigits ? toGDigits(effectiveBudget.financialYear) : effectiveBudget.financialYear;
  doc.text(
    langMode === 'pa'
      ? `ਵਿੱਤੀ ਸਾਲ: ${fyFormatted}  •  ਬਜਟ ਆਈ.ਡੀ.: ${effectiveBudget.budgetId}  •  ਵਰਜਨ: ${effectiveBudget.version}  •  ਸਥਿਤੀ: ${statusLabel}`
      : langMode === 'en'
        ? `FINANCIAL YEAR: ${fyFormatted}  •  BUDGET ID: ${effectiveBudget.budgetId}  •  VERSION: ${effectiveBudget.version}  •  STATUS: ${statusLabel}`
        : `ਵਿੱਤੀ ਸਾਲ / FINANCIAL YEAR: ${fyFormatted}  •  ਬਜਟ ਆਈ.ਡੀ. / BUDGET ID: ${effectiveBudget.budgetId}  •  ਵਰਜਨ / VERSION: ${effectiveBudget.version}  •  ਸਥਿਤੀ / STATUS: ${statusLabel}`,
    pageWidth / 2,
    73,
    { align: 'center' }
  );

  // Subtle executive double accent rule separating header from table
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.line(pageMargin, 79, pageWidth - pageMargin, 79);
  doc.setDrawColor(180, 130, 45);
  doc.setLineWidth(0.5);
  doc.line(pageMargin, 81.2, pageWidth - pageMargin, 81.2);

  // 3. Table Column Headers matching Screen & Excel (13 Columns)
  const tableHeaders = [
    colOverrides.sNo || (langMode === 'pa' ? 'ਲੜੀ' : langMode === 'en' ? 'S.No' : 'ਲੜੀ\nS.No'),
    colOverrides.accountHead || (langMode === 'pa' ? 'ਨਾਮ ਖਾਤਾ' : langMode === 'en' ? 'Account Head' : 'ਨਾਮ ਖਾਤਾ\nAccount Head'),
    colOverrides.previousYear1 || `${historicalHeaders[0]}\n${langMode === 'pa' ? 'ਅਸਲ' : 'Actual'}`,
    colOverrides.previousYear2 || `${historicalHeaders[1]}\n${langMode === 'pa' ? 'ਅਸਲ' : 'Actual'}`,
    colOverrides.previousYear3 || `${historicalHeaders[2]}\n${langMode === 'pa' ? 'ਅਸਲ' : 'Actual'}`,
    colOverrides.q1 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੧' : langMode === 'en' ? 'Q1' : 'ਤਿਮਾਹੀ ੧\nQ1 (Apr-Jun)'),
    colOverrides.q2 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੨' : langMode === 'en' ? 'Q2' : 'ਤਿਮਾਹੀ ੨\nQ2 (Jul-Sep)'),
    colOverrides.q3 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੩' : langMode === 'en' ? 'Q3' : 'ਤਿਮਾਹੀ ੩\nQ3 (Oct-Dec)'),
    colOverrides.q1q2q3 || (langMode === 'pa' ? '੯ ਮਹੀਨੇ ਜੋੜ' : langMode === 'en' ? 'Q1+Q2+Q3' : '੯ ਮਹੀਨੇ ਜੋੜ\nQ1-Q3 Total'),
    colOverrides.q4 || (langMode === 'pa' ? 'ਤਿਮਾਹੀ ੪' : langMode === 'en' ? 'Q4' : 'ਤਿਮਾਹੀ ੪\nQ4 (Jan-Mar)'),
    colOverrides.fyTotal || (langMode === 'pa' ? 'ਸਾਲਾਨਾ ਕੁੱਲ' : langMode === 'en' ? `${effectiveBudget.financialYear} Total` : `ਸਾਲਾਨਾ ਕੁੱਲ\n${effectiveBudget.financialYear} Total`),
    colOverrides.approved || (langMode === 'pa' ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ' : langMode === 'en' ? 'Approved Budget' : 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ\nApproved'),
    colOverrides.demand || (langMode === 'pa' ? 'ਅਗਲੇ ਸਾਲ ਮੰਗ' : langMode === 'en' ? 'Demand Next FY' : 'ਅਗਲੇ ਸਾਲ ਮੰਗ\nDemand Next FY'),
  ];

  const renderHeadTitle = (h: BudgetHeadRow) => {
    if (langMode === 'pa') {
      return h.punjabiName;
    }
    if (langMode === 'en') {
      return h.englishName;
    }
    return `${h.punjabiName || h.englishName} (${h.englishName})`;
  };

  const computeHead = (h: BudgetHeadRow) => {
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
    return { y1, y2, y3, q1, q2, q3, q1q2q3, q4, fyTotal, approved, demand };
  };

  const applyOverridesToHead = (h: BudgetHeadRow): BudgetHeadRow => {
    const ov = options?.overrides?.[h.headId];
    if (!ov) return h;
    return {
      ...h,
      sortOrder: ov.sortOrder !== undefined ? ov.sortOrder : h.sortOrder,
      punjabiName: ov.punjabiName !== undefined ? ov.punjabiName : h.punjabiName,
      englishName: ov.englishName !== undefined ? ov.englishName : h.englishName,
      historicalYears: ov.historicalYears ? { ...h.historicalYears, ...ov.historicalYears } : h.historicalYears,
      q1: ov.q1 !== undefined ? ov.q1 : h.q1,
      q2: ov.q2 !== undefined ? ov.q2 : h.q2,
      q3: ov.q3 !== undefined ? ov.q3 : h.q3,
      q4: ov.q4 !== undefined ? ov.q4 : h.q4,
      approvedAmount: ov.approvedAmount !== undefined ? ov.approvedAmount : h.approvedAmount,
      demandNextYear: ov.demandNextYear !== undefined ? ov.demandNextYear : h.demandNextYear,
      proposedAmount: ov.demandNextYear !== undefined ? ov.demandNextYear : h.proposedAmount,
    };
  };

  const incomeHeads = budget.heads.filter(h => h.category === 'income').map(applyOverridesToHead).sort((a, b) => a.sortOrder - b.sortOrder);
  const plHeads = budget.heads.filter(h => h.category === 'pl_support').map(applyOverridesToHead).sort((a, b) => a.sortOrder - b.sortOrder);
  const expenseHeads = budget.heads.filter(h => h.category === 'expense').map(applyOverridesToHead).sort((a, b) => a.sortOrder - b.sortOrder);

  const sumCategory = (heads: BudgetHeadRow[]) => {
    return heads.reduce((acc, h) => {
      const c = computeHead(h);
      return {
        y1: acc.y1 + c.y1,
        y2: acc.y2 + c.y2,
        y3: acc.y3 + c.y3,
        q1: acc.q1 + c.q1,
        q2: acc.q2 + c.q2,
        q3: acc.q3 + c.q3,
        q1q2q3: acc.q1q2q3 + c.q1q2q3,
        q4: acc.q4 + c.q4,
        fyTotal: acc.fyTotal + c.fyTotal,
        approved: acc.approved + c.approved,
        demand: acc.demand + c.demand,
      };
    }, { y1: 0, y2: 0, y3: 0, q1: 0, q2: 0, q3: 0, q1q2q3: 0, q4: 0, fyTotal: 0, approved: 0, demand: 0 });
  };

  const incomeSum = sumCategory(incomeHeads);
  const plSum = sumCategory(plHeads);
  const expenseSum = sumCategory(expenseHeads);

  const totalIncomeAndPl = {
    y1: incomeSum.y1 + plSum.y1,
    y2: incomeSum.y2 + plSum.y2,
    y3: incomeSum.y3 + plSum.y3,
    q1: incomeSum.q1 + plSum.q1,
    q2: incomeSum.q2 + plSum.q2,
    q3: incomeSum.q3 + plSum.q3,
    q1q2q3: incomeSum.q1q2q3 + plSum.q1q2q3,
    q4: incomeSum.q4 + plSum.q4,
    fyTotal: incomeSum.fyTotal + plSum.fyTotal,
    approved: incomeSum.approved + plSum.approved,
    demand: incomeSum.demand + plSum.demand,
  };

  const surplus = {
    y1: totalIncomeAndPl.y1 - expenseSum.y1,
    y2: totalIncomeAndPl.y2 - expenseSum.y2,
    y3: totalIncomeAndPl.y3 - expenseSum.y3,
    q1: totalIncomeAndPl.q1 - expenseSum.q1,
    q2: totalIncomeAndPl.q2 - expenseSum.q2,
    q3: totalIncomeAndPl.q3 - expenseSum.q3,
    q1q2q3: totalIncomeAndPl.q1q2q3 - expenseSum.q1q2q3,
    q4: totalIncomeAndPl.q4 - expenseSum.q4,
    fyTotal: totalIncomeAndPl.fyTotal - expenseSum.fyTotal,
    approved: totalIncomeAndPl.approved - expenseSum.approved,
    demand: totalIncomeAndPl.demand - expenseSum.demand,
  };

  const bodyData: any[][] = [];

  // Section 1: Income
  bodyData.push([
    {
      content: reportLabel('੧. ਆਮਦਨ', '1. INCOME HEADS'),
      colSpan: 13,
      styles: { fontStyle: 'bold', fillColor: [219, 234, 254], textColor: [30, 58, 138], fontSize: 7.5 }
    }
  ]);

  incomeHeads.forEach(h => {
    const c = computeHead(h);
    bodyData.push([
      fmtSort(h.sortOrder),
      renderHeadTitle(h),
      fmt(c.y1), fmt(c.y2), fmt(c.y3), fmt(c.q1), fmt(c.q2), fmt(c.q3),
      fmt(c.q1q2q3), fmt(c.q4), fmt(c.fyTotal), fmt(c.approved), fmt(c.demand)
    ]);
  });

  // Income Subtotal
  bodyData.push([
    { content: '', styles: { halign: 'center' } },
    { content: reportLabel('ਆਮਦਨ ਜੋੜ', 'TOTAL INCOME'), styles: { fontStyle: 'bold' } },
    fmt(incomeSum.y1), fmt(incomeSum.y2), fmt(incomeSum.y3), fmt(incomeSum.q1), fmt(incomeSum.q2), fmt(incomeSum.q3),
    fmt(incomeSum.q1q2q3), fmt(incomeSum.q4), fmt(incomeSum.fyTotal), fmt(incomeSum.approved), fmt(incomeSum.demand)
  ]);

  // Section 2: P/L Support
  bodyData.push([
    {
      content: reportLabel('੨. ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ ਵਿੱਤੀ ਸਹਾਇਤਾ (P/L)', '2. FINANCIAL SUPPORT FROM SGPC FUNDS (P/L)'),
      colSpan: 13,
      styles: { fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14], fontSize: 7.5 }
    }
  ]);

  plHeads.forEach(h => {
    const c = computeHead(h);
    bodyData.push([
      fmtSort(h.sortOrder),
      renderHeadTitle(h),
      fmt(c.y1), fmt(c.y2), fmt(c.y3), fmt(c.q1), fmt(c.q2), fmt(c.q3),
      fmt(c.q1q2q3), fmt(c.q4), fmt(c.fyTotal), fmt(c.approved), fmt(c.demand)
    ]);
  });

  // P/L Subtotal
  bodyData.push([
    { content: '', styles: { halign: 'center' } },
    { content: reportLabel('ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ', 'TOTAL FINANCIAL SUPPORT (P/L)'), styles: { fontStyle: 'bold' } },
    fmt(plSum.y1), fmt(plSum.y2), fmt(plSum.y3), fmt(plSum.q1), fmt(plSum.q2), fmt(plSum.q3),
    fmt(plSum.q1q2q3), fmt(plSum.q4), fmt(plSum.fyTotal), fmt(plSum.approved), fmt(plSum.demand)
  ]);

  // Combined Inflow
  bodyData.push([
    { content: '', styles: { halign: 'center' } },
    { content: reportLabel('ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)', 'TOTAL (INCOME + SUPPORT)'), styles: { fontStyle: 'bold', textColor: [6, 95, 70] } },
    fmt(totalIncomeAndPl.y1), fmt(totalIncomeAndPl.y2), fmt(totalIncomeAndPl.y3), fmt(totalIncomeAndPl.q1), fmt(totalIncomeAndPl.q2), fmt(totalIncomeAndPl.q3),
    fmt(totalIncomeAndPl.q1q2q3), fmt(totalIncomeAndPl.q4), fmt(totalIncomeAndPl.fyTotal), fmt(totalIncomeAndPl.approved), fmt(totalIncomeAndPl.demand)
  ]);

  // Section 3: Operating Expenditure
  bodyData.push([
    {
      content: reportLabel('੩. ਖ਼ਰਚੇ (੬੧ ਮੱਦਾਂ)', '3. INSTITUTIONAL OPERATING EXPENDITURE (61 HEADS)'),
      colSpan: 13,
      styles: { fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [153, 27, 27], fontSize: 7.5 }
    }
  ]);

  expenseHeads.forEach(h => {
    const c = computeHead(h);
    bodyData.push([
      fmtSort(h.sortOrder),
      renderHeadTitle(h),
      fmt(c.y1), fmt(c.y2), fmt(c.y3), fmt(c.q1), fmt(c.q2), fmt(c.q3),
      fmt(c.q1q2q3), fmt(c.q4), fmt(c.fyTotal), fmt(c.approved), fmt(c.demand)
    ]);
  });

  // Expense Subtotal
  bodyData.push([
    { content: '', styles: { halign: 'center' } },
    { content: reportLabel('ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ', 'TOTAL EXPENDITURE'), styles: { fontStyle: 'bold', textColor: [153, 27, 27] } },
    fmt(expenseSum.y1), fmt(expenseSum.y2), fmt(expenseSum.y3), fmt(expenseSum.q1), fmt(expenseSum.q2), fmt(expenseSum.q3),
    fmt(expenseSum.q1q2q3), fmt(expenseSum.q4), fmt(expenseSum.fyTotal), fmt(expenseSum.approved), fmt(expenseSum.demand)
  ]);

  // Surplus / Deficit
  bodyData.push([
    { content: '', styles: { halign: 'center' } },
    { content: reportLabel('ਬੱਚਤ / ਘਾਟਾ', 'SURPLUS / DEFICIT'), styles: { fontStyle: 'bold', textColor: [146, 64, 14] } },
    fmt(surplus.y1), fmt(surplus.y2), fmt(surplus.y3), fmt(surplus.q1), fmt(surplus.q2), fmt(surplus.q3),
    fmt(surplus.q1q2q3), fmt(surplus.q4), fmt(surplus.fyTotal), fmt(surplus.approved), fmt(surplus.demand)
  ]);

  // Grand Total Balanced
  bodyData.push([
    { content: '', styles: { halign: 'center' } },
    { content: reportLabel('ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ', 'GRAND TOTAL BALANCED'), styles: { fontStyle: 'bold', textColor: [15, 23, 42] } },
    fmt(totalIncomeAndPl.y1), fmt(totalIncomeAndPl.y2), fmt(totalIncomeAndPl.y3), fmt(totalIncomeAndPl.q1), fmt(totalIncomeAndPl.q2), fmt(totalIncomeAndPl.q3),
    fmt(totalIncomeAndPl.q1q2q3), fmt(totalIncomeAndPl.q4), fmt(totalIncomeAndPl.fyTotal), fmt(totalIncomeAndPl.approved), fmt(totalIncomeAndPl.demand)
  ]);

  const grandTotalRowIndex = bodyData.length - 1;

  const centerAll = Boolean(options?.pdfSettings?.isAllTextCentered);
  const userFontSize = options?.pdfSettings?.fontSize ?? 6.5;
  const userCellPadding = options?.pdfSettings?.cellPadding ?? 2;
  const userMinCellHeight = options?.pdfSettings?.minCellHeight ?? 0;
  const userLineWidth = options?.pdfSettings?.lineWidth ?? 0.35;
  const isHeaderBold = options?.pdfSettings?.isHeaderBold !== false;
  const isAllTextBold = Boolean(options?.pdfSettings?.isAllTextBold);
  const showQr = options?.pdfSettings?.showQr !== false;
  const showSignatures = options?.pdfSettings?.showSignatures !== false;
  const showFooter = options?.pdfSettings?.showFooter !== false;
  const showWatermark = options?.pdfSettings?.showWatermark !== false;
  const repeatTableHeaders = options?.pdfSettings?.repeatTableHeaders !== false;

  const columnFormats = options?.pdfSettings?.budgetColumns ?? {};
  const visibleColumnIndices = BUDGET_PDF_COLUMNS
    .map((c, idx) => (columnFormats[c.key]?.visible === false ? -1 : idx))
    .filter((idx) => idx >= 0);
  const effectiveVisibleIndices = visibleColumnIndices.length > 0 ? visibleColumnIndices : BUDGET_PDF_COLUMNS.map((_, i) => i);
  const visibleColumns = effectiveVisibleIndices.map((idx) => BUDGET_PDF_COLUMNS[idx]);

  const filteredTableHeaders = effectiveVisibleIndices.map((idx) => tableHeaders[idx]);
  const filteredBodyData = bodyData.map((row) => {
    if (row.length === 1 && row[0] && typeof row[0] === 'object' && 'colSpan' in row[0]) {
      return [{ ...row[0], colSpan: visibleColumns.length }];
    }
    return effectiveVisibleIndices.map((idx) => row[idx]);
  });

  const safePt = (value: unknown, fallback: number, min: number, max: number) => {
    const n = Number(value);
    return value === null || value === undefined || !Number.isFinite(n)
      ? fallback : Math.max(min, Math.min(max, n));
  };
  const requestedWidths = visibleColumns.map(c =>
    safePt(columnFormats[c.key]?.widthPt, c.width, 12, 300));
  const availableWidth = pageWidth - pageMargin * 2;
  const totalRequestedWidth = requestedWidths.reduce((sum, width) => sum + width, 0);
  const fitScale = Math.min(1, availableWidth / Math.max(1, totalRequestedWidth));
  const customWidthsExist = visibleColumns.some(c => columnFormats[c.key]?.widthPt !== undefined);
  const budgetColumnStyles: Record<number, Record<string, unknown>> = {};
  visibleColumns.forEach((column, index) => {
    const format = columnFormats[column.key];
    budgetColumnStyles[index] = {
      cellWidth: Math.round(requestedWidths[index] * fitScale * 100) / 100,
      minCellHeight: safePt(format?.heightPt, userMinCellHeight, 0, 100),
      cellPadding: safePt(format?.paddingPt, userCellPadding, 0, 20),
      fontSize: safePt(format?.fontSizePt, userFontSize, 4, 20),
      halign: format?.align ?? (centerAll ? 'center' : column.align),
      ...(column.bold || format?.bold ? { fontStyle: 'bold' } : {}),
    };
  });

  if (!showQr) {
    // QR was drawn earlier unless suppressed; skip drawing if disabled is handled below
  }

  (doc as any).autoTable({
    startY: 88,
    head: [filteredTableHeaders],
    body: filteredBodyData,
    theme: 'grid',
    showHead: repeatTableHeaders ? 'everyPage' : 'firstPage',
    rowPageBreak: 'avoid',
    margin: { top: pageMargin, left: pageMargin, right: pageMargin, bottom: showSignatures ? 58 : showFooter ? 28 : pageMargin },
    tableWidth: customWidthsExist || visibleColumns.length < 13 ? Math.min(availableWidth, totalRequestedWidth) : availableWidth,
    styles: {
      font: fontMain,
      fontSize: userFontSize,
      cellPadding: userCellPadding,
      minCellHeight: userMinCellHeight,
      valign: 'middle',
      overflow: 'linebreak',
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: userLineWidth,
      fontStyle: isAllTextBold ? 'bold' : 'normal',
    },
    headStyles: {
      font: fontMain,
      fillColor: [30, 41, 59],
      textColor: 255,
      fontStyle: isHeaderBold ? 'bold' : 'normal',
      fontSize: userFontSize + 0.5,
      halign: 'center',
    },
    columnStyles: budgetColumnStyles,
    didParseCell: (data: any) => {
      // Apply settings to header and body (AutoTable columnStyles can skip headings).
      const layout = budgetColumnStyles[data.column.index];
      if (!layout) return;
      data.cell.styles.cellWidth = layout.cellWidth;
      data.cell.styles.minCellHeight = layout.minCellHeight;
      data.cell.styles.cellPadding = layout.cellPadding;
      data.cell.styles.fontSize = layout.fontSize;
      data.cell.styles.halign = layout.halign;
      if (data.section === 'body' && layout.fontStyle === 'bold') {
        data.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawCell: (data: any) => {
      // Highlight summary rows with appropriate fills
      if (data.section === 'body') {
        const accountCell = data.row.raw?.[Math.min(1, data.row.raw.length - 1)];
        const rowContent = accountCell?.content || accountCell;
        if (typeof rowContent === 'string') {
          if (rowContent.includes('ਆਮਦਨ ਜੋੜ')) {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowContent.includes('ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ')) {
            data.cell.styles.fillColor = [254, 243, 199];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowContent.includes('ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)')) {
            data.cell.styles.fillColor = [209, 250, 229];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowContent.includes('ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ')) {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowContent.includes('ਬੱਚਤ')) {
            data.cell.styles.fillColor = [254, 249, 195];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowContent.includes('ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ')) {
            data.cell.styles.fillColor = [226, 232, 240];
            data.cell.styles.fontStyle = 'bold';
          }
        }

        // Tally signature double underline on Grand Total Balanced row
        if (data.row.index === grandTotalRowIndex) {
          doc.saveGraphicsState();
          doc.setDrawColor(15, 23, 42);
          doc.setLineWidth(0.75);
          doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);
          doc.line(data.cell.x, data.cell.y + data.cell.height - 1.5, data.cell.x + data.cell.width, data.cell.y + data.cell.height - 1.5);
          doc.setLineWidth(0.4);
          doc.line(data.cell.x, data.cell.y + data.cell.height + 0.8, data.cell.x + data.cell.width, data.cell.y + data.cell.height + 0.8);
          doc.restoreGraphicsState();
        }
      }
    },
    didDrawPage: () => {
      // Watermark if status is Draft — use matching font so Gurmukhi never garbles
      if (showWatermark && budget.status?.toUpperCase() !== 'ACTIVE' && budget.status?.toUpperCase() !== 'APPROVED') {
        doc.saveGraphicsState();
        const usePunjabiWatermark = langMode === 'pa' && hasRaavi;
        doc.setFont(usePunjabiWatermark ? fontMain : 'helvetica', 'bold');
        doc.setFontSize(26);
        doc.setTextColor(232, 236, 244);
        const draftWatermark = usePunjabiWatermark
          ? 'ਮਸੌਦਾ - ਮੁੱਢਲਾ ਅਨੁਮਾਨ'
          : 'DRAFT  •  PRELIMINARY ESTIMATE';
        try {
          doc.text(draftWatermark, pageWidth / 2, pageHeight / 2, { align: 'center', angle: 25 });
        } catch {
          doc.text(draftWatermark, pageWidth / 2, pageHeight / 2, { align: 'center' });
        }
        doc.restoreGraphicsState();
      }
    }
  });

  // Render footers with accurate total page count, and signature block ONLY on the final page.
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (showFooter) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(pageMargin, pageHeight - 21, pageWidth - pageMargin, pageHeight - 21);

      doc.setFont(fontMain, 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      const defaultFooterText = reportLabel(
        'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ (ਸਿੱਖਿਆ ਡਾਇਰੈਕਟੋਰੇਟ) • ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ',
        'Shiromani Gurdwara Parbandhak Committee (Directorate of Education) • Official Budget Report'
      );
      doc.text(
        options?.pdfSettings?.footerNote || defaultFooterText,
        pageMargin,
        pageHeight - 12
      );
      doc.text(
        reportLabel(
          `ਪੰਨਾ ${p} ਵਿੱਚੋਂ ${totalPages}`,
          `Page ${p} of ${totalPages}`
        ),
        pageWidth - pageMargin,
        pageHeight - 12,
        { align: 'right' }
      );
    }

    if (showSignatures && p === totalPages) {
      const lineY = pageHeight - 44;
      const colW = (pageWidth - pageMargin * 2) / 4;
      const sigs = [
        {
          name: budget.preparedBy || (langMode === 'pa' ? 'ਪ੍ਰਿੰਸੀਪਲ ਅਤੇ ਲੇਖਾ ਸ਼ਾਖਾ' : 'Principal & Accounts Section'),
          title: langMode === 'pa'
            ? 'ਤਿਆਰ ਕਰਤਾ (ਲੇਖਾਕਾਰ)'
            : langMode === 'en'
              ? 'Prepared By (Accountant)'
              : 'ਤਿਆਰ ਕਰਤਾ (ਲੇਖਾਕਾਰ)\nPrepared By (Accountant)'
        },
        {
          name: langMode === 'pa'
            ? 'ਪ੍ਰਿੰਸੀਪਲ / ਇੰਚਾਰਜ / ਮੈਨੇਜਰ'
            : langMode === 'en'
              ? 'Principal / Incharge / Manager'
              : 'ਪ੍ਰਿੰਸੀਪਲ / ਇੰਚਾਰਜ / ਮੈਨੇਜਰ\nPrincipal / Incharge / Manager',
          title: langMode === 'pa'
            ? 'ਪੜਤਾਲ ਕਰਤਾ (ਪ੍ਰਿੰਸੀਪਲ / ਮੈਨੇਜਰ)'
            : langMode === 'en'
              ? 'Verified By (Principal / Manager)'
              : 'ਪੜਤਾਲ ਕਰਤਾ (ਪ੍ਰਿੰਸੀਪਲ / ਮੈਨੇਜਰ)\nVerified By (Principal / Manager)'
        },
        {
          name: langMode === 'pa'
            ? 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਅੰਦਰੂਨੀ ਆਡਿਟ ਵਿੰਗ'
            : langMode === 'en'
              ? 'SGPC Internal Audit Wing'
              : 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਅੰਦਰੂਨੀ ਆਡਿਟ ਵਿੰਗ\nSGPC Internal Audit Wing',
          title: langMode === 'pa'
            ? 'ਆਡਿਟ ਸ਼ਾਖਾ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)'
            : langMode === 'en'
              ? 'Audited By (Internal Audit Wing)'
              : 'ਆਡਿਟ ਸ਼ਾਖਾ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)\nAudited By (Internal Audit Wing)'
        },
        {
          name: budget.approvedBy || (langMode === 'pa' ? 'ਸਕੱਤਰ ਵਿੱਦਿਆ, ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ' : 'Secretary, Directorate of Education, SGPC'),
          title: langMode === 'pa'
            ? 'ਪ੍ਰਵਾਨਗੀ (ਡਾਇਰੈਕਟਰ / ਸਕੱਤਰ ਸਾਹਿਬ)'
            : langMode === 'en'
              ? 'Approved By (SGPC Directorate)'
              : 'ਪ੍ਰਵਾਨਗੀ (ਡਾਇਰੈਕਟਰ / ਸਕੱਤਰ ਸਾਹਿਬ)\nApproved By (SGPC Directorate)'
        },
      ];

      sigs.forEach((sig, idx) => {
        const x = pageMargin + idx * colW + colW / 2;
        const nameLines = sig.name.split('\n');
        const nameStartY = nameLines.length > 1 ? lineY - 12 : lineY - 5;
        doc.setFontSize(6.5);
        doc.setFont(fontMain, 'normal');
        doc.setTextColor(51, 65, 85);
        doc.text(sig.name, x, nameStartY, { align: 'center' });

        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.65);
        doc.line(x - colW * 0.4, lineY, x + colW * 0.4, lineY);

        doc.setFontSize(6.8);
        doc.setFont(fontMain, 'bold');
        doc.setTextColor(30, 41, 59);
        doc.text(sig.title, x, lineY + 8, { align: 'center' });
      });
    }
  }

  return doc;
}
