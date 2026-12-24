/**
 * SGPC Ledger 2.0 - Budget Builder Offline Pilot Manager
 * Demonstrates local-first drafts, version conflict detection, durable sync outbox, and crash resilience.
 */

import { StorageAdapter, STORES, getStorageAdapter } from '../storage/adapter';
import { SyncOutbox } from '../sync/outbox';
import { SyncEngine } from '../sync/engine';
import { OfflineEntity, SyncStatus } from '../types';
import { BudgetDocument } from '@/types/budget-builder';

export type OfflineBudgetDocument = OfflineEntity<BudgetDocument>;

export class BudgetOfflineManager {
  private adapter: StorageAdapter;
  private outbox: SyncOutbox;
  private syncEngine: SyncEngine;

  constructor(customAdapter?: StorageAdapter) {
    this.adapter = getStorageAdapter(customAdapter);
    this.outbox = new SyncOutbox(this.adapter);
    this.syncEngine = new SyncEngine(this.adapter);
  }

  /**
   * Saves a budget document locally with durability and metadata.
   * If queueForSync is true, queues the operation into the durable outbox.
   */
  async saveBudgetDraft(
    budget: BudgetDocument,
    options: {
      branchId: string;
      queueForSync?: boolean;
      userEmail?: string;
    }
  ): Promise<OfflineBudgetDocument> {
    const existing = await this.adapter.get<OfflineBudgetDocument>(STORES.RECORDS, `budget:${budget.id}`);
    const clientRev = existing?._offlineMeta?._clientRev ? existing._offlineMeta._clientRev + 1 : 1;
    const syncStatus: SyncStatus = options.queueForSync ? 'sync_pending' : 'draft';

    const offlineRecord: OfflineBudgetDocument = {
      ...budget,
      branchId: options.branchId || budget.branchId,
      updatedAt: new Date().toISOString(),
      _offlineMeta: {
        _syncStatus: syncStatus,
        _clientRev: clientRev,
        _serverRev: existing?._offlineMeta?._serverRev,
        _lastSavedLocally: new Date().toISOString(),
        _hasConflict: false,
      },
    };

    // 1. Persist to secure local store
    await this.adapter.set(STORES.RECORDS, `budget:${budget.id}`, offlineRecord);

    // 2. If queued for sync, push to durable outbox
    if (options.queueForSync) {
      await this.outbox.enqueue({
        branchId: options.branchId,
        module: 'budget',
        entityType: 'budget_document',
        entityId: budget.id,
        action: existing ? 'update' : 'create',
        clientRev,
        serverRev: existing?._offlineMeta?._serverRev,
        payload: offlineRecord,
      });
    }

    return offlineRecord;
  }

  /**
   * Retrieves all local budgets, enforcing branch isolation
   */
  async getLocalBudgets(branchId?: string): Promise<OfflineBudgetDocument[]> {
    const all = await this.adapter.getAll<OfflineBudgetDocument>(STORES.RECORDS);
    return all
      .filter(item => {
        if (!item || !item.id || !item._offlineMeta) return false;
        if (!branchId) return true;
        return item.branchId === branchId;
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  /**
   * Retrieves a single budget by ID
   */
  async getBudgetById(id: string): Promise<OfflineBudgetDocument | null> {
    return this.adapter.get<OfflineBudgetDocument>(STORES.RECORDS, `budget:${id}`);
  }

  /**
   * Deletes a local budget draft
   */
  async deleteLocalBudget(id: string, branchId: string): Promise<void> {
    const existing = await this.getBudgetById(id);
    if (!existing) return;

    if (existing.branchId && existing.branchId !== branchId) {
      throw new Error('Branch isolation violation: cannot delete record of another branch.');
    }

    await this.adapter.delete(STORES.RECORDS, `budget:${id}`);
  }

  /**
   * Safely merges server budgets without silently overwriting local offline drafts!
   */
  async mergeRemoteBudgets(
    remoteBudgets: BudgetDocument[],
    branchId: string
  ): Promise<{
    merged: OfflineBudgetDocument[];
    conflicts: OfflineBudgetDocument[];
  }> {
    const localBudgets = await this.getLocalBudgets(branchId);
    const localMap = new Map<string, OfflineBudgetDocument>();
    localBudgets.forEach(b => localMap.set(b.id, b));

    const conflicts: OfflineBudgetDocument[] = [];
    const merged: OfflineBudgetDocument[] = [];

    for (const remote of remoteBudgets) {
      const local = localMap.get(remote.id);

      if (!local) {
        // New record from server, adopt it cleanly
        const adopted: OfflineBudgetDocument = {
          ...remote,
          _offlineMeta: {
            _syncStatus: 'synced',
            _clientRev: remote.version || 1,
            _serverRev: remote.version || 1,
            _lastSavedLocally: new Date().toISOString(),
            _lastSyncedAt: new Date().toISOString(),
          },
        };
        await this.adapter.set(STORES.RECORDS, `budget:${remote.id}`, adopted);
        merged.push(adopted);
        continue;
      }

      // If local is currently in draft or has uncommitted edits:
      if (local._offlineMeta._syncStatus === 'draft' || local._offlineMeta._syncStatus === 'sync_pending') {
        const remoteVersion = remote.version || 1;
        const localBaseVersion = local._offlineMeta._serverRev || 1;

        if (remoteVersion > localBaseVersion) {
          // CONFLICT DETECTED! Both server and local modified the document!
          const { _offlineMeta: _, ...cleanClientData } = local;
          local._offlineMeta._syncStatus = 'conflict';
          local._offlineMeta._hasConflict = true;
          local._offlineMeta._conflictDetails = {
            serverPayload: remote,
            clientPayload: cleanClientData,
            detectedAt: new Date().toISOString(),
            serverRev: remoteVersion,
            clientRev: local._offlineMeta._clientRev,
          };
          await this.adapter.set(STORES.RECORDS, `budget:${local.id}`, local);
          conflicts.push(local);
          merged.push(local);
          continue;
        }

        // Local has uncommitted changes but server has not moved ahead: PRESERVE local edits!
        merged.push(local);
        continue;
      }

      // If local was already in sync and server has an update, update local
      const updated: OfflineBudgetDocument = {
        ...remote,
        _offlineMeta: {
          _syncStatus: 'synced',
          _clientRev: remote.version || 1,
          _serverRev: remote.version || 1,
          _lastSavedLocally: new Date().toISOString(),
          _lastSyncedAt: new Date().toISOString(),
        },
      };
      await this.adapter.set(STORES.RECORDS, `budget:${remote.id}`, updated);
      merged.push(updated);
    }

    // Add any purely local drafts not present on remote
    for (const local of localBudgets) {
      if (!remoteBudgets.some(r => r.id === local.id)) {
        merged.push(local);
      }
    }

    return { merged, conflicts };
  }

  /**
   * Resolves a version conflict explicitly without silent overwrites
   */
  async resolveConflict(
    budgetId: string,
    resolution: 'keep_local' | 'accept_server' | 'merge',
    customMerged?: BudgetDocument
  ): Promise<OfflineBudgetDocument> {
    const existing = await this.getBudgetById(budgetId);
    if (!existing || !existing._offlineMeta._hasConflict) {
      throw new Error(`Budget ${budgetId} is not in conflict status.`);
    }

    let finalDocument: OfflineBudgetDocument;

    if (resolution === 'accept_server') {
      const serverData = existing._offlineMeta._conflictDetails?.serverPayload as BudgetDocument;
      if (!serverData) throw new Error('Missing server payload for conflict resolution.');
      finalDocument = {
        ...serverData,
        _offlineMeta: {
          _syncStatus: 'synced',
          _clientRev: serverData.version || 1,
          _serverRev: serverData.version || 1,
          _lastSavedLocally: new Date().toISOString(),
          _lastSyncedAt: new Date().toISOString(),
          _hasConflict: false,
        },
      };
    } else if (resolution === 'merge' && customMerged) {
      finalDocument = {
        ...customMerged,
        _offlineMeta: {
          _syncStatus: 'sync_pending',
          _clientRev: existing._offlineMeta._clientRev + 1,
          _serverRev: existing._offlineMeta._conflictDetails?.serverRev,
          _lastSavedLocally: new Date().toISOString(),
          _hasConflict: false,
        },
      };
    } else {
      // keep_local
      finalDocument = {
        ...existing,
        _offlineMeta: {
          _syncStatus: 'sync_pending',
          _clientRev: existing._offlineMeta._clientRev + 1,
          _serverRev: existing._offlineMeta._conflictDetails?.serverRev,
          _lastSavedLocally: new Date().toISOString(),
          _hasConflict: false,
        },
      };
    }

    await this.adapter.set(STORES.RECORDS, `budget:${budgetId}`, finalDocument);
    return finalDocument;
  }

  public getSyncEngine(): SyncEngine {
    return this.syncEngine;
  }

  public getOutbox(): SyncOutbox {
    return this.outbox;
  }
}
