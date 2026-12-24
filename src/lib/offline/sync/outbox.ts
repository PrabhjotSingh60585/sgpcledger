/**
 * SGPC Ledger 2.0 - Durable Sync Outbox Queue
 * Guarantees crash-resilient persistence, deterministic idempotency,
 * concurrent worker lease safety, quarantine on retry exhaustion, and branch isolation.
 */

import { StorageAdapter, STORES, getStorageAdapter } from '../storage/adapter';
import { SyncOperation, SyncAction } from '../types';

export const MAX_OUTBOX_RETRIES = 5;

async function sha256(message: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(message);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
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

export class OutboxConflictError extends Error {
  code = 'OUTBOX_IDEMPOTENCY_CONFLICT';
  constructor(message: string) {
    super(message);
  }
}

export class SyncOutbox {
  private adapter: StorageAdapter;
  private static enqueueLocks = new Map<string, Promise<unknown>>();

  constructor(customAdapter?: StorageAdapter) {
    this.adapter = getStorageAdapter(customAdapter);
  }

  /**
   * Generates a deterministic idempotency key scoped by branch + module + entity + action + revision.
   */
  async generateIdempotencyKey(
    branchId: string,
    entityType: string,
    entityId: string,
    action: SyncAction,
    clientRev: number,
    module = 'default'
  ): Promise<string> {
    const raw = `${branchId}:${module}:${entityType}:${entityId}:${action}:rev_${clientRev}`;
    return sha256(raw);
  }

  /**
   * Atomically enqueues an operation into the durable outbox using O(1) deterministic key lookup
   * and per-key serialization to prevent concurrent duplicate enqueues.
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
    if (!String(params.branchId || '').trim()) {
      throw new Error('Outbox enqueue requires an explicit branchId.');
    }

    const idempotencyKey = await this.generateIdempotencyKey(
      params.branchId,
      params.entityType,
      params.entityId,
      params.action,
      params.clientRev,
      params.module
    );
    const payloadHash = await sha256(JSON.stringify(params.payload ?? null));

    const prevLock = SyncOutbox.enqueueLocks.get(idempotencyKey) || Promise.resolve();
    const run = prevLock.then(async (): Promise<SyncOperation<T>> => {
      // O(1) primary key lookup by idempotencyKey
      const directExisting = await this.adapter.get<SyncOperation<T>>(STORES.OUTBOX, idempotencyKey);
      if (directExisting) {
        if (directExisting.payloadHash && directExisting.payloadHash !== payloadHash) {
          throw new OutboxConflictError(
            `Outbox idempotency key ${idempotencyKey} already exists with a different payload.`
          );
        }
        return directExisting;
      }

      const op: SyncOperation<T> = {
        id: idempotencyKey,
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
        payloadHash,
        clientTimestamp: new Date().toISOString(),
        status: 'pending',
        retryCount: 0,
      };

      await this.adapter.set(STORES.OUTBOX, op.id, op);
      return op;
    });

    SyncOutbox.enqueueLocks.set(
      idempotencyKey,
      run.catch(() => undefined)
    );
    try {
      return await run;
    } finally {
      if (SyncOutbox.enqueueLocks.get(idempotencyKey) === run) {
        SyncOutbox.enqueueLocks.delete(idempotencyKey);
      }
    }
  }

  /**
   * Retrieves pending or expired-lease in-flight operations scoped to a branch.
   * Requires explicit branchId unless allowAllBranches is set for diagnostics.
   */
  async getPendingOperations(
    branchId?: string,
    options?: { allowAllBranches?: boolean }
  ): Promise<SyncOperation[]> {
    if (!branchId && !options?.allowAllBranches) {
      throw new Error('getPendingOperations requires a branchId unless allowAllBranches is explicitly enabled.');
    }
    const all = await this.adapter.getAll<SyncOperation>(STORES.OUTBOX);
    const nowMs = Date.now();
    return all
      .filter(op => {
        const isPending = op.status === 'pending';
        const isExpiredLease =
          op.status === 'in_flight' &&
          (!op.leaseExpiresAt || new Date(op.leaseExpiresAt).getTime() <= nowMs);
        const matchesBranch = branchId ? op.branchId === branchId : true;
        return (isPending || isExpiredLease) && matchesBranch;
      })
      .sort((a, b) => new Date(a.clientTimestamp).getTime() - new Date(b.clientTimestamp).getTime());
  }

  /**
   * Retrieves all operations in the outbox scoped to a branch (or all if explicitly allowed).
   */
  async getAllOperations(
    branchId?: string,
    options?: { allowAllBranches?: boolean }
  ): Promise<SyncOperation[]> {
    if (!branchId && !options?.allowAllBranches) {
      throw new Error('getAllOperations requires a branchId unless allowAllBranches is explicitly enabled.');
    }
    const all = await this.adapter.getAll<SyncOperation>(STORES.OUTBOX);
    if (!branchId) return all;
    return all.filter(op => op.branchId === branchId);
  }

  /**
   * Claims an operation with a worker lease so concurrent workers cannot double-execute.
   */
  async claimOperation(opId: string, workerId: string, leaseMs = 30000): Promise<SyncOperation | null> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return null;
    const now = Date.now();
    if (op.status === 'synced' || op.status === 'conflict' || op.status === 'quarantined') {
      return null;
    }
    if (op.status === 'in_flight' && op.leaseExpiresAt && new Date(op.leaseExpiresAt).getTime() > now && op.workerId !== workerId) {
      return null;
    }
    op.status = 'in_flight';
    op.workerId = workerId;
    op.leaseExpiresAt = new Date(now + leaseMs).toISOString();
    op.lastAttemptAt = new Date(now).toISOString();
    await this.adapter.set(STORES.OUTBOX, opId, op);
    return op;
  }

  async markInFlight(opId: string): Promise<void> {
    await this.claimOperation(opId, 'default_worker', 30000);
  }

  async markSynced(opId: string): Promise<void> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return;
    op.status = 'synced';
    op.workerId = undefined;
    op.leaseExpiresAt = undefined;
    op.lastAttemptAt = new Date().toISOString();
    await this.adapter.set(STORES.OUTBOX, opId, op);
  }

  async markConflict(opId: string, error: string): Promise<void> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return;
    op.status = 'conflict';
    op.workerId = undefined;
    op.leaseExpiresAt = undefined;
    op.lastError = error;
    op.lastAttemptAt = new Date().toISOString();
    await this.adapter.set(STORES.OUTBOX, opId, op);
  }

  async markFailed(opId: string, error: string): Promise<void> {
    const op = await this.adapter.get<SyncOperation>(STORES.OUTBOX, opId);
    if (!op) return;
    op.retryCount += 1;
    op.workerId = undefined;
    op.leaseExpiresAt = undefined;
    op.lastError = error;
    op.lastAttemptAt = new Date().toISOString();
    if (op.retryCount >= MAX_OUTBOX_RETRIES) {
      op.status = 'quarantined';
      op.quarantinedAt = op.lastAttemptAt;
    } else {
      op.status = 'failed';
    }
    await this.adapter.set(STORES.OUTBOX, opId, op);
  }

  /**
   * Prunes synced operations older than maxAgeMs. Quarantined/failed/conflict items are never pruned.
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
