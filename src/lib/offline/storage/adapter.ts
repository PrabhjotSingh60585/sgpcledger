/**
 * SGPC Ledger 2.0 - Storage Adapter Interface & Implementations
 * Supports IndexedDB (Web, Electron, Android Capacitor) and Memory (Node.js tests & SSR)
 */

export interface StorageAdapter {
  get<T>(storeName: string, key: string): Promise<T | null>;
  set<T>(storeName: string, key: string, value: T): Promise<void>;
  delete(storeName: string, key: string): Promise<void>;
  getAll<T>(storeName: string): Promise<T[]>;
  clear(storeName: string): Promise<void>;
}

export const STORES = {
  RECORDS: 'sgpc_records',
  OUTBOX: 'sgpc_outbox',
  METADATA: 'sgpc_metadata',
  KEYS: 'sgpc_keys',
} as const;

/**
 * In-Memory Storage Adapter for Node.js test suites & SSR environments
 */
export class MemoryStorageAdapter implements StorageAdapter {
  private stores: Map<string, Map<string, unknown>> = new Map();

  private getStore(storeName: string): Map<string, unknown> {
    if (!this.stores.has(storeName)) {
      this.stores.set(storeName, new Map());
    }
    return this.stores.get(storeName)!;
  }

  async get<T>(storeName: string, key: string): Promise<T | null> {
    const store = this.getStore(storeName);
    const item = store.get(key);
    if (item === undefined) return null;
    return JSON.parse(JSON.stringify(item)) as T;
  }

  async set<T>(storeName: string, key: string, value: T): Promise<void> {
    const store = this.getStore(storeName);
    store.set(key, JSON.parse(JSON.stringify(value)));
  }

  async delete(storeName: string, key: string): Promise<void> {
    const store = this.getStore(storeName);
    store.delete(key);
  }

  async getAll<T>(storeName: string): Promise<T[]> {
    const store = this.getStore(storeName);
    return Array.from(store.values()).map(item => JSON.parse(JSON.stringify(item)) as T);
  }

  async clear(storeName: string): Promise<void> {
    const store = this.getStore(storeName);
    store.clear();
  }
}

/**
 * IndexedDB Storage Adapter for production browsers, Electron and Android Capacitor
 */
export class IndexedDbAdapter implements StorageAdapter {
  private dbName: string;
  private version: number;
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(dbName = 'sgpc_ledger_offline_v2', version = 1) {
    this.dbName = dbName;
    this.version = version;
  }

  private getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        return reject(new Error('IndexedDB is not available in this environment.'));
      }

      const req = window.indexedDB.open(this.dbName, this.version);

      req.onupgradeneeded = () => {
        const db = req.result;
        for (const storeName of Object.values(STORES)) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName);
          }
        }
      };

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error);
      };
    });

    return this.dbPromise;
  }

  async get<T>(storeName: string, key: string): Promise<T | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async set<T>(storeName: string, key: string, value: T): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async delete(storeName: string, key: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  async clear(storeName: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
}

// Global Singleton instance
let defaultAdapter: StorageAdapter | null = null;

export function getStorageAdapter(customAdapter?: StorageAdapter): StorageAdapter {
  if (customAdapter) return customAdapter;
  if (defaultAdapter) return defaultAdapter;

  if (typeof window !== 'undefined' && window.indexedDB) {
    defaultAdapter = new IndexedDbAdapter();
  } else {
    defaultAdapter = new MemoryStorageAdapter();
  }
  return defaultAdapter;
}

export function resetDefaultStorageAdapter(): void {
  defaultAdapter = null;
}

