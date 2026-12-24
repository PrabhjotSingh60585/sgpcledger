/**
 * SGPC Ledger — Examination Centre 5.0 Offline & Cloud Sync Manager
 *
 * Provides branch-scoped local persistence for Textbooks, Question Bank,
 * Paper Drafts, Blueprints, and Marks Registers so teachers can work
 * offline on Desktop/Electron and synchronize securely when online.
 */

import type { BankQuestion5, ExaminationBlueprint5, TextbookDocument } from '@/lib/academics/examination-engine-5';

export type ExamOfflineEntityType =
  | 'question'
  | 'paper_draft'
  | 'mark_update'
  | 'blueprint'
  | 'textbook'
  | 'conduct_log';

export interface ExamOfflineOutboxItem {
  id: string;
  branchId: string;
  entityType: ExamOfflineEntityType;
  action: 'create' | 'update';
  collection: string;
  docId?: string;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export interface ExamOfflineSnapshot {
  branchId: string;
  updatedAt: string;
  textbooks: TextbookDocument[];
  questions: BankQuestion5[];
  paperDrafts: any[];
  blueprints: ExaminationBlueprint5[];
  marks: any[];
}

const SNAPSHOT_PREFIX = 'sgpc_exam5_snapshot_v1:';
const OUTBOX_PREFIX = 'sgpc_exam5_outbox_v1:';

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadExamOfflineSnapshot(branchId: string): ExamOfflineSnapshot | null {
  if (!branchId) return null;
  return safeReadJson<ExamOfflineSnapshot | null>(`${SNAPSHOT_PREFIX}${branchId}`, null);
}

export function saveExamOfflineSnapshot(snapshot: ExamOfflineSnapshot): boolean {
  if (!snapshot.branchId) return false;
  // Cap textbook page text size in localStorage cache so quota stays healthy
  const trimmedTextbooks = (snapshot.textbooks || []).slice(0, 40).map((tb) => ({
    ...tb,
    pages: (tb.pages || []).slice(0, 30).map((p) => ({
      ...p,
      text: String(p.text || '').slice(0, 6000),
    })),
  }));
  return safeWriteJson(`${SNAPSHOT_PREFIX}${snapshot.branchId}`, {
    ...snapshot,
    textbooks: trimmedTextbooks,
    updatedAt: new Date().toISOString(),
  });
}

export function getExamOutbox(branchId: string): ExamOfflineOutboxItem[] {
  if (!branchId) return [];
  return safeReadJson<ExamOfflineOutboxItem[]>(`${OUTBOX_PREFIX}${branchId}`, []);
}

export function enqueueExamOutbox(
  branchId: string,
  item: Omit<ExamOfflineOutboxItem, 'id' | 'createdAt' | 'attempts' | 'branchId'>
): ExamOfflineOutboxItem {
  const queue = getExamOutbox(branchId);
  const entry: ExamOfflineOutboxItem = {
    ...item,
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    branchId,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  queue.push(entry);
  safeWriteJson(`${OUTBOX_PREFIX}${branchId}`, queue);
  return entry;
}

export function removeExamOutboxItem(branchId: string, itemId: string): void {
  const queue = getExamOutbox(branchId).filter((q) => q.id !== itemId);
  safeWriteJson(`${OUTBOX_PREFIX}${branchId}`, queue);
}

export async function syncExamOutboxToFirestore(params: {
  branchId: string;
  db: any;
  addDocFn: (colRef: any, data: any) => Promise<any>;
  updateDocFn: (docRef: any, data: any) => Promise<any>;
  collectionFn: (db: any, name: string) => any;
  docFn: (db: any, name: string, id: string) => any;
  serverTimestampFn: () => any;
}): Promise<{ synced: number; failed: number; remaining: number }> {
  const queue = getExamOutbox(params.branchId);
  if (!queue.length || !params.db) {
    return { synced: 0, failed: 0, remaining: queue.length };
  }

  let synced = 0;
  let failed = 0;
  const remaining: ExamOfflineOutboxItem[] = [];

  for (const item of queue) {
    try {
      if (item.action === 'create') {
        await params.addDocFn(params.collectionFn(params.db, item.collection), {
          ...item.payload,
          branchId: params.branchId,
          syncedFromOffline: true,
          createdAt: params.serverTimestampFn(),
          updatedAt: params.serverTimestampFn(),
        });
        synced++;
      } else if (item.action === 'update' && item.docId) {
        await params.updateDocFn(params.docFn(params.db, item.collection, item.docId), {
          ...item.payload,
          syncedFromOffline: true,
          updatedAt: params.serverTimestampFn(),
        });
        synced++;
      } else {
        failed++;
      }
    } catch (err: unknown) {
      failed++;
      remaining.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: (err instanceof Error ? err.message : String(err)) || 'Sync error',
      });
    }
  }

  safeWriteJson(`${OUTBOX_PREFIX}${params.branchId}`, remaining);
  return { synced, failed, remaining: remaining.length };
}
