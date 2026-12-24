/**
 * SGPC Ledger 2.0 - Fees & Student Receipts Offline Manager
 * Guarantees idempotent payment posting, duplicate prevention, and reconciliation.
 */

import { StorageAdapter, STORES, getStorageAdapter } from '../storage/adapter';
import { SyncOutbox } from '../sync/outbox';
import { SyncEngine } from '../sync/engine';
import { OfflineEntity, SyncStatus } from '../types';

export interface FeeReceiptItem {
  headId: string;
  headName: string;
  amount: number;
}

export interface StudentReceiptRecord {
  id: string;                    // UUID
  receiptNumber: string;         // Sequential e.g. RCT-NABHA-2026-0001
  branchId: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  class: string;
  paymentMode: 'Cash' | 'Cheque' | 'Online' | 'Bank Transfer';
  referenceNumber?: string;
  totalAmount: number;
  items: FeeReceiptItem[];
  receivedBy: string;
  receivedByName: string;
  transactionDate: string;
  createdAt: string;
  reconciled: boolean;
}

export type OfflineStudentReceipt = OfflineEntity<StudentReceiptRecord>;

export class FeesOfflineManager {
  private adapter: StorageAdapter;
  private outbox: SyncOutbox;
  private syncEngine: SyncEngine;

  constructor(customAdapter?: StorageAdapter) {
    this.adapter = getStorageAdapter(customAdapter);
    this.outbox = new SyncOutbox(this.adapter);
    this.syncEngine = new SyncEngine(this.adapter);
  }

  /**
   * Generates a deterministic client receipt number with branch prefix
   */
  public generateReceiptNumber(branchCode: string, sequence: number, date = new Date()): string {
    const year = date.getFullYear();
    const cleanBranch = branchCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const seqPadded = String(sequence).padStart(5, '0');
    return `RCT-${cleanBranch}-${year}-${seqPadded}`;
  }

  /**
   * Records a student fee receipt locally with duplicate prevention and outbox queuing
   */
  async recordFeeReceipt(
    receiptData: Omit<StudentReceiptRecord, 'createdAt' | 'reconciled'>,
    options: {
      sequenceNumber: number;
      branchCode: string;
    }
  ): Promise<{
    receipt: OfflineStudentReceipt;
    isDuplicate: boolean;
  }> {
    // Check if receipt already exists by ID
    const existing = await this.adapter.get<OfflineStudentReceipt>(STORES.RECORDS, `receipt:${receiptData.id}`);
    if (existing) {
      return { receipt: existing, isDuplicate: true };
    }

    // Verify amount matches sum of items
    const sumItems = (receiptData.items || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    if (Math.abs(sumItems - receiptData.totalAmount) > 0.01) {
      throw new Error(`Receipt item breakdown (₹${sumItems}) does not match total amount (₹${receiptData.totalAmount}).`);
    }

    const offlineRecord: OfflineStudentReceipt = {
      ...receiptData,
      createdAt: new Date().toISOString(),
      reconciled: false,
      _offlineMeta: {
        _syncStatus: 'sync_pending',
        _clientRev: 1,
        _lastSavedLocally: new Date().toISOString(),
        _hasConflict: false,
      },
    };

    // 1. Store in local durable store
    await this.adapter.set(STORES.RECORDS, `receipt:${receiptData.id}`, offlineRecord);

    // 2. Enqueue in sync outbox with deterministic idempotency key
    await this.outbox.enqueue({
      branchId: receiptData.branchId,
      module: 'fees',
      entityType: 'student_receipt',
      entityId: receiptData.id,
      action: 'create',
      clientRev: 1,
      payload: offlineRecord,
    });

    return { receipt: offlineRecord, isDuplicate: false };
  }

  /**
   * Retrieves all receipts for a branch
   */
  async getReceipts(branchId: string): Promise<OfflineStudentReceipt[]> {
    const all = await this.adapter.getAll<OfflineStudentReceipt>(STORES.RECORDS);
    return all
      .filter(item => item && item.id && item._offlineMeta && item.branchId === branchId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  /**
   * Calculates local offline collection reconciliation summary
   */
  async calculateReconciliationSummary(branchId: string): Promise<{
    totalCollected: number;
    cashTotal: number;
    chequeTotal: number;
    onlineTotal: number;
    receiptCount: number;
    pendingSyncCount: number;
    syncedCount: number;
  }> {
    const receipts = await this.getReceipts(branchId);
    let totalCollected = 0;
    let cashTotal = 0;
    let chequeTotal = 0;
    let onlineTotal = 0;
    let pendingSyncCount = 0;
    let syncedCount = 0;

    for (const r of receipts) {
      const amt = Number(r.totalAmount) || 0;
      totalCollected += amt;

      if (r.paymentMode === 'Cash') cashTotal += amt;
      else if (r.paymentMode === 'Cheque') chequeTotal += amt;
      else onlineTotal += amt;

      if (r._offlineMeta._syncStatus === 'sync_pending' || r._offlineMeta._syncStatus === 'in_flight') {
        pendingSyncCount++;
      } else if (r._offlineMeta._syncStatus === 'synced') {
        syncedCount++;
      }
    }

    return {
      totalCollected,
      cashTotal,
      chequeTotal,
      onlineTotal,
      receiptCount: receipts.length,
      pendingSyncCount,
      syncedCount,
    };
  }

  public getOutbox(): SyncOutbox {
    return this.outbox;
  }

  public getSyncEngine(): SyncEngine {
    return this.syncEngine;
  }
}

