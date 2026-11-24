import { Firestore, doc, deleteDoc, getDocs, collection, query, where, updateDoc, writeBatch } from 'firebase/firestore';
import {
  getStoredDayBook,
  saveStoredDayBook,
  getStoredJournalVouchers,
  saveStoredJournalVouchers,
  getStoredAccounts,
  saveStoredAccounts,
} from './accounts-store';
import {
  getStoredUnifiedTransactions,
  saveStoredUnifiedTransactions,
} from './financial-master-service';
import {
  getStoredSettlementRecords,
  saveStoredSettlementRecords,
  VerifiedSettlementRecord,
} from './financial-settlement-service';
import { pushDayBookToServer } from './server-accounting-sync';
import type { DayBookEntry, JournalVoucher, AccountHead, UnifiedFinancialTransaction } from './types';

export interface PurgeOptions {
  targetId: string;
  targetType: 'advance' | 'salary' | 'party' | 'expense';
  branchId?: string;
  partyName?: string;
  db?: Firestore | null;
}

export interface PurgeResult {
  removedDayBookCount: number;
  removedUnifiedTxCount: number;
  removedJVsCount: number;
  removedServerJournalsCount: number;
  unreconciledBrsCount: number;
  removedSettlementCount?: number;
}

/**
 * Normalizes text for case-insensitive keyword and ID matching.
 */
function clean(str: any): string {
  return String(str || '').trim().toLowerCase();
}

/**
 * Comprehensive cascade purge function:
 * When an Advance, Salary/Payroll, or Party is deleted, this function completely
 * purges all corresponding accounting, Day Book, Journal Voucher, Unified Transaction,
 * and Bank Reconciliation (BRS) entries from both local storage and cloud Firestore.
 */
export async function purgeLinkedAccountingAndBrsEntries(options: PurgeOptions): Promise<PurgeResult> {
  const { targetId, targetType, branchId = 'central', partyName, db } = options;
  const result: PurgeResult = {
    removedDayBookCount: 0,
    removedUnifiedTxCount: 0,
    removedJVsCount: 0,
    removedServerJournalsCount: 0,
    unreconciledBrsCount: 0,
  };

  if (!targetId && !partyName) return result;

  const targetClean = clean(targetId);
  const partyClean = clean(partyName);

  // =========================================================================
  // 1. LOCAL STORAGE: DAY BOOK PURGE & ACCOUNT BALANCE REVERSAL
  // =========================================================================
  if (typeof window !== 'undefined') {
    try {
      const dayBook = getStoredDayBook();
      const accounts = getStoredAccounts();

      const matchedDayBook = dayBook.filter((e: any) => {
        const eId = clean(e.id);
        const sId = clean(e.sourceId);
        const vNum = clean(e.voucherNumber || e.voucherNo);
        const part = clean(e.particulars || e.narration);
        const advId = clean(e.advanceId);
        const salId = clean(e.salaryId);
        const expId = clean(e.expenseId);
        const pId = clean(e.partyId);
        const dr = clean(e.debitAccount);
        const cr = clean(e.creditAccount);

        // Direct ID matches
        if (targetClean && (
          eId === targetClean ||
          eId.includes(targetClean) ||
          sId === targetClean ||
          sId.includes(targetClean) ||
          advId === targetClean ||
          salId === targetClean ||
          expId === targetClean ||
          pId === targetClean ||
          vNum.includes(targetClean) ||
          part.includes(targetClean)
        )) {
          return true;
        }

        // Advance specific prefixes
        if (targetType === 'advance' && targetClean) {
          const sType = clean(e.sourceType);
          if (sType === 'advance' && (sId === targetClean || sId.includes(targetClean) || eId === targetClean || eId.includes(targetClean))) {
            return true;
          }
          if (vNum.includes(`adv-${targetClean}`) || part.includes(`advance #${targetClean}`) || part.includes(targetClean) || sId === targetClean || advId === targetClean) {
            return true;
          }
        }

        // Salary specific prefixes
        if (targetType === 'salary' && targetClean) {
          if (vNum.includes(`sal-${targetClean}`) || vNum.includes(`payroll-${targetClean}`) || part.includes(`salary #${targetClean}`) || part.includes(targetClean)) {
            return true;
          }
        }

        // Party specific matches
        if (targetType === 'party' && partyClean) {
          if (pId === targetClean || dr.includes(partyClean) || cr.includes(partyClean) || part.includes(partyClean)) {
            return true;
          }
        }

        return false;
      });

      if (matchedDayBook.length > 0) {
        // Reverse account balance effects in Chart of Accounts
        matchedDayBook.forEach((entry: DayBookEntry) => {
          const amt = Number(entry.amount || 0);
          if (amt <= 0) return;

          const debitAcc = accounts.find(a => clean(a.name) === clean(entry.debitAccount));
          if (debitAcc) {
            if (debitAcc.balanceType === 'Dr') {
              debitAcc.currentBalance = Math.max(0, (debitAcc.currentBalance || 0) - amt);
            } else {
              debitAcc.currentBalance = (debitAcc.currentBalance || 0) + amt;
            }
          }

          const creditAcc = accounts.find(a => clean(a.name) === clean(entry.creditAccount));
          if (creditAcc) {
            if (creditAcc.balanceType === 'Cr') {
              creditAcc.currentBalance = Math.max(0, (creditAcc.currentBalance || 0) - amt);
            } else {
              creditAcc.currentBalance = (creditAcc.currentBalance || 0) + amt;
            }
          }
        });

        saveStoredAccounts(accounts);

        // Filter out from DayBook
        const remainingDayBook = dayBook.filter(e => !matchedDayBook.includes(e));
        saveStoredDayBook(remainingDayBook);
        result.removedDayBookCount = matchedDayBook.length;

        // Push clean DayBook to Firestore server-side dataset
        if (db && branchId) {
          pushDayBookToServer(remainingDayBook, branchId, db).catch(() => {});
        }
      }
    } catch (err) {
      console.warn('[AccountingPurge] Error cleaning local DayBook:', err);
    }
  }

  // =========================================================================
  // 2. LOCAL STORAGE: UNIFIED FINANCIAL TRANSACTIONS PURGE
  // =========================================================================
  if (typeof window !== 'undefined') {
    try {
      const allTxns = getStoredUnifiedTransactions();
      const remainingTxns = allTxns.filter((tx: UnifiedFinancialTransaction) => {
        const txId = clean(tx.transactionId);
        const refNo = clean(tx.referenceNumber);
        const nar = clean(tx.narration);
        const meta = tx.metadata || {};
        const metaAdv = clean(meta.advanceId);
        const metaSal = clean(meta.salaryId);
        const metaRecId = clean(meta.recipientId);
        const metaRecName = clean(meta.recipientName);
        const metaPartyId = clean(meta.partyId);
        const metaSrcId = clean(meta.sourceId);
        const metaSetlId = clean(meta.settlementId);

        if (targetClean && (
          txId === targetClean ||
          txId.includes(targetClean) ||
          refNo.includes(targetClean) ||
          nar.includes(targetClean) ||
          metaAdv === targetClean ||
          metaSal === targetClean ||
          metaRecId === targetClean ||
          metaPartyId === targetClean ||
          metaSrcId === targetClean ||
          metaSetlId.includes(targetClean)
        )) {
          return false; // Remove
        }

        if (targetType === 'party' && partyClean) {
          if (metaRecName.includes(partyClean) || nar.includes(partyClean)) {
            return false; // Remove
          }
        }

        return true;
      });

      if (remainingTxns.length !== allTxns.length) {
        result.removedUnifiedTxCount = allTxns.length - remainingTxns.length;
        saveStoredUnifiedTransactions(remainingTxns);
      }
    } catch (err) {
      console.warn('[AccountingPurge] Error cleaning Unified Transactions:', err);
    }
  }

  // =========================================================================
  // 3. LOCAL STORAGE: JOURNAL VOUCHERS PURGE
  // =========================================================================
  if (typeof window !== 'undefined') {
    try {
      const jvs = getStoredJournalVouchers();
      const remainingJVs = jvs.filter((jv: JournalVoucher) => {
        const jvId = clean(jv.id);
        const ref = clean(jv.referenceNumber);
        const nar = clean(jv.narration);

        if (targetClean && (
          jvId.includes(targetClean) ||
          ref.includes(targetClean) ||
          nar.includes(targetClean)
        )) {
          return false;
        }

        if (targetType === 'party' && partyClean && nar.includes(partyClean)) {
          return false;
        }

        return true;
      });

      if (remainingJVs.length !== jvs.length) {
        result.removedJVsCount = jvs.length - remainingJVs.length;
        saveStoredJournalVouchers(remainingJVs);
      }
    } catch (err) {
      console.warn('[AccountingPurge] Error cleaning Journal Vouchers:', err);
    }
  }

  // =========================================================================
  // 3B. LOCAL STORAGE: SETTLEMENT REGISTRY PURGE
  // =========================================================================
  if (typeof window !== 'undefined') {
    try {
      const allSettlements = getStoredSettlementRecords();
      const remainingSettlements = allSettlements.filter((s: VerifiedSettlementRecord) => {
        const sId = clean(s.sourceId);
        const setlId = clean(s.settlementId);
        const ref = clean(s.paymentReference);
        const nar = clean(s.narration);

        if (targetClean && (
          sId === targetClean ||
          sId.includes(targetClean) ||
          setlId.includes(targetClean) ||
          ref.includes(targetClean) ||
          nar.includes(targetClean)
        )) {
          return false;
        }

        if (targetType === 'party' && partyClean) {
          if (nar.includes(partyClean) || clean(s.actorName).includes(partyClean)) {
            return false;
          }
        }
        return true;
      });

      if (remainingSettlements.length !== allSettlements.length) {
        result.removedSettlementCount = allSettlements.length - remainingSettlements.length;
        saveStoredSettlementRecords(remainingSettlements);
      }
    } catch (err) {
      console.warn('[AccountingPurge] Error cleaning Settlement Registry:', err);
    }
  }

  // =========================================================================
  // 4. CLOUD FIRESTORE: SERVER JOURNAL ENTRIES & ACCOUNTING EVENTS
  // =========================================================================
  if (db) {
    try {
      const batch = writeBatch(db);
      let batchCount = 0;

      // A1. Query journal_entries by sourceRecordId
      const jEntriesRef = collection(db, 'journal_entries');
      const qSnap = await getDocs(query(jEntriesRef, where('sourceRecordId', '==', targetId)));
      qSnap.docs.forEach(docSnap => {
        batch.delete(docSnap.ref);
        batchCount++;
      });

      // A2. Query accounting_journal_entries by sourceRecordId
      try {
        const accJEntriesRef = collection(db, 'accounting_journal_entries');
        const accQSnap = await getDocs(query(accJEntriesRef, where('sourceRecordId', '==', targetId)));
        accQSnap.docs.forEach(docSnap => {
          batch.delete(docSnap.ref);
          batchCount++;
        });
      } catch (_) {}

      // Also try direct document IDs e.g. payroll_accrual_${targetId} or adv_disburse_${targetId}
      if (targetType === 'salary') {
        const salaryEventDoc = doc(db, 'journal_entries', `payroll_accrual_${targetId}`);
        batch.delete(salaryEventDoc);
        const salaryAccJDoc = doc(db, 'accounting_journal_entries', `payroll_accrual_${targetId}`);
        batch.delete(salaryAccJDoc);
        const salaryAccrualEvent = doc(db, 'accounting_events', `payroll_accrual_${targetId}`);
        batch.delete(salaryAccrualEvent);
      } else if (targetType === 'advance') {
        const advJournalDoc = doc(db, 'journal_entries', `adv_disburse_${targetId}`);
        batch.delete(advJournalDoc);
        const advAccJDoc = doc(db, 'accounting_journal_entries', `adv_disburse_${targetId}`);
        batch.delete(advAccJDoc);
        const advAccrualEvent = doc(db, 'accounting_events', `adv_disburse_${targetId}`);
        batch.delete(advAccrualEvent);
      }

      // B. Query accounting_events by sourceRecordId
      const eventsRef = collection(db, 'accounting_events');
      const evSnap = await getDocs(query(eventsRef, where('sourceRecordId', '==', targetId)));
      evSnap.docs.forEach(docSnap => {
        batch.delete(docSnap.ref);
        batchCount++;
      });

      // C. Query accounting_exceptions by sourceRecordId
      const excRef = collection(db, 'accounting_exceptions');
      const excSnap = await getDocs(query(excRef, where('sourceRecordId', '==', targetId)));
      excSnap.docs.forEach(docSnap => {
        batch.delete(docSnap.ref);
        batchCount++;
      });

      if (batchCount > 0) {
        await batch.commit();
        result.removedServerJournalsCount = batchCount;
      }
    } catch (err) {
      console.warn('[AccountingPurge] Firestore journal_entries cleanup note:', err);
    }
  }

  // =========================================================================
  // 5. CLOUD FIRESTORE: BRS (BANK RECONCILIATION STATEMENT) UNLINKING
  // =========================================================================
  if (db && branchId) {
    try {
      // A. Unmark any Bank Statement Transactions matched with this target
      const bstRef = collection(db, 'users', branchId, 'bankStatementTransactions');
      const bstSnap = await getDocs(bstRef);
      const bstBatch = writeBatch(db);
      let bstCount = 0;

      bstSnap.docs.forEach(docSnap => {
        const data = docSnap.data();
        const mId = clean(data.matchedRecordId);
        const recWith = clean(data.reconciledWith);
        const desc = clean(data.description);

        const isMatch =
          (targetClean && (mId === targetClean || recWith.includes(targetClean))) ||
          (partyClean && desc.includes(partyClean));

        if (isMatch && (data.isReconciled || data.matchedRecordId)) {
          bstBatch.update(docSnap.ref, {
            isReconciled: false,
            isAutoReconciled: false,
            reconciledAt: null,
            reconciledWith: null,
            matchedRecordId: null,
            reconciliationCandidateId: null,
          });
          bstCount++;
        }
      });

      if (bstCount > 0) {
        await bstBatch.commit();
        result.unreconciledBrsCount = bstCount;
      }

      // B. Delete any reconciliation items linked to this record
      const recItemsRef = collection(db, 'users', branchId, 'reconciliationItems');
      const recItemsSnap = await getDocs(recItemsRef);
      const recBatch = writeBatch(db);
      let recCount = 0;

      recItemsSnap.docs.forEach(docSnap => {
        const data = docSnap.data();
        const candId = clean(data.candidateId);
        const recId = clean(data.recordId);
        const refNo = clean(data.referenceNumber);

        if (targetClean && (candId.includes(targetClean) || recId === targetClean || refNo.includes(targetClean))) {
          recBatch.delete(docSnap.ref);
          recCount++;
        }
      });

      if (recCount > 0) {
        await recBatch.commit();
      }

      // C. Delete any reconciliation entries linked to this record
      const recEntriesRef = collection(db, 'users', branchId, 'reconciliationEntries');
      const recEntriesSnap = await getDocs(recEntriesRef);
      const recEntriesBatch = writeBatch(db);
      let recEntriesCount = 0;

      recEntriesSnap.docs.forEach(docSnap => {
        const data = docSnap.data();
        const candId = clean(data.candidateId);
        const recId = clean(data.recordId || data.sourceRecordId);
        const refNo = clean(data.referenceNumber || data.refNo);

        if (targetClean && (candId.includes(targetClean) || recId === targetClean || refNo.includes(targetClean))) {
          recEntriesBatch.delete(docSnap.ref);
          recEntriesCount++;
        }
      });

      if (recEntriesCount > 0) {
        await recEntriesBatch.commit();
      }
    } catch (err) {
      console.warn('[AccountingPurge] BRS reconciliation cleanup note:', err);
    }
  }

  // =========================================================================
  // 6. BROADCAST REAL-TIME UI REFRESH EVENTS
  // =========================================================================
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
    window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));
    window.dispatchEvent(new CustomEvent('sgpc:transactions-updated'));
    window.dispatchEvent(new CustomEvent('sgpc:advances-updated'));
    window.dispatchEvent(new CustomEvent('sgpc:salaries-updated'));
    window.dispatchEvent(new CustomEvent('sgpc:reconciliation-updated'));
  }

  return result;
}
