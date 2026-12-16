/**
 * SGPC Ledger — minimized voice command audit trail.
 *
 * Telemetry stores intent ID, result status, engine class, latency and
 * minimized actor/branch identifiers. Raw spoken transcripts, personal email
 * addresses, and filter query strings are omitted by default.
 */

import { addDoc, collection, serverTimestamp, type Firestore } from 'firebase/firestore';

export const VOICE_AUDIT_COLLECTION = 'voice_command_audit';

export interface VoiceAuditEntry {
  uid: string;
  role: string;
  branchId: string | null;
  language: string;
  intentId: string | null;
  action: string | null;
  route: string | null;
  status: 'ready' | 'blocked' | 'unclear';
  sensitive: boolean;
  source: 'floating' | 'console' | 'wake';
  engineClass?: 'local' | 'ai_gateway' | 'denied';
  connectivity?: 'online' | 'offline';
  latencyMs?: number;
}

function stripRouteQuery(raw: string | null): string | null {
  if (!raw) return null;
  const pathOnly = raw.split('?')[0].trim();
  return pathOnly ? pathOnly.slice(0, 180) : null;
}

/** Pure minimized audit payload (no raw transcript, email, or query PII). */
export function voiceAuditPayload(entry: VoiceAuditEntry): Record<string, unknown> {
  return {
    uid: String(entry.uid || '').slice(0, 128),
    role: String(entry.role || '').slice(0, 60),
    branchId: entry.branchId ? String(entry.branchId).slice(0, 128) : null,
    language: String(entry.language || 'en').slice(0, 8),
    intentId: entry.intentId ? String(entry.intentId).slice(0, 60) : null,
    action: entry.action ? String(entry.action).slice(0, 30) : null,
    route: stripRouteQuery(entry.route),
    status: entry.status,
    sensitive: entry.sensitive === true,
    source: entry.source,
    engineClass: entry.engineClass || 'local',
    connectivity: entry.connectivity || 'online',
    latencyMs: typeof entry.latencyMs === 'number' && Number.isFinite(entry.latencyMs) ? Math.max(0, Math.round(entry.latencyMs)) : null,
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
