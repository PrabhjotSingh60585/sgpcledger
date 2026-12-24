/**
 * SGPC Ledger Desktop 5.1 — Encrypted Local Vault (IndexedDB + AES-GCM 256)
 *
 * Security hardening (P0):
 *  - Eliminates predictable key derivation and unencrypted 'plain' Base64 fallback.
 *  - Fails closed whenever WebCrypto or OS/device key storage is unavailable.
 *  - In Electron Desktop, obtains a device-protected HMAC-derived AES-256 key via
 *    the validated `electronAPI.getLocalVaultKey` IPC backed by Chromium safeStorage.
 *  - Outside Electron (Web fallback), generates a non-extractable WebCrypto
 *    AES-GCM CryptoKey persisted inside the IndexedDB `vault_keys` object store.
 *  - Encrypts both `encrypted_snapshots` and `offline_drafts` bound to user + branch
 *    and supports full purge on logout, session revocation, or expiry.
 */

'use client';

export interface LocalDbRecord {
  key: string; // `${userId}:${branchId}:${namespace}`
  userId: string;
  branchId: string;
  namespace: string;
  updatedAt: string;
  expiresAt: string;
  iv: string; // Base64 AES-GCM 96-bit IV (never 'plain')
  ciphertext: string; // Base64 AES-GCM ciphertext
  recordCount: number;
  keySource: 'electron-safestorage' | 'webcrypto-nonextractable';
}

export interface OfflineDraftRecord {
  key: string; // `${userId}:${branchId}:${draftId}`
  draftId: string;
  userId: string;
  branchId: string;
  module: string;
  updatedAt: string;
  expiresAt: string;
  iv: string;
  ciphertext: string;
  keySource: 'electron-safestorage' | 'webcrypto-nonextractable';
}

interface StoredCryptoKeyEntry {
  scopeKey: string;
  key: CryptoKey;
  createdAt: string;
}

const DB_NAME = 'SGPC_Ledger_OS_5';
const DB_VERSION = 2;
const STORE_SNAPSHOTS = 'encrypted_snapshots';
const STORE_DRAFTS = 'offline_drafts';
const STORE_KEYSTORE = 'vault_keys';
const SESSION_TTL_MS = 72 * 60 * 60 * 1000; // 72-hour max offline session expiry

function normalizeScope(branchId: string, userId: string = 'active'): {
  cleanBranch: string;
  cleanUser: string;
  scopeKey: string;
} {
  const cleanBranch = String(branchId || '').trim();
  const cleanUser = String(userId || '').trim();
  if (!cleanBranch || !cleanUser) {
    throw new Error('Encrypted local vault requires both authenticated userId and branchId.');
  }
  return {
    cleanBranch,
    cleanUser,
    scopeKey: `${cleanUser}:${cleanBranch}`,
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function buildAad(scopeKey: string, recordId: string): Uint8Array {
  return new TextEncoder().encode(`SGPC-VAULT-5.1|${scopeKey}|${recordId}`);
}

export function openLocalDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_KEYSTORE)) {
        db.createObjectStore(STORE_KEYSTORE, { keyPath: 'scopeKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open encrypted IndexedDB vault.'));
  });
}

async function resolveProtectedAesKey(
  db: IDBDatabase,
  branchId: string,
  userId: string
): Promise<{ key: CryptoKey; keySource: 'electron-safestorage' | 'webcrypto-nonextractable' }> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('WebCrypto AES-GCM is unavailable; local vault failed closed.');
  }

  const { cleanBranch, cleanUser, scopeKey } = normalizeScope(branchId, userId);
  const electronApi = (window as any).electronAPI;

  // 1. Electron desktop runtime: enforce OS-backed safeStorage master key + HMAC scope
  if (electronApi?.isDesktop) {
    if (typeof electronApi.getLocalVaultKey !== 'function') {
      throw new Error('Desktop safeStorage vault IPC is unavailable; local vault failed closed.');
    }
    const ipcRes = await electronApi.getLocalVaultKey({
      branchId: cleanBranch,
      userId: cleanUser,
    });
    if (!ipcRes?.ok || !ipcRes?.keyBase64) {
      throw new Error(ipcRes?.error || 'OS-protected vault key unavailable; failing closed.');
    }
    const rawKeyBytes = base64ToBytes(String(ipcRes.keyBase64));
    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      rawKeyBytes.buffer as ArrayBuffer,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    return { key: cryptoKey, keySource: 'electron-safestorage' };
  }

  // 2. Non-Electron browser fallback: non-extractable random AES-256-GCM key stored in IndexedDB keystore
  const existing = await new Promise<StoredCryptoKeyEntry | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYSTORE, 'readonly');
    const req = tx.objectStore(STORE_KEYSTORE).get(scopeKey);
    req.onsuccess = () => resolve(req.result as StoredCryptoKeyEntry | undefined);
    req.onerror = () => reject(req.error);
  });

  if (existing?.key) {
    return { key: existing.key, keySource: 'webcrypto-nonextractable' };
  }

  const generatedKey = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable
    ['encrypt', 'decrypt']
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYSTORE, 'readwrite');
    tx.objectStore(STORE_KEYSTORE).put({
      scopeKey,
      key: generatedKey,
      createdAt: new Date().toISOString(),
    } satisfies StoredCryptoKeyEntry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return { key: generatedKey, keySource: 'webcrypto-nonextractable' };
}

async function encryptJsonPayload(
  key: CryptoKey,
  scopeKey: string,
  recordId: string,
  data: unknown
): Promise<{ ivB64: string; cipherB64: string }> {
  const plainBytes = new TextEncoder().encode(JSON.stringify(data));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: buildAad(scopeKey, recordId),
    },
    key,
    plainBytes
  );
  return {
    ivB64: bytesToBase64(iv),
    cipherB64: bytesToBase64(new Uint8Array(encrypted)),
  };
}

async function decryptJsonPayload<T>(
  key: CryptoKey,
  scopeKey: string,
  recordId: string,
  ivB64: string,
  cipherB64: string
): Promise<T> {
  if (!ivB64 || ivB64 === 'plain') {
    throw new Error('Legacy unencrypted vault record rejected by Desktop 5.1 security policy.');
  }
  const ivBytes = base64ToBytes(ivB64);
  const cipherBytes = base64ToBytes(cipherB64);
  const decrypted = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(ivBytes),
      additionalData: buildAad(scopeKey, recordId),
    },
    key,
    new Uint8Array(cipherBytes)
  );
  return JSON.parse(new TextDecoder().decode(new Uint8Array(decrypted))) as T;
}

export async function saveEncryptedLocalSnapshot(
  branchId: string,
  namespace: string,
  data: unknown,
  recordCount: number = 0,
  userId: string = 'active'
): Promise<{ ok: boolean; updatedAt: string }> {
  const { cleanBranch, cleanUser, scopeKey } = normalizeScope(branchId, userId);
  const db = await openLocalDatabase();
  const { key, keySource } = await resolveProtectedAesKey(db, cleanBranch, cleanUser);
  const keyStr = `${scopeKey}:${namespace}`;
  const { ivB64, cipherB64 } = await encryptJsonPayload(key, scopeKey, namespace, data);

  const updatedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  const record: LocalDbRecord = {
    key: keyStr,
    userId: cleanUser,
    branchId: cleanBranch,
    namespace,
    updatedAt,
    expiresAt,
    iv: ivB64,
    ciphertext: cipherB64,
    recordCount,
    keySource,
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
  namespace: string,
  userId: string = 'active'
): Promise<{ data: T | null; expired: boolean; updatedAt?: string }> {
  const { cleanBranch, cleanUser, scopeKey } = normalizeScope(branchId, userId);
  const db = await openLocalDatabase();
  const keyStr = `${scopeKey}:${namespace}`;
  const rec = await new Promise<LocalDbRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const req = tx.objectStore(STORE_SNAPSHOTS).get(keyStr);
    req.onsuccess = () => resolve(req.result as LocalDbRecord | undefined);
    req.onerror = () => reject(req.error);
  });

  if (!rec) return { data: null, expired: false };
  if (new Date(rec.expiresAt).getTime() < Date.now()) {
    await deleteRecordByKey(db, STORE_SNAPSHOTS, keyStr).catch(() => {});
    return { data: null, expired: true, updatedAt: rec.updatedAt };
  }

  const { key } = await resolveProtectedAesKey(db, cleanBranch, cleanUser);
  const parsed = await decryptJsonPayload<T>(key, scopeKey, namespace, rec.iv, rec.ciphertext);
  return { data: parsed, expired: false, updatedAt: rec.updatedAt };
}

export async function listEncryptedLocalSnapshots(
  branchId: string,
  userId?: string
): Promise<Array<Omit<LocalDbRecord, 'ciphertext'>>> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openLocalDatabase();
  const all = await new Promise<LocalDbRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
    req.onsuccess = () => resolve((req.result || []) as LocalDbRecord[]);
    req.onerror = () => reject(req.error);
  });
  const now = Date.now();
  return all
    .filter((r) => {
      if (r.branchId !== branchId) return false;
      if (userId && r.userId !== userId) return false;
      return new Date(r.expiresAt).getTime() >= now && r.iv !== 'plain';
    })
    .map(({ ciphertext: _omitted, ...meta }) => meta);
}

export async function saveEncryptedOfflineDraft(
  branchId: string,
  userId: string,
  module: string,
  draftId: string,
  draftPayload: unknown
): Promise<{ ok: boolean; updatedAt: string }> {
  const { cleanBranch, cleanUser, scopeKey } = normalizeScope(branchId, userId);
  const db = await openLocalDatabase();
  const { key, keySource } = await resolveProtectedAesKey(db, cleanBranch, cleanUser);
  const keyStr = `${scopeKey}:${draftId}`;
  const { ivB64, cipherB64 } = await encryptJsonPayload(key, scopeKey, draftId, draftPayload);
  const updatedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  const rec: OfflineDraftRecord = {
    key: keyStr,
    draftId,
    userId: cleanUser,
    branchId: cleanBranch,
    module,
    updatedAt,
    expiresAt,
    iv: ivB64,
    ciphertext: cipherB64,
    keySource,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return { ok: true, updatedAt };
}

export async function loadEncryptedOfflineDraft<T = unknown>(
  branchId: string,
  userId: string,
  draftId: string
): Promise<{ data: T | null; expired: boolean; updatedAt?: string }> {
  const { cleanBranch, cleanUser, scopeKey } = normalizeScope(branchId, userId);
  const db = await openLocalDatabase();
  const keyStr = `${scopeKey}:${draftId}`;
  const rec = await new Promise<OfflineDraftRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readonly');
    const req = tx.objectStore(STORE_DRAFTS).get(keyStr);
    req.onsuccess = () => resolve(req.result as OfflineDraftRecord | undefined);
    req.onerror = () => reject(req.error);
  });

  if (!rec) return { data: null, expired: false };
  if (new Date(rec.expiresAt).getTime() < Date.now()) {
    await deleteRecordByKey(db, STORE_DRAFTS, keyStr).catch(() => {});
    return { data: null, expired: true, updatedAt: rec.updatedAt };
  }

  const { key } = await resolveProtectedAesKey(db, cleanBranch, cleanUser);
  const parsed = await decryptJsonPayload<T>(key, scopeKey, draftId, rec.iv, rec.ciphertext);
  return { data: parsed, expired: false, updatedAt: rec.updatedAt };
}

export async function listEncryptedOfflineDrafts(
  branchId: string,
  userId: string
): Promise<Array<Omit<OfflineDraftRecord, 'ciphertext'>>> {
  if (typeof indexedDB === 'undefined') return [];
  const { cleanBranch, cleanUser } = normalizeScope(branchId, userId);
  const db = await openLocalDatabase();
  const all = await new Promise<OfflineDraftRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readonly');
    const req = tx.objectStore(STORE_DRAFTS).getAll();
    req.onsuccess = () => resolve((req.result || []) as OfflineDraftRecord[]);
    req.onerror = () => reject(req.error);
  });
  const now = Date.now();
  return all
    .filter(
      (r) =>
        r.branchId === cleanBranch &&
        r.userId === cleanUser &&
        new Date(r.expiresAt).getTime() >= now &&
        r.iv !== 'plain'
    )
    .map(({ ciphertext: _omitted, ...meta }) => meta);
}

export async function deleteEncryptedOfflineDraft(
  branchId: string,
  userId: string,
  draftId: string
): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const { scopeKey } = normalizeScope(branchId, userId);
  const db = await openLocalDatabase();
  await deleteRecordByKey(db, STORE_DRAFTS, `${scopeKey}:${draftId}`);
}

async function deleteRecordByKey(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Purges encrypted local snapshots, offline drafts, and scoped WebCrypto keys.
 * Called on explicit logout, inactivity timeout, or session/role revocation.
 */
export async function purgeOfflineVault(options: {
  branchId?: string;
  userId?: string;
  clearAll?: boolean;
} = {}): Promise<{ purgedSnapshots: number; purgedDrafts: number }> {
  if (typeof indexedDB === 'undefined') return { purgedSnapshots: 0, purgedDrafts: 0 };
  const db = await openLocalDatabase();

  if (options.clearAll || (!options.branchId && !options.userId)) {
    await Promise.all(
      [STORE_SNAPSHOTS, STORE_DRAFTS, STORE_KEYSTORE].map(
        (store) =>
          new Promise<void>((resolve, reject) => {
            const tx = db.transaction(store, 'readwrite');
            tx.objectStore(store).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          })
      )
    );
    return { purgedSnapshots: -1, purgedDrafts: -1 };
  }

  let purgedSnapshots = 0;
  let purgedDrafts = 0;

  const [snaps, drafts] = await Promise.all([
    new Promise<LocalDbRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
      req.onsuccess = () => resolve((req.result || []) as LocalDbRecord[]);
      req.onerror = () => reject(req.error);
    }),
    new Promise<OfflineDraftRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_DRAFTS, 'readonly');
      const req = tx.objectStore(STORE_DRAFTS).getAll();
      req.onsuccess = () => resolve((req.result || []) as OfflineDraftRecord[]);
      req.onerror = () => reject(req.error);
    }),
  ]);

  const matchesScope = (r: { branchId?: string; userId?: string }) => {
    if (options.branchId && r.branchId !== options.branchId) return false;
    if (options.userId && r.userId !== options.userId) return false;
    return true;
  };

  for (const s of snaps.filter(matchesScope)) {
    await deleteRecordByKey(db, STORE_SNAPSHOTS, s.key);
    purgedSnapshots++;
  }
  for (const d of drafts.filter(matchesScope)) {
    await deleteRecordByKey(db, STORE_DRAFTS, d.key);
    purgedDrafts++;
  }
  if (options.userId && options.branchId) {
    await deleteRecordByKey(db, STORE_KEYSTORE, `${options.userId}:${options.branchId}`).catch(() => {});
  }

  return { purgedSnapshots, purgedDrafts };
}
