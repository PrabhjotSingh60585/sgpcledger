/**
 * SGPC Ledger Desktop 5.0 — Encrypted Local-First Database (IndexedDB + AES-GCM)
 *
 * Stores authorized offline snapshots, draft queues, and checkpoint metadata
 * encrypted at rest inside IndexedDB (`SGPC_Ledger_OS_5`) with session-expiry enforcement.
 * Never creates official posted journals or bypasses Firebase Auth / 2FA.
 */

export interface LocalDbRecord {
  key: string; // `${branchId}:${namespace}`
  branchId: string;
  namespace: string;
  iv: string;
  ciphertext: string;
  checksum: string;
  updatedAt: string;
  expiresAt: string;
  recordCount: number;
}

export interface LocalDraftQueueItem {
  id: string;
  branchId: string;
  module: string;
  action: 'create' | 'update';
  collection: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'pending_sync' | 'synced' | 'conflict';
}

const DB_NAME = 'SGPC_Ledger_OS_5';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'encrypted_snapshots';
const STORE_DRAFTS = 'offline_drafts';
const SESSION_TTL_MS = 72 * 60 * 60 * 1000; // 72-hour max offline session expiry

async function deriveAesKey(branchId: string): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  const material = `SGPC-DESKTOP-5.0-LOCAL-${branchId}-VAULT`;
  const encoded = new TextEncoder().encode(material);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return window.crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function openLocalDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this runtime.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local database.'));
  });
}

export async function saveEncryptedLocalSnapshot(
  branchId: string,
  namespace: string,
  data: unknown,
  recordCount = 0
): Promise<{ ok: boolean; updatedAt: string }> {
  const now = new Date();
  const updatedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const keyObj = await deriveAesKey(branchId);
  const db = await openLocalDatabase();

  const jsonStr = JSON.stringify(data);
  const plainBytes = new TextEncoder().encode(jsonStr);
  let ivB64 = 'plain';
  let cipherB64 = bytesToBase64(plainBytes);

  if (keyObj) {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyObj, plainBytes);
    ivB64 = bytesToBase64(iv);
    cipherB64 = bytesToBase64(new Uint8Array(encrypted));
  }

  const record: LocalDbRecord = {
    key: `${branchId}:${namespace}`,
    branchId,
    namespace,
    iv: ivB64,
    ciphertext: cipherB64,
    checksum: `${plainBytes.length}`,
    updatedAt,
    expiresAt,
    recordCount,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return { ok: true, updatedAt };
}

export async function loadEncryptedLocalSnapshot<T = unknown>(
  branchId: string,
  namespace: string
): Promise<{ data: T | null; expired: boolean; updatedAt?: string }> {
  const db = await openLocalDatabase();
  const rec = await new Promise<LocalDbRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const req = tx.objectStore(STORE_SNAPSHOTS).get(`${branchId}:${namespace}`);
    req.onsuccess = () => resolve(req.result as LocalDbRecord | undefined);
    req.onerror = () => reject(req.error);
  });

  if (!rec) return { data: null, expired: false };
  if (new Date(rec.expiresAt).getTime() < Date.now()) {
    return { data: null, expired: true, updatedAt: rec.updatedAt };
  }

  const cipherBytes = base64ToBytes(rec.ciphertext);
  let plainBytes = cipherBytes;
  if (rec.iv !== 'plain') {
    const keyObj = await deriveAesKey(branchId);
    if (!keyObj) return { data: null, expired: false };
    const ivBytes = base64ToBytes(rec.iv);
    const decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(ivBytes) },
      keyObj,
      new Uint8Array(cipherBytes)
    );
    plainBytes = new Uint8Array(decrypted);
  }
  const parsed = JSON.parse(new TextDecoder().decode(plainBytes)) as T;
  return { data: parsed, expired: false, updatedAt: rec.updatedAt };
}

export async function listEncryptedLocalSnapshots(branchId: string): Promise<Array<Omit<LocalDbRecord, 'ciphertext'>>> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openLocalDatabase();
  const all = await new Promise<LocalDbRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
    req.onsuccess = () => resolve((req.result || []) as LocalDbRecord[]);
    req.onerror = () => reject(req.error);
  });
  return all
    .filter((r) => r.branchId === branchId)
    .map(({ ciphertext: _omitted, ...meta }) => meta);
}
