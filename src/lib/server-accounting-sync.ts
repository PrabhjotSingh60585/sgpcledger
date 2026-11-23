/**
 * SGPC Institutional Server-Side Accounting Synchronizer
 * ─────────────────────────────────────────────────────────────────────────────
 * Synchronizes Chart of Accounts, Day Book, Journal Vouchers, and Tally Batches
 * directly with Cloud Firestore on the server side.
 * 
 * Ensures that all computers, devices, and stations (Accountants, Principals,
 * Auditors, and Central Head Office) share the exact same real-time accounting
 * data instead of storing data locally in an isolated browser localStorage.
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

export const DAY_BOOK_STORAGE_KEY = 'sgpc_day_book_v1';

// In-memory reference to Firestore instance for background push calls
let activeFirestoreDb: Firestore | null = null;
let activeBranchScope: string = 'central';
let activeUserEmail: string = '';
let isReceivingRemoteUpdate = false;

export function setActiveAccountingContext(
  db: Firestore | null,
  branchId?: string | null,
  userEmail?: string | null
) {
  if (db) activeFirestoreDb = db;
  if (branchId) activeBranchScope = branchId.trim();
  if (userEmail) activeUserEmail = userEmail.trim();
}

export function getActiveAccountingBranch(): string {
  return activeBranchScope || 'central';
}

/**
 * Pushes updated Chart of Accounts to Firestore server side
 */
export async function pushAccountsToServer(
  accounts: AccountHead[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  if (isReceivingRemoteUpdate) return;
  const targetDb = db || activeFirestoreDb;
  const targetBranch = (branchId || activeBranchScope || 'central').trim();
  if (!targetDb) return;

  try {
    const docRef = doc(targetDb, 'branch_accounting_store', targetBranch, 'datasets', 'chart_of_accounts');
    await setDoc(docRef, {
      branchId: targetBranch,
      dataset: 'chart_of_accounts',
      accounts,
      count: accounts.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
      lastPushedAt: new Date().toISOString(),
    }, { merge: true });

    // Also update parent summary doc
    const summaryRef = doc(targetDb, 'branch_accounting_store', targetBranch);
    await setDoc(summaryRef, {
      branchId: targetBranch,
      accountsCount: accounts.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
    }, { merge: true });
  } catch (err) {
    console.warn('[ServerAccountingSync] Failed to push accounts to server:', err);
  }
}

/**
 * Pushes updated Day Book vouchers to Firestore server side
 */
export async function pushDayBookToServer(
  entries: DayBookEntry[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  if (isReceivingRemoteUpdate) return;
  const targetDb = db || activeFirestoreDb;
  const targetBranch = (branchId || activeBranchScope || 'central').trim();
  if (!targetDb) return;

  try {
    const docRef = doc(targetDb, 'branch_accounting_store', targetBranch, 'datasets', 'day_book');
    await setDoc(docRef, {
      branchId: targetBranch,
      dataset: 'day_book',
      entries,
      count: entries.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
      lastPushedAt: new Date().toISOString(),
    }, { merge: true });

    const summaryRef = doc(targetDb, 'branch_accounting_store', targetBranch);
    await setDoc(summaryRef, {
      branchId: targetBranch,
      dayBookCount: entries.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
    }, { merge: true });
  } catch (err) {
    console.warn('[ServerAccountingSync] Failed to push Day Book to server:', err);
  }
}

/**
 * Pushes updated Journal Vouchers to Firestore server side
 */
export async function pushJournalVouchersToServer(
  vouchers: JournalVoucher[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  if (isReceivingRemoteUpdate) return;
  const targetDb = db || activeFirestoreDb;
  const targetBranch = (branchId || activeBranchScope || 'central').trim();
  if (!targetDb) return;

  try {
    const docRef = doc(targetDb, 'branch_accounting_store', targetBranch, 'datasets', 'journal_vouchers');
    await setDoc(docRef, {
      branchId: targetBranch,
      dataset: 'journal_vouchers',
      vouchers,
      count: vouchers.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
      lastPushedAt: new Date().toISOString(),
    }, { merge: true });

    const summaryRef = doc(targetDb, 'branch_accounting_store', targetBranch);
    await setDoc(summaryRef, {
      branchId: targetBranch,
      journalVouchersCount: vouchers.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
    }, { merge: true });
  } catch (err) {
    console.warn('[ServerAccountingSync] Failed to push Journal Vouchers to server:', err);
  }
}

/**
 * Pushes updated Tally Batches to Firestore server side
 */
export async function pushTallyBatchesToServer(
  batches: TallyImportBatch[],
  branchId?: string,
  db?: Firestore | null
): Promise<void> {
  if (isReceivingRemoteUpdate) return;
  const targetDb = db || activeFirestoreDb;
  const targetBranch = (branchId || activeBranchScope || 'central').trim();
  if (!targetDb) return;

  try {
    const docRef = doc(targetDb, 'branch_accounting_store', targetBranch, 'datasets', 'tally_batches');
    await setDoc(docRef, {
      branchId: targetBranch,
      dataset: 'tally_batches',
      batches,
      count: batches.length,
      updatedAt: serverTimestamp(),
      updatedBy: activeUserEmail || 'Staff',
      lastPushedAt: new Date().toISOString(),
    }, { merge: true });
  } catch (err) {
    console.warn('[ServerAccountingSync] Failed to push Tally Batches to server:', err);
  }
}

/**
 * Realtime multi-computer synchronizer listener.
 * Connects to Firestore server for the active branch and automatically keeps
 * all computers and devices in step.
 */
export function initServerAccountingSync(
  db: Firestore,
  branchId?: string | null,
  userEmail?: string | null
): () => void {
  const cleanBranch = (branchId || 'central').trim();
  setActiveAccountingContext(db, cleanBranch, userEmail);

  // 1. Listen for Chart of Accounts updates across all computers
  const accountsDocRef = doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'chart_of_accounts');
  const unsubAccounts = onSnapshot(accountsDocRef, (snap) => {
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.accounts)) {
        isReceivingRemoteUpdate = true;
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem('sgpc_accounts_data', JSON.stringify(data.accounts));
            window.dispatchEvent(new Event('sgpc:accounts-updated'));
          }
        } finally {
          isReceivingRemoteUpdate = false;
        }
      }
    } else {
      // If server does not have accounts yet, check if this computer has existing custom accounts to seed to server
      if (typeof window !== 'undefined') {
        const local = window.localStorage.getItem('sgpc_accounts_data');
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed) && parsed.length > 0) {
              pushAccountsToServer(parsed, cleanBranch, db);
            }
          } catch (_) {}
        }
      }
    }
  }, (err) => console.warn('[ServerAccountingSync] Accounts listener error:', err));

  // 2. Listen for Day Book updates across all computers
  const dayBookDocRef = doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'day_book');
  const unsubDayBook = onSnapshot(dayBookDocRef, (snap) => {
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.entries)) {
        isReceivingRemoteUpdate = true;
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(DAY_BOOK_STORAGE_KEY, JSON.stringify(data.entries));
            window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
          }
        } finally {
          isReceivingRemoteUpdate = false;
        }
      }
    } else {
      if (typeof window !== 'undefined' && window.localStorage.getItem(DAY_BOOK_STORAGE_KEY) === null) {
        const local = window.localStorage.getItem('sgpc_day_book');
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(entry => entry?.branchId === cleanBranch)) {
              pushDayBookToServer(parsed, cleanBranch, db);
            }
          } catch (_) {}
        }
      }
    }
  }, (err) => console.warn('[ServerAccountingSync] Day Book listener error:', err));

  // 3. Listen for Journal Vouchers updates across all computers
  const jvDocRef = doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'journal_vouchers');
  const unsubJV = onSnapshot(jvDocRef, (snap) => {
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.vouchers)) {
        isReceivingRemoteUpdate = true;
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem('sgpc_journal_vouchers', JSON.stringify(data.vouchers));
            window.dispatchEvent(new CustomEvent('sgpc:vouchers-updated'));
          }
        } finally {
          isReceivingRemoteUpdate = false;
        }
      }
    } else {
      if (typeof window !== 'undefined') {
        const local = window.localStorage.getItem('sgpc_journal_vouchers');
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed) && parsed.length > 0) {
              pushJournalVouchersToServer(parsed, cleanBranch, db);
            }
          } catch (_) {}
        }
      }
    }
  }, (err) => console.warn('[ServerAccountingSync] Journal Vouchers listener error:', err));

  // 4. Listen for Tally Batches updates across all computers
  const tallyDocRef = doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'tally_batches');
  const unsubTally = onSnapshot(tallyDocRef, (snap) => {
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.batches)) {
        isReceivingRemoteUpdate = true;
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem('sgpc_tally_batches', JSON.stringify(data.batches));
            window.dispatchEvent(new CustomEvent('sgpc:tally-updated'));
          }
        } finally {
          isReceivingRemoteUpdate = false;
        }
      }
    } else {
      if (typeof window !== 'undefined') {
        const local = window.localStorage.getItem('sgpc_tally_batches');
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed) && parsed.length > 0) {
              pushTallyBatchesToServer(parsed, cleanBranch, db);
            }
          } catch (_) {}
        }
      }
    }
  }, (err) => console.warn('[ServerAccountingSync] Tally Batches listener error:', err));

  return () => {
    unsubAccounts();
    unsubDayBook();
    unsubJV();
    unsubTally();
  };
}

/**
 * Manually force-fetch all accounting datasets from Firestore server
 */
export async function forceSyncFromServer(
  db: Firestore,
  branchId?: string
): Promise<{ accounts: number; dayBook: number; jvs: number; tallyBatches: number }> {
  const initialScope = activeBranchScope;
  const cleanBranch = (branchId || activeBranchScope || 'central').trim();

  let accountsCount = 0;
  let dayBookCount = 0;
  let jvsCount = 0;
  let tallyCount = 0;

  try {
    const accSnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'chart_of_accounts'));
    if (accSnap.exists() && Array.isArray(accSnap.data()?.accounts)) {
      const accs = accSnap.data().accounts;
      accountsCount = accs.length;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sgpc_accounts_data', JSON.stringify(accs));
        window.dispatchEvent(new Event('sgpc:accounts-updated'));
      }
    }

    const dbSnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'day_book'));
    if (dbSnap.exists() && Array.isArray(dbSnap.data()?.entries)) {
      const entries = dbSnap.data().entries;
      dayBookCount = entries.length;
      if (typeof window !== 'undefined' && activeBranchScope === initialScope) {
        window.localStorage.setItem(DAY_BOOK_STORAGE_KEY, JSON.stringify(entries));
        window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
      }
    }

    const jvSnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'journal_vouchers'));
    if (jvSnap.exists() && Array.isArray(jvSnap.data()?.vouchers)) {
      const vchs = jvSnap.data().vouchers;
      jvsCount = vchs.length;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sgpc_journal_vouchers', JSON.stringify(vchs));
        window.dispatchEvent(new CustomEvent('sgpc:vouchers-updated'));
      }
    }

    const tallySnap = await getDoc(doc(db, 'branch_accounting_store', cleanBranch, 'datasets', 'tally_batches'));
    if (tallySnap.exists() && Array.isArray(tallySnap.data()?.batches)) {
      const batches = tallySnap.data().batches;
      tallyCount = batches.length;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sgpc_tally_batches', JSON.stringify(batches));
        window.dispatchEvent(new CustomEvent('sgpc:tally-updated'));
      }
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
