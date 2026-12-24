/**
 * SGPC Ledger – Cloudflare D1 Optional Reporting Replica for Tally
 *
 * Stores reporting copies of historical vouchers, ledger entries, and analytical
 * summaries in Cloudflare D1 without replacing Firebase authoritative records.
 * Never exposes Cloudflare credentials to client-side, desktop, or Android bundles.
 */

import type { ImportedTallyVoucherRecord } from './tally-integration-v3';

export interface D1SyncStatus {
  configured: boolean;
  mode: 'd1_active' | 'firebase_fallback';
  branchId: string;
  financialYear: string;
  lastSyncedAt?: string;
  syncedVouchersCount: number;
  syncedEntriesCount: number;
  syncVersion: number;
}

export interface D1SyncPayload {
  branchId: string;
  financialYear: string;
  batchId: string;
  vouchers: ImportedTallyVoucherRecord[];
}

export interface D1SyncResult {
  success: boolean;
  mode: 'd1_active' | 'firebase_fallback';
  insertedVouchers: number;
  skippedDuplicates: number;
  message: string;
}

/**
 * Client-safe helper that requests incremental D1 sync via the server API.
 * Falls back gracefully to local/Firebase reporting if D1 is not configured.
 */
export async function syncTallyVouchersToD1(payload: D1SyncPayload): Promise<D1SyncResult> {
  try {
    const res = await fetch('/api/accounting/d1-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        success: false,
        mode: 'firebase_fallback',
        insertedVouchers: 0,
        skippedDuplicates: 0,
        message: `D1 sync endpoint returned ${res.status}; using Firebase reporting fallback.`,
      };
    }
    return (await res.json()) as D1SyncResult;
  } catch {
    return {
      success: false,
      mode: 'firebase_fallback',
      insertedVouchers: 0,
      skippedDuplicates: 0,
      message: 'D1 sync unavailable; continuing with Firebase authoritative records.',
    };
  }
}
