/**
 * SGPC Ledger — Video Editor IndexedDB Local Media Store
 * Stores imported video, image, and audio Blobs locally in the browser
 * (hundreds of MB / GB capacity vs ~5 MB localStorage limit) so projects
 * reopen cleanly with real playable media after page reload — offline & free.
 */

const DB_NAME = 'sgpc_video_editor_db_v1';
const STORE_NAME = 'media_blobs';
const DB_VERSION = 1;

export const PROJECT_TIMELINE_PREFIX = 'sgpc_video_editor_project_';

export function getProjectStorageKey(projectId: string): string {
  return `${PROJECT_TIMELINE_PREFIX}${projectId}`;
}

function formatStorageError(err: unknown, fallback: string): Error {
  const name = err instanceof Error ? err.name : '';
  if (name === 'QuotaExceededError') {
    return new Error(
      'Browser storage is full (QuotaExceededError). Delete unused media or projects to free space.'
    );
  }
  return err instanceof Error ? err : new Error(fallback);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(formatStorageError(req.error, 'Failed to open IndexedDB.'));
  });
}

export interface StoredMediaEntry {
  key: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  savedAt: string;
}

export type StoredMediaSummary = Omit<StoredMediaEntry, 'blob'>;

export async function saveMediaBlob(key: string, file: File | Blob, name: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const entry: StoredMediaEntry = {
      key,
      blob: file,
      name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      savedAt: new Date().toISOString(),
    };
    store.put(entry);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(formatStorageError(tx.error, 'Failed to save media blob locally.'));
    };
    tx.onabort = () => {
      db.close();
      reject(formatStorageError(tx.error, 'Local media save was aborted (storage quota may be full).'));
    };
  });
}

export async function getMediaBlob(key: string): Promise<StoredMediaEntry | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as StoredMediaEntry) || null);
    };
    req.onerror = () => {
      db.close();
      reject(formatStorageError(req.error, 'Failed to read media blob.'));
    };
  });
}

export async function listMediaBlobs(): Promise<StoredMediaSummary[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (req.result as StoredMediaEntry[]) || [];
      const summaries: StoredMediaSummary[] = rows
        .map(({ key, name, type, size, savedAt }) => ({ key, name, type, size, savedAt }))
        .sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
      resolve(summaries);
    };
    req.onerror = () => {
      db.close();
      reject(formatStorageError(req.error, 'Failed to list local media library.'));
    };
  });
}

export async function deleteMediaBlob(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(formatStorageError(tx.error, 'Failed to delete media blob.'));
    };
  });
}

export async function deleteMediaBlobsByKeys(keys: string[]): Promise<number> {
  const unique = Array.from(new Set(keys.filter(Boolean)));
  if (unique.length === 0) return 0;
  let deleted = 0;
  for (const key of unique) {
    await deleteMediaBlob(key);
    deleted += 1;
  }
  return deleted;
}

export async function getLocalMediaUsageBytes(): Promise<number> {
  const est = await getLocalStorageEstimate();
  return est.usageBytes;
}

export async function getLocalStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
}> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: typeof est.usage === 'number' ? est.usage : 0,
        quotaBytes: typeof est.quota === 'number' ? est.quota : 0,
      };
    }
  } catch {
    // Storage estimate unavailable
  }
  return { usageBytes: 0, quotaBytes: 0 };
}
