import {
  addDoc,
  collection,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import type { AuditLogEntry } from '@/lib/types';

export type AuditEventInput = Omit<AuditLogEntry, 'id' | 'timestamp'>;

/**
 * Writes a best-effort audit event without blocking the caller's business flow.
 * The Firestore rules remain the authority for who may create or read events.
 */
export function logAuditEvent(db: Firestore | null | undefined, event: AuditEventInput): void {
  if (!db) return;

  void addDoc(collection(db, 'audit_logs'), {
    ...event,
    timestamp: serverTimestamp(),
  }).catch((error: unknown) => {
    console.warn('[Audit Log] Failed to record event:', error);
  });
}