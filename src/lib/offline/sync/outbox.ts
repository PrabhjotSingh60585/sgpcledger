/**
 * SGPC Ledger 2.0 - Durable Sync Outbox Queue
 * Guarantees crash-resilient persistence, deterministic idempotency, and branch isolation.
 */

import { StorageAdapter, STORES, getStorageAdapter } from '../storage/adapter';
import { SyncOperation, SyncAction } from '../types';

async function sha256(message: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(message);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback for simple hashing if subtle unavailable
  let hash = 0;
  for (let i = 0; i < message.length; i++) {
    hash = (hash << 5) - hash + message.charCodeAt(i);
    hash |= 0;
  }
  return `hash_${Math.abs(hash)}`;
}

export function generateUUID(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class SyncOutbox {
  private adapter: StorageAdapter;

  constructor(customAdapter?: StorageAdapter) {
    this.adapter = getStorageAdapter(customAdapter);
  }

  /**
   * Generates a deterministic idempotency key for safe retries without double-execution
   */
  async generateIdempotencyKey(
    branchId: string,
    entityType: string,
    entityId: string,
    action: SyncAction,
    clientRev: number
  ): Promise<string> {
    const raw = `${branchId}:${entityType}:${entityId}:${action}:rev_${clientRev}`;
    return sha256(raw);
  }

  /**
   * Enqueues an operation into the durable outbox.
   * If an operation with identical idempotencyKey already exists, returns existing operation.
   */
  async enqueue<T>(params: {
    branchId: string;
    module: string;
    entityType: string;
    entityId: string;
    action: SyncAction;
    schemaVersion?: number;
    clientRev: number;
    serverRev?: number;
    payload: T;
  }): Promise<SyncOperation<T>> {
    const idempotencyKey = await this.generateIdempotencyKey(
      params.branchId,
      params.entityType,
      params.entityId,
      params.action,
      params.clientRev
    );

    // Check for existing operation with the same idempotency key (deduplication)
    const allOps = await this.adapter.getAll<SyncOperation<T>>(STORES.OUTBOX);
    const existing = allOps.find(op => op.idempotencyKey === idempotencyKey);
    if (existing) {
      return existing;
    }

    const op: SyncOperation<T> = {
      id: generateUUID(),
      idempotencyKey,
      branchId: params.branchId,
      module: params.module,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      schemaVersion: params.schemaVersion || 1,
      clientRev: params.clientRev,
      serverRev: params.serverRev,
      payload: params.payload,
      clientTimestamp: new Date().toISOString(),
      status: 'pending',
      retryCount: 0,
    };

    await this.adapter.set(STORES.OUTBOX, op.id, op);
    return op;
  }

  /**
   * Retrieves pending or in-flight operations, optionally scoped to a branch
   */
  async getPendingOperations(branchId?: string): Promise<SyncOperation[]> {
    const all = await this.adapter.getAll<SyncOperation>(STORES.OUTBOX);
    return all
      .filter(op => {
        const matchesStatus = op.status === 'pending' || op.status === 'in_flight';
        const matchesBranch = branchId ? op.branchId === branchId : true;
        return matchesStatus && matchesBranch;
      })
      .sort((a, b) => new Date(a.clientTimestamp).getTime() - new Date(b.clientTimestamp).getTime());
  }

  /**
   * Retrieves all operations in the outbox (including synced and conflicts)
   */
  async getAllOperations(branchId?: string): Promise<SyncOperation[]> {
    const all = await this.adapter.getAll<SyncOperation>(STORES.OUTBOX);
    if (!branchId) return all;
    return all.filter(op => op.branchId === branchId);
  }

  async markInFlight(opId: string): Promise<void> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return;
    op.status = 'in_flight';
    op.lastAttemptAt = new Date().toISOString();
    await this.adapter.set(STORES.OUTBOX, opId, op);
  }

  async markSynced(opId: string): Promise<void> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return;
    op.status = 'synced';
    op.lastAttemptAt = new Date().toISOString();
    await this.adapter.set(STORES.OUTBOX, opId, op);
  }

  async markConflict(opId: string, error: string): Promise<void> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return;
    op.status = 'conflict';
    op.lastError = error;
    op.lastAttemptAt = new Date().toISOString();
    await this.adapter.set(STORES.OUTBOX, opId, op);
  }

  async markFailed(opId: string, error: string): Promise<void> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return;
    op.status = 'failed';
    op.retryCount += 1;
    op.lastError = error;
    op.lastAttemptAt = new Date().toISOString();
    await this.adapter.set(STORES.OUTBOX, opId, op);
  }

  /**
   * Prunes synced operations older than maxAgeMs
   */
  async pruneSynced(maxAgeMs = 7 * 24 * 60 * 60 * 1000): Promise<number> {
    const all = await this.adapter.getAll<SyncOperation>(STORES.OUTBOX);
    const now = Date.now();
    let prunedCount = 0;

    for (const op of all) {
      if (op.status === 'synced' && op.lastAttemptAt) {
        const age = now - new Date(op.lastAttemptAt).getTime();
        if (age > maxAgeMs) {
          await this.adapter.delete(STORES.OUTBOX, op.id);
          prunedCount++;
        }
      }
    }
    return prunedCount;
  }
}

