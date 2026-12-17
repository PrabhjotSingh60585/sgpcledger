/**
 * SGPC Ledger 2.0 - Reliable Synchronization Engine
 * Handles connection listeners, exponential backoff, conflict detection, and branch authorization.
 */

import { StorageAdapter, getStorageAdapter } from '../storage/adapter';
import { SyncOutbox } from './outbox';
import { SyncOperation } from '../types';

export interface SyncEngineConfig {
  initialRetryDelayMs?: number;
  maxRetryDelayMs?: number;
  backoffMultiplier?: number;
  maxRetries?: number;
}

export type SyncEventListener = (event: {
  type: 'sync_started' | 'sync_progress' | 'sync_completed' | 'sync_error' | 'conflict_detected';
  operation?: SyncOperation;
  error?: string;
  pendingCount?: number;
}) => void;

export type RemoteSyncExecutor = (op: SyncOperation) => Promise<{
  success: boolean;
  conflict?: boolean;
  serverVersion?: number;
  error?: string;
}>;

export class SyncEngine {
  private outbox: SyncOutbox;
  private isSyncing = false;
  private config: Required<SyncEngineConfig>;
  private listeners: Set<SyncEventListener> = new Set();
  private isOnline = true;
  private activeBranchId: string | null = null;
  private remoteExecutor: RemoteSyncExecutor | null = null;

  constructor(customAdapter?: StorageAdapter, config?: SyncEngineConfig) {
    const adapter = getStorageAdapter(customAdapter);
    this.outbox = new SyncOutbox(adapter);
    this.config = {
      initialRetryDelayMs: config?.initialRetryDelayMs ?? 1000,
      maxRetryDelayMs: config?.maxRetryDelayMs ?? 30000,
      backoffMultiplier: config?.backoffMultiplier ?? 2,
      maxRetries: config?.maxRetries ?? 5,
    };

    if (typeof window !== 'undefined') {
      this.isOnline = window.navigator.onLine;
      window.addEventListener('online', () => this.handleNetworkChange(true));
      window.addEventListener('offline', () => this.handleNetworkChange(false));
    }
  }

  public setActiveBranch(branchId: string | null): void {
    this.activeBranchId = branchId;
  }

  public setRemoteExecutor(executor: RemoteSyncExecutor): void {
    this.remoteExecutor = executor;
  }

  public subscribe(listener: SyncEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(event: Parameters<SyncEventListener>[0]): void {
    this.listeners.forEach(fn => {
      try {
        fn(event);
      } catch (err) {
        console.error('Error in sync event listener:', err);
      }
    });
  }

  private handleNetworkChange(online: boolean): void {
    this.isOnline = online;
    if (online) {
      this.triggerSync();
    }
  }

  public getOnlineStatus(): boolean {
    return this.isOnline;
  }

  public setOnlineStatus(online: boolean): void {
    this.isOnline = online;
  }

  public calculateBackoffDelay(retryCount: number): number {
    const baseDelay = this.config.initialRetryDelayMs * Math.pow(this.config.backoffMultiplier, retryCount);
    const cappedDelay = Math.min(baseDelay, this.config.maxRetryDelayMs);
    // Add 10% jitter
    const jitter = cappedDelay * 0.1 * (Math.random() * 2 - 1);
    return Math.max(0, Math.round(cappedDelay + jitter));
  }

  /**
   * Main synchronization loop
   */
  public async triggerSync(): Promise<{
    processed: number;
    synced: number;
    conflicts: number;
    failed: number;
  }> {
    if (this.isSyncing) {
      return { processed: 0, synced: 0, conflicts: 0, failed: 0 };
    }
    if (!this.isOnline) {
      return { processed: 0, synced: 0, conflicts: 0, failed: 0 };
    }
    if (!this.remoteExecutor) {
      return { processed: 0, synced: 0, conflicts: 0, failed: 0 };
    }

    this.isSyncing = true;
    let synced = 0;
    let conflicts = 0;
    let failed = 0;

    try {
      // Retrieve pending operations across the device to validate authorization
      const pendingOps = await this.outbox.getPendingOperations(undefined, { allowAllBranches: true });
      this.notify({ type: 'sync_started', pendingCount: pendingOps.length });

      for (const op of pendingOps) {
        // Enforce strict branch isolation check
        if (this.activeBranchId && op.branchId !== this.activeBranchId) {
          await this.outbox.markFailed(op.id, 'Branch isolation mismatch: cannot sync cross-branch records.');
          failed++;
          continue;
        }

        // Retry limit check
        if (op.retryCount >= this.config.maxRetries) {
          await this.outbox.markFailed(op.id, `Exceeded maximum retries (${this.config.maxRetries}).`);
          failed++;
          continue;
        }

        await this.outbox.markInFlight(op.id);
        this.notify({ type: 'sync_progress', operation: op });

        try {
          const result = await this.remoteExecutor(op);

          if (result.conflict) {
            // Version divergence conflict detected!
            await this.outbox.markConflict(
              op.id,
              result.error || `Server version (${result.serverVersion}) diverges from client rev (${op.clientRev}).`
            );
            conflicts++;
            this.notify({ type: 'conflict_detected', operation: op, error: result.error });
          } else if (result.success) {
            await this.outbox.markSynced(op.id);
            synced++;
          } else {
            await this.outbox.markFailed(op.id, result.error || 'Server rejected synchronization operation.');
            failed++;
          }
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);
          await this.outbox.markFailed(op.id, errMsg);
          failed++;
          this.notify({ type: 'sync_error', operation: op, error: errMsg });
        }
      }

      this.notify({ type: 'sync_completed', pendingCount: 0 });
    } finally {
      this.isSyncing = false;
    }

    return {
      processed: synced + conflicts + failed,
      synced,
      conflicts,
      failed,
    };
  }

  public getOutbox(): SyncOutbox {
    return this.outbox;
  }
}
