const DB_NAME = 'xigai-quiz-offline-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const LS_PREFIX = 'xigai_quiz_v1_';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function storageGet<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb();
  if (db) {
    try {
      const value = await new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      });
      if (value !== undefined) {
        return value;
      }
    } catch {
      // fallback to localStorage
    }
  }

  try {
    const raw = localStorage.getItem(`${LS_PREFIX}${key}`);
    if (raw) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // ignore storage read error
  }
  return fallback;
}

export async function storageSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  let savedToIdb = false;

  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      savedToIdb = true;
    } catch {
      // fallback to localStorage below
    }
  }

  // Always mirror smaller keys or fallback when IDB unavailable
  if (!savedToIdb || key !== 'localPacks') {
    try {
      localStorage.setItem(`${LS_PREFIX}${key}`, JSON.stringify(value));
    } catch {
      // ignore localStorage quota overflow when IDB already persisted
    }
  }
}

export async function getStorageEngineLabel(): Promise<string> {
  const db = await openDb();
  return db ? 'IndexedDB（离线大容量存储）' : 'localStorage（离线兼容存储）';
}
