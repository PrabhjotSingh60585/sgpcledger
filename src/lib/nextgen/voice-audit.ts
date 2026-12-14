/**
 * SGPC Ledger — voice command audit trail.
 *
 * Every confirmed voice command is written to `voice_command_audit` so an
 * auditor can see who said what, which screen opened and when. The write is
 * best-effort: a logging failure never blocks the person using the app.
 */

import { addDoc, collection, serverTimestamp, type Firestore } from 'firebase/firestore';

export const VOICE_AUDIT_COLLECTION = 'voice_command_audit';

export interface VoiceAuditEntry {
  uid: string;
  email: string;
  role: string;
  branchId: string | null;
  transcript: string;
  language: string;
  intentId: string | null;
  action: string | null;
  href: string | null;
  status: 'ready' | 'blocked' | 'unclear';
  sensitive: boolean;
  source: 'floating' | 'console';
}

/** The exact document shape. Pure so a test can check it without Firestore. */
export function voiceAuditPayload(entry: VoiceAuditEntry): Record<string, unknown> {
  return {
    uid: String(entry.uid || '').slice(0, 128),
    email: String(entry.email || '').slice(0, 200),
    role: String(entry.role || '').slice(0, 60),
    branchId: entry.branchId ? String(entry.branchId).slice(0, 128) : null,
    transcript: String(entry.transcript || '').slice(0, 300),
    language: String(entry.language || 'en').slice(0, 8),
    intentId: entry.intentId ? String(entry.intentId).slice(0, 60) : null,
    action: entry.action ? String(entry.action).slice(0, 30) : null,
    href: entry.href ? String(entry.href).slice(0, 300) : null,
    status: entry.status,
    sensitive: entry.sensitive === true,
    source: entry.source,
    createdAt: serverTimestamp(),
  };
}

export async function logVoiceCommand(db: Firestore | null, entry: VoiceAuditEntry): Promise<boolean> {
  if (!db) return false;
  try {
    await addDoc(collection(db, VOICE_AUDIT_COLLECTION), voiceAuditPayload(entry));
    return true;
  } catch {
    return false;
  }
}
