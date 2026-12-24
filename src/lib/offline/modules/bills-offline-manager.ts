/**
 * SGPC Ledger 2.0 - Bills & Purchase Orders Offline Manager
 * Supports offline draft creation, local document attachment staging,
 * version conflict detection, and server-side approval authorization.
 */

import { StorageAdapter, STORES, getStorageAdapter } from '../storage/adapter';
import { SyncOutbox } from '../sync/outbox';
import { SyncEngine } from '../sync/engine';
import { OfflineEntity, SyncStatus } from '../types';
import { getApprovalPolicy } from '../../approval-policy';

export interface PurchaseOrderItem {
  id: string;
  name: string;
  quantity: number;
  weight?: string;
  length?: string;
  estimatedAmount: number;
}

export interface PurchaseOrderDocument {
  id: string;
  url: string;
  fileName: string;
  type: string;
  stage: string;
  uploadedAt: string;
  uploadedBy: string;
  localBlobBase64?: string; // Staged offline attachment
}

export type POApprovalStatus =
  | 'Draft'
  | 'Submitted_Offline'
  | 'Submitted'
  | 'With Principal'
  | 'With Admin'
  | 'With Secretary Education'
  | 'Approved'
  | 'Rejected'
  | 'Paid'
  | 'Closed';

export interface PurchaseOrderRecord {
  id: string;
  branchId: string;
  purpose: string;
  budgetHeadId: string;
  items: PurchaseOrderItem[];
  documents: PurchaseOrderDocument[];
  status: POApprovalStatus;
  totalEstimatedAmount: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  // Approval metadata
  submittedAt?: string;
  principalApprovedAt?: string;
  principalApprovedBy?: string;
  adminApprovedAt?: string;
  adminApprovedBy?: string;
  secretaryApprovedAt?: string;
  secretaryApprovedBy?: string;
  rejectionReason?: string;
}

export type OfflinePurchaseOrder = OfflineEntity<PurchaseOrderRecord>;

export class BillsOfflineManager {
  private adapter: StorageAdapter;
  private outbox: SyncOutbox;
  private syncEngine: SyncEngine;

  constructor(customAdapter?: StorageAdapter) {
    this.adapter = getStorageAdapter(customAdapter);
    this.outbox = new SyncOutbox(this.adapter);
    this.syncEngine = new SyncEngine(this.adapter);
  }

  /**
   * Calculates total estimated amount from line items
   */
  public calculateTotal(items: PurchaseOrderItem[]): number {
    return (items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
  }

  /**
   * Determines if the PO amount exceeds the ₹5,000 threshold requiring Secretary Education approval
   */
  public requiresSecretaryEducationApproval(amount: number): boolean {
    return getApprovalPolicy('procurement', amount).requiredStages.includes('secretary_education');
  }

  /**
   * Creates or updates a Purchase Order draft locally.
   * If status is 'Submitted', it is flagged as 'Submitted_Offline' until confirmed by server.
   */
  async savePurchaseOrderDraft(
    poData: Omit<PurchaseOrderRecord, 'createdAt' | 'updatedAt' | 'version' | 'totalEstimatedAmount'>,
    options: {
      submitForApproval?: boolean;
      userRole?: string;
    }
  ): Promise<OfflinePurchaseOrder> {
    const totalEstimatedAmount = this.calculateTotal(poData.items);
    const existing = await this.adapter.get<OfflinePurchaseOrder>(STORES.RECORDS, `po:${poData.id}`);
    const clientRev = existing?._offlineMeta?._clientRev ? existing._offlineMeta._clientRev + 1 : 1;

    // Non-negotiable security rule:
    // Clients CANNOT mark a PO as 'Approved' offline!
    let targetStatus: POApprovalStatus = 'Draft';
    if (options.submitForApproval) {
      targetStatus = 'Submitted_Offline';
    }

    const offlineRecord: OfflinePurchaseOrder = {
      ...poData,
      totalEstimatedAmount,
      status: targetStatus,
      version: existing?.version || 1,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      _offlineMeta: {
        _syncStatus: options.submitForApproval ? 'sync_pending' : 'draft',
        _clientRev: clientRev,
        _serverRev: existing?._offlineMeta?._serverRev,
        _lastSavedLocally: new Date().toISOString(),
        _hasConflict: false,
      },
    };

    // 1. Persist locally
    await this.adapter.set(STORES.RECORDS, `po:${poData.id}`, offlineRecord);

    // 2. If submitted for approval, enqueue in outbox with threshold metadata
    if (options.submitForApproval) {
      await this.outbox.enqueue({
        branchId: poData.branchId,
        module: 'bills',
        entityType: 'purchase_order',
        entityId: poData.id,
        action: 'submit_approval',
        clientRev,
        serverRev: existing?._offlineMeta?._serverRev,
        payload: {
          ...offlineRecord,
          requiresSecretaryEducation: this.requiresSecretaryEducationApproval(totalEstimatedAmount),
        },
      });
    }

    return offlineRecord;
  }

  /**
   * Retrieves all purchase orders for a branch
   */
  async getPurchaseOrders(branchId: string): Promise<OfflinePurchaseOrder[]> {
    const all = await this.adapter.getAll<OfflinePurchaseOrder>(STORES.RECORDS);
    return all
      .filter(item => item && item.id && item._offlineMeta && item.branchId === branchId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  /**
   * Retrieves a single purchase order by ID
   */
  async getPurchaseOrderById(id: string): Promise<OfflinePurchaseOrder | null> {
    return this.adapter.get<OfflinePurchaseOrder>(STORES.RECORDS, `po:${id}`);
  }

  /**
   * Safely merges server purchase orders without overwriting local offline drafts
   */
  async mergeRemotePurchaseOrders(
    remotePOs: PurchaseOrderRecord[],
    branchId: string
  ): Promise<{
    merged: OfflinePurchaseOrder[];
    conflicts: OfflinePurchaseOrder[];
  }> {
    const localPOs = await this.getPurchaseOrders(branchId);
    const localMap = new Map<string, OfflinePurchaseOrder>();
    localPOs.forEach(p => localMap.set(p.id, p));

    const conflicts: OfflinePurchaseOrder[] = [];
    const merged: OfflinePurchaseOrder[] = [];

    for (const remote of remotePOs) {
      const local = localMap.get(remote.id);

      if (!local) {
        const adopted: OfflinePurchaseOrder = {
          ...remote,
          _offlineMeta: {
            _syncStatus: 'synced',
            _clientRev: remote.version || 1,
            _serverRev: remote.version || 1,
            _lastSavedLocally: new Date().toISOString(),
            _lastSyncedAt: new Date().toISOString(),
          },
        };
        await this.adapter.set(STORES.RECORDS, `po:${remote.id}`, adopted);
        merged.push(adopted);
        continue;
      }

      // Check if local has uncommitted offline modifications
      if (local._offlineMeta._syncStatus === 'draft' || local._offlineMeta._syncStatus === 'sync_pending') {
        const remoteVersion = remote.version || 1;
        const localBaseVersion = local._offlineMeta._serverRev || 1;

        if (remoteVersion > localBaseVersion) {
          // Conflict: server modified record while client was offline!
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
          await this.adapter.set(STORES.RECORDS, `po:${local.id}`, local);
          conflicts.push(local);
          merged.push(local);
          continue;
        }

        // Preserve local draft
        merged.push(local);
        continue;
      }

      // Record was already synced, accept server update
      const updated: OfflinePurchaseOrder = {
        ...remote,
        _offlineMeta: {
          _syncStatus: 'synced',
          _clientRev: remote.version || 1,
          _serverRev: remote.version || 1,
          _lastSavedLocally: new Date().toISOString(),
          _lastSyncedAt: new Date().toISOString(),
        },
      };
      await this.adapter.set(STORES.RECORDS, `po:${remote.id}`, updated);
      merged.push(updated);
    }

    // Add any purely local drafts
    for (const local of localPOs) {
      if (!remotePOs.some(r => r.id === local.id)) {
        merged.push(local);
      }
    }

    return { merged, conflicts };
  }

  public getOutbox(): SyncOutbox {
    return this.outbox;
  }

  public getSyncEngine(): SyncEngine {
    return this.syncEngine;
  }
}

