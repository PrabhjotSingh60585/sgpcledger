/**
 * SGPC Institutional Server-Side Accounting Synchronizer
 * ─────────────────────────────────────────────────────────────────────────────
 * Synchronizes Chart of Accounts, Day Book, Journal Vouchers and Tally Batches
 * with Firestore.
 *
 * Isolation rules:
 * - Every remote path requires an explicit canonical branch. There is no
 *   'central' fallback and no automatic seed-on-missing upload.
 * - Browser storage is namespaced by Firebase project, principal, branch and
 *   dataset. Shared legacy keys are never written by a branch listener.
 * - Each listener captures a generation and drops stale callbacks after a
 *   branch/principal switch.
 */

import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import type { AccountHead, DayBookEntry, JournalVoucher } from '@/lib/types';
import type { TallyImportBatch } from '@/lib/tally-importer';

const ACCOUNTING_DATASETS = ['chart_of_accounts', 'day_book', 'journal_vouchers', 'tally_batches'] as const;
export type AccountingDataset = (typeof ACCOUNTING_DATASETS)[number];

export const DAY_BOOK_STORAGE_KEY = 'sgpc_day_book_v1';

// In-memory reference to Firestore instance for background push calls
let activeFirestoreDb: Firestore | null = null;
let activeBranchScope: string = '';
let activePrincipalUid: string = '';
let activeUserEmail: string = '';
let activeGeneration = 0;
let isReceivingRemoteUpdate = false;
const unavailableDatasets = new Set<AccountingDataset>();

function isValidBranch(branchId?: string | null): boolean {
  const clean = String(branchId || '').trim();
  if (!clean) return false;
  const upper = clean.toUpperCase();
  return upper !== 'CENTRAL' && upper !== 'ALL' && upper !== 'ALL_USERS' && upper !== 'GLOBAL';
}

function projectToken(db?: Firestore | null): string {
  const databaseId = (db || activeFirestoreDb) as any;
  const target = db || activeFirestoreDb;
  const id = (target as any)?._databaseId || databaseId?._databaseId;
  return `${id?.projectId || 'default'}_${id?.database || '(default)'}`;
}

/**
 * Returns the namespaced localStorage key for one accounting dataset.
 * No principal, branch or dataset is shared with another scope.
 */
export function getScopedAccountingStorageKey(
  dataset: AccountingDataset,
  branchId: string,
  principalUid?: string | null,
  db?: Firestore | null
): string | null {
  const cleanBranch = String(branchId || '').trim();
  if (!isValidBranch(cleanBranch)) return null;
  const principal = String(principalUid || activePrincipalUid || 'anonymous').trim() || 'anonymous';
  return `sgpc_accounting_v2:${projectToken(db)}:${principal}:${cleanBranch}:${dataset}`;
}

function writeScopedDataset(
  dataset: AccountingDataset,
  payload: unknown[],
  branchId: string,
  principalUid: string,
  db: Firestore | null,
  eventName: string
): void {
  if (typeof window === 'undefined') return;
  if (activeGeneration <= 0 || branchId !== activeBranchScope) return;
  if (principalUid !== (activePrincipalUid || 'anonymous')) return;
  const storageKey = getScopedAccountingStorageKey(dataset, branchId, principalUid, db);
  if (!storageKey) return;
  try {
    unavailableDatasets.delete(dataset);
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
    window.dispatchEvent(new Event(eventName));
  } catch {
    // Storage quota or privacy mode: remote data remains the source of truth.
  }
}

function markDatasetUnavailable(dataset: AccountingDataset, eventName: string): void {
  unavailableDatasets.add(dataset);
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event(eventName));
  } catch {
    // Listeners still read the unavailable state on their next refresh.
  }
}

export function setActiveAccountingContext(
  db: Firestore | null,
  branchId?: string | null,
  userEmail?: string | null,
  principalUid?: string | null
) {
  activeGeneration += 1;
  activeFirestoreDb = db;
  activeBranchScope = isValidBranch(branchId) ? String(branchId).trim() : '';
  activePrincipalUid = String(principalUid || '').trim();
  activeUserEmail = String(userEmail || '').trim();
  unavailableDatasets.clear();
}

export function getActiveAccountingBranch(): string | null {
  return isValidBranch(activeBranchScope) ? activeBranchScope : null;
}

/** Returns the scoped storage key for the current active branch/principal. */
export function getActiveAccountingStorageKey(dataset: AccountingDataset): string | null {
  const activeBranch = String(activeBranchScope || '').trim();
  if (!isValidBranch(activeBranch)) return null;
  return getScopedAccountingStorageKey(dataset, activeBranch, activePrincipalUid || 'anonymous', activeFirestoreDb);
}

export function isActiveAccountingDatasetUnavailable(dataset: AccountingDataset): boolean {
  return unavailableDatasets.has(dataset);
}

export function clearActiveAccountingDatasetUnavailable(dataset: AccountingDataset): void {
  unavailableDatasets.delete(dataset);
}

function resolveTargetBranch(branchId?: string | null): string | null {
  const explicit = String(branchId || '').trim();
  if (isValidBranch(explicit)) return explicit;
  if (!explicit && isValidBranch(activeBranchScope)) return activeBranchScope;
  return null;
}

async function pushDataset(
  dataset: AccountingDataset,
  field: 'accounts' | 'entries' | 'vouchers' | 'batches',
  values: unknown[],
  branchId: string | undefined,
  db: Firestore | null | undefined,
  summaryField?: string
): Promise<void> {
  if (isReceivingRemoteUpdate) return;
  const targetDb = db || activeFirestoreDb;
  const targetBranch = resolveTargetBranch(branchId);
  if (!targetDb || !targetBranch) {
    console.warn('[ServerAccountingSync] Skipped push: an explicit institution branch is required.');
    return;
  }

  try {
    const docRef = doc(targetDb, 'branch_accounting_store', targetBranch, 'datasets', dataset);
    await setDoc(docRef, {
      branchId: targetBranch,
      dataset,
      [field]: values,
      count: values.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
      lastPushedAt: new Date().toISOString(),
    }, { merge: true });

    if (summaryField) {
      const summaryRef = doc(targetDb, 'branch_accounting_store', targetBranch);
      await setDoc(summaryRef, {
        branchId: targetBranch,
        [summaryField]: values.length,
        updatedAt: serverTimestamp(),
        updatedBy: activeUserEmail || 'Staff',
      }, { merge: true });
    }
  } catch (err) {
    console.warn(`[ServerAccountingSync] Failed to push ${dataset} to server:`, err);
  }
}

/** Pushes updated Chart of Accounts to Firestore for an explicit institution. */
export async function pushAccountsToServer(
  accounts: AccountHead[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  await pushDataset('chart_of_accounts', 'accounts', accounts, branchId, db, 'accountsCount');
}

/** Pushes updated Day Book vouchers to Firestore for an explicit institution. */
export async function pushDayBookToServer(
  entries: DayBookEntry[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  await pushDataset('day_book', 'entries', entries, branchId, db, 'dayBookCount');
}

/** Pushes updated Journal Vouchers to Firestore for an explicit institution. */
export async function pushJournalVouchersToServer(
  vouchers: JournalVoucher[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  await pushDataset('journal_vouchers', 'vouchers', vouchers, branchId, db, 'journalVouchersCount');
}

/** Pushes updated Tally Batches to Firestore for an explicit institution. */
export async function pushTallyBatchesToServer(
  batches: TallyImportBatch[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  await pushDataset('tally_batches', 'batches', batches, branchId, db);
}

/**
 * Realtime multi-computer synchronizer listener.
 *
 * Requires a canonical institution branch. A missing remote dataset stays
 * unavailable: no empty array is written to local storage, the store hides
 * stale scoped data, and listeners are notified. Local cache is never uploaded
 * automatically. All local writes go to the captured branch/principal
 * namespace only.
 */
export function initServerAccountingSync(
  db: Firestore,
  branchId?: string | null,
  userEmail?: string | null,
  principalUid?: string | null
): () => void {
  if (!isValidBranch(branchId)) {
    setActiveAccountingContext(db, null, userEmail, principalUid);
    console.warn('[ServerAccountingSync] Disabled: no explicit institution branch is selected.');
    return () => {};
  }

  const cleanBranch = String(branchId).trim();
  const cleanPrincipal = String(principalUid || '').trim() || 'anonymous';
  setActiveAccountingContext(db, cleanBranch, userEmail, cleanPrincipal);
  const generation = activeGeneration;

  const isCurrent = () => generation === activeGeneration && activeBranchScope === cleanBranch;

  const subscribe = (
    dataset: AccountingDataset,
    field: 'accounts' | 'entries' | 'vouchers' | 'batches',
    eventName: string
  ): (() => void) => {
    const docRef = doc(db, 'branch_accounting_store', cleanBranch, 'datasets', dataset);
    return onSnapshot(docRef, (snap) => {
      if (!isCurrent()) return;
      if (!snap.exists()) {
        // Verified remote absence: keep this dataset unavailable. Do not write
        // an empty array or seed from local caches; notify listeners so stale
        // scoped data is hidden.
        markDatasetUnavailable(dataset, eventName);
        return;
      }
      const data = snap.data();
      const values = data?.[field];
      if (!Array.isArray(values)) {
        markDatasetUnavailable(dataset, eventName);
        return;
      }
      isReceivingRemoteUpdate = true;
      try {
        writeScopedDataset(dataset, values, cleanBranch, cleanPrincipal, db, eventName);
      } finally {
        isReceivingRemoteUpdate = false;
      }
    }, (err) => console.warn(`[ServerAccountingSync] ${dataset} listener error:`, err));
  };

  const unsubAccounts = subscribe('chart_of_accounts', 'accounts', 'sgpc:accounts-updated');
  const unsubDayBook = subscribe('day_book', 'entries', 'sgpc:daybook-updated');
  const unsubJV = subscribe('journal_vouchers', 'vouchers', 'sgpc:vouchers-updated');
  const unsubTally = subscribe('tally_batches', 'batches', 'sgpc:tally-updated');

  return () => {
    if (generation === activeGeneration) activeGeneration += 1;
    unsubAccounts();
    unsubDayBook();
    unsubJV();
    unsubTally();
  };
}

/**
 * Manually fetch all accounting datasets from Firestore for one explicit
 * branch. Writes to that branch/principal namespace only, and discards results
 * if the active scope changed while requests were in flight.
 */
export async function forceSyncFromServer(
  db: Firestore,
  branchId?: string
): Promise<{ accounts: number; dayBook: number; jvs: number; tallyBatches: number }> {
  const cleanBranch = resolveTargetBranch(branchId);
  if (!cleanBranch) {
    throw new Error('An explicit institution branch is required to synchronize accounting data.');
  }
  const generation = activeGeneration;
  const cleanPrincipal = activePrincipalUid || 'anonymous';
  const isCurrent = () => generation === activeGeneration && activeBranchScope === cleanBranch;

  let accountsCount = 0;
  let dayBookCount = 0;
  let jvsCount = 0;
  let tallyCount = 0;

  try {
    const accSnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'chart_of_accounts'));
    if (!isCurrent()) return { accounts: 0, dayBook: 0, jvs: 0, tallyBatches: 0 };
    if (accSnap.exists() && Array.isArray(accSnap.data()?.accounts)) {
      const accs = accSnap.data().accounts;
      accountsCount = accs.length;
      writeScopedDataset('chart_of_accounts', accs, cleanBranch, cleanPrincipal, db, 'sgpc:accounts-updated');
    }

    const dbSnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'day_book'));
    if (!isCurrent()) return { accounts: 0, dayBook: 0, jvs: 0, tallyBatches: 0 };
    if (dbSnap.exists() && Array.isArray(dbSnap.data()?.entries)) {
      const entries = dbSnap.data().entries;
      dayBookCount = entries.length;
      writeScopedDataset('day_book', entries, cleanBranch, cleanPrincipal, db, 'sgpc:daybook-updated');
    }

    const jvSnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'journal_vouchers'));
    if (!isCurrent()) return { accounts: 0, dayBook: 0, jvs: 0, tallyBatches: 0 };
    if (jvSnap.exists() && Array.isArray(jvSnap.data()?.vouchers)) {
      const vchs = jvSnap.data().vouchers;
      jvsCount = vchs.length;
      writeScopedDataset('journal_vouchers', vchs, cleanBranch, cleanPrincipal, db, 'sgpc:vouchers-updated');
    }

    const tallySnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'tally_batches'));
    if (!isCurrent()) return { accounts: 0, dayBook: 0, jvs: 0, tallyBatches: 0 };
    if (tallySnap.exists() && Array.isArray(tallySnap.data()?.batches)) {
      const batches = tallySnap.data().batches;
      tallyCount = batches.length;
      writeScopedDataset('tally_batches', batches, cleanBranch, cleanPrincipal, db, 'sgpc:tally-updated');
    }
  } catch (err) {
    console.warn('[ServerAccountingSync] Force sync error:', err);
  }

  return {
    accounts: accountsCount,
    dayBook: dayBookCount,
    jvs: jvsCount,
    tallyBatches: tallyCount,
  };
}
