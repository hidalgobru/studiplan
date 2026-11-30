// Ligação com o Chrome/Edge: seletor de pasta, memória do acesso (IndexedDB) e trava de aba.
// Só a trava tem teste automático (o seletor não pode ser automatizado): ver a conferência manual no README.
import { FsaFolder } from '../storage/fsaFolder';
import type { PickedFolder, SessionEnv } from './session';

const DB_NAME = 'studiplan';
const STORE = 'handles';
const KEY = 'data-folder';
const MODE = { mode: 'readwrite' } as const;

class BrowserFolder implements PickedFolder {
  readonly folder: FsaFolder;
  constructor(readonly handle: FileSystemDirectoryHandle) {
    this.folder = new FsaFolder(handle);
  }
  async hasPermission(): Promise<boolean> {
    return (await this.handle.queryPermission(MODE)) === 'granted';
  }
  async requestPermission(): Promise<boolean> {
    return (await this.handle.requestPermission(MODE)) === 'granted';
  }
}

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** O handle da pasta pode ser guardado no IndexedDB (é a única coisa guardada no navegador). */
async function handleStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const open = indexedDB.open(DB_NAME, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  const db = await done(open);
  return db.transaction(STORE, mode).objectStore(STORE);
}

/** Segura a trava enquanto a aba viver; o navegador a solta sozinho quando ela fecha ou trava. */
export function acquireTabLock(): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request('studiplan', { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<void>(() => {}) : undefined;
      })
      // Sem a trava ainda há a conferência do arquivo antes de gravar; ficar parado em "Abrindo…" seria pior.
      .catch(() => resolve(true));
  });
}

export function browserEnv(): SessionEnv {
  return {
    supported: 'showDirectoryPicker' in window,
    acquireTabLock,
    async pickFolder() {
      try {
        return new BrowserFolder(await window.showDirectoryPicker(MODE));
      } catch (error) {
        if ((error as { name?: string }).name === 'AbortError') return null;
        throw error;
      }
    },
    remembered: {
      async load() {
        const handle = await done((await handleStore('readonly')).get(KEY));
        return handle ? new BrowserFolder(handle as FileSystemDirectoryHandle) : null;
      },
      async save(picked) {
        await done((await handleStore('readwrite')).put((picked as BrowserFolder).handle, KEY));
      },
    },
    now: () => new Date(),
  };
}
