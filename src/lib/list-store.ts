import { useSyncExternalStore } from 'react';
import type { Item } from './list';
import { saved as announce, type SavedBy } from './saved';

type Change<T> = (items: T[]) => T[];

interface ListState<T> {
  /** Undefined until the list has been read. */
  items?: T[];
  /** The browser's storage could not be read or written. */
  failed: boolean;
}

let db: Promise<IDBDatabase> | undefined;

const openDb = () =>
  (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('helios', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('lists');
    request.onsuccess = () => {
      // Lets a newer version of Helios in another tab upgrade the database.
      request.result.onversionchange = () => {
        request.result.close();
        db = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    db = undefined;
    throw error;
  }));

/** Reads a list and, if there is a change, saves it in the same transaction. */
export async function access<T>(key: string, change?: (saved: T[] | undefined) => T[]): Promise<T[] | undefined> {
  const tx = (await openDb()).transaction('lists', change ? 'readwrite' : 'readonly');
  const store = tx.objectStore('lists');
  return new Promise((resolve, reject) => {
    let items: T[] | undefined;
    const request = store.get(key);
    request.onsuccess = () => {
      items = request.result;
      if (change) store.put((items = change(items)), key);
    };
    tx.oncomplete = () => resolve(items);
    tx.onabort = () => reject(tx.error);
  });
}

/** Changes a saved list from outside its store, and tells every tab to read it again. */
export async function changeSaved<T>(key: string, change: (saved: T[] | undefined) => T[], by: SavedBy) {
  await access<T>(key, change);
  const channel = new BroadcastChannel(`helios:${key}`);
  channel.postMessage(null);
  channel.close();
  announce(key, by);
}

/**
 * A list kept in IndexedDB. Changes show at once and are saved behind the scenes, on top of
 * whatever is stored at that moment, so two open tabs never overwrite each other's edits.
 */
export function createList<T extends Item>(key: string, defaults: T[]) {
  let state: ListState<T> = { failed: false };
  let channel: BroadcastChannel | undefined;
  let saving = false;
  const unsaved: Change<T>[] = [];
  const listeners = new Set<() => void>();

  const emit = (next: ListState<T>) => {
    state = next;
    listeners.forEach((l) => l());
  };

  const load = async () => {
    try {
      const items = await access<T>(key);
      if (unsaved.length === 0) emit({ items: items ?? defaults, failed: false });
    } catch {
      emit({ items: state.items ?? defaults, failed: true });
    }
  };

  const save = async () => {
    if (saving) return;
    saving = true;
    try {
      while (unsaved.length > 0) {
        const batch = [...unsaved];
        const items = await access<T>(key, (saved) => batch.reduce((all, change) => change(all), saved ?? defaults));
        unsaved.splice(0, batch.length);
        if (unsaved.length === 0) emit({ items, failed: false });
        channel?.postMessage(null);
        announce(key);
      }
    } catch {
      emit({ ...state, failed: true });
    } finally {
      saving = false;
    }
  };

  const update = (change: Change<T>) => {
    unsaved.push(change);
    emit({ ...state, items: change(state.items ?? defaults) });
    void save();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (!channel) {
      channel = new BroadcastChannel(`helios:${key}`);
      channel.onmessage = () => void load();
      void load();
    }
    return () => void listeners.delete(listener);
  };

  return {
    /** The items as they are now. Empty until the list has been read. */
    get: () => state.items ?? [],
    update,
    /** After a failure: saves what is waiting, or reads the list again. */
    retry: () => void (unsaved.length > 0 ? save() : load()),
    use: () => useSyncExternalStore(subscribe, () => state),
  };
}

export type List<T extends Item> = ReturnType<typeof createList<T>>;
