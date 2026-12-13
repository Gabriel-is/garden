/** Persistence in IndexedDB. Only the sealed vault box (ciphertext) and non-secret settings are stored. */
import type { Box } from '../vault';

const DB = 'walled-garden';
const STORE = 'kv';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = d.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    d.close();
  }
}

export const loadVault = async (): Promise<Box | null> => ((await tx('readonly', (s) => s.get('vault'))) as Box | undefined) ?? null;
export const saveVault = async (box: Box): Promise<void> => void (await tx('readwrite', (s) => s.put(box, 'vault')));
export const eraseVault = async (): Promise<void> => void (await tx('readwrite', (s) => s.delete('vault')));

export interface Settings {
  /** Minutes of inactivity before the garden locks itself. */
  autoLockMinutes: number;
}
export const DEFAULT_SETTINGS: Settings = { autoLockMinutes: 5 };
export const AUTO_LOCK_CHOICES = [1, 2, 5, 10, 15, 30];

export async function loadSettings(): Promise<Settings> {
  const raw = (await tx('readonly', (s) => s.get('settings'))) as Partial<Settings> | undefined;
  const m = raw?.autoLockMinutes;
  return { autoLockMinutes: typeof m === 'number' && AUTO_LOCK_CHOICES.includes(m) ? m : DEFAULT_SETTINGS.autoLockMinutes };
}
export const saveSettings = async (st: Settings): Promise<void> => void (await tx('readwrite', (s) => s.put(st, 'settings')));

/** Ask the browser not to evict our storage. Losing the vault means losing seeds that aren't backed up. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
