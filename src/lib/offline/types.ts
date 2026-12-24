/**
 * SGPC Ledger 2.0 - Offline & Local-First Type Definitions
 */

export type SyncStatus =
  | 'draft'          // Saved locally as draft only
  | 'saved_local'    // Saved locally, not queued for sync
  | 'sync_pending'   // Enqueued in outbox, waiting for connection
  | 'in_flight'      // Currently synchronizing with server
  | 'synced'         // Confirmed and committed by server
  | 'conflict'       // Server version has diverged from client version
  | 'failed';        // Server rejected or unrecoverable error

export type SyncAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'submit_approval'
  | 'approve'
  | 'reject';

export interface SyncOperation<T = unknown> {
  id: string;                    // Unique Operation ID (UUIDv7 or UUIDv4)
  idempotencyKey: string;        // SHA-256 hash ensuring safe retries without double-execution
  branchId: string;              // Owning branch ID (for strict branch isolation)
  module: string;                // e.g. 'budget', 'bills', 'fees', 'salary', 'attendance'
  entityType: string;            // e.g. 'budget_document', 'fee_receipt', 'voucher'
  entityId: string;              // Target record identifier
  action: SyncAction;            // Target action
  schemaVersion: number;         // Schema version (e.g. 1)
  clientRev: number;             // Client revision counter for conflict detection
  serverRev?: number;            // Expected server revision
  payload: T;                    // Action payload
  encryptedEnvelope?: EncryptedPayloadEnvelope; // Optional E2EE payload
  clientTimestamp: string;       // ISO 8601 client creation timestamp
  status: 'pending' | 'in_flight' | 'synced' | 'conflict' | 'failed' | 'quarantined';
  retryCount: number;
  payloadHash?: string;
  workerId?: string;
  leaseExpiresAt?: string;
  quarantinedAt?: string;
  lastAttemptAt?: string;
  lastError?: string;
}

export interface EncryptedPayloadEnvelope {
  version: 1;
  algorithm: 'AES-GCM-256';
  iv: string;                    // Base64-encoded 96-bit initialization vector
  ciphertext: string;            // Base64-encoded encrypted payload
  tag: string;                   // Base64-encoded 128-bit authentication tag
  keyFingerprint: string;        // SHA-256 fingerprint of the key
  recipientKeyIds?: Record<string, string>; // Recipient user/role -> encrypted session key (for E2EE approvals)
}

export interface OfflineRecordMetadata {
  _syncStatus: SyncStatus;
  _clientRev: number;
  _serverRev?: number;
  _lastSavedLocally: string;
  _lastSyncedAt?: string;
  _hasConflict?: boolean;
  _conflictDetails?: {
    serverPayload?: unknown;
    clientPayload?: unknown;
    detectedAt: string;
    serverRev: number;
    clientRev: number;
  };
}

export type OfflineEntity<T> = T & {
  _offlineMeta: OfflineRecordMetadata;
};

export interface SyncConflictResolution<T = unknown> {
  resolution: 'keep_local' | 'accept_server' | 'merge';
  mergedPayload?: T;
  resolvedBy: string;
  resolvedAt: string;
}

