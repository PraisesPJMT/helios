import { useSyncExternalStore } from 'react';
import type { Item } from './list';
import { access, changeSaved as change } from './list-store';
import { newId } from './lists';
import { isItems } from './merge';
import { hash, planNotes, type Synced } from './note-sync';
import { imagesIn, type Note, type NoteImage, toFile, unsavedEdits } from './notes';
import { onSaved } from './saved';
import { createStore } from './store';
import type { ZipFile } from './zip';

// Chrome only, so not in TypeScript's own list.
type Mode = { mode: 'readwrite' };
type Directory = FileSystemDirectoryHandle & {
  queryPermission(mode: Mode): Promise<PermissionState>;
  requestPermission(mode: Mode): Promise<PermissionState>;
  values(): AsyncIterable<FileSystemHandle>;
};
declare global {
  interface Window {
    showDirectoryPicker?: (options: Mode & { id: string; startIn: 'documents' }) => Promise<FileSystemDirectoryHandle>;
  }
}

const changeSaved = <T>(key: string, how: (saved: T[] | undefined) => T[]) => change<T>(key, how, 'folder');

const READ_WRITE: Mode = { mode: 'readwrite' };

/** Firefox does not let a page write to a folder. */
export const canUseFolder = () => typeof window.showDirectoryPicker === 'function';

/** Known without opening the folder, so it can be shown at once. */
export const folderInfo = createStore('helios:folder', { name: '', files: 0, bytes: 0, askedAt: 0 });

/** none: not chosen. ask: chosen, but the browser wants to ask again. */
type Status = 'none' | 'ask' | 'ready' | 'failed';
interface FolderState {
  /** Undefined until it is known. */
  status?: Status;
  busy: boolean;
  /** Something changed that is not in the folder yet. */
  waiting: boolean;
}
let state: FolderState = { busy: false, waiting: false };
let folder: Directory | undefined;
const listeners = new Set<() => void>();
const set = (patch: Partial<FolderState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useFolder = () => useSyncExternalStore(subscribe, () => state);

// ---- What goes in it

/** Lists that are kept as JSON, and their file names. */
export const LISTS: Record<string, string> = {
  bookmarks: 'bookmarks', engines: 'search-engines', 'ai-links': 'ai-links', quotes: 'quotes',
  calendars: 'calendars', events: 'events', tasks: 'tasks', alarms: 'alarms', 'focus-log': 'focus-sessions',
};
/** These belong to this computer: where it is, its folder, how it syncs and the timer that is running. */
export const LOCAL = ['helios:place', 'helios:folder', 'helios:timer', 'helios:sync', 'helios:github'];
export const SETTINGS = 'settings.json';

export const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

export function readSettings(): Record<string, unknown> {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('helios:') && !LOCAL.includes(k)).sort();
  return Object.fromEntries(keys.map((k) => [k.slice('helios:'.length), JSON.parse(localStorage.getItem(k)!)]));
}
const settingsText = () => json(readSettings());

export function saveSetting(name: string, value: unknown) {
  const key = `helios:${name}`;
  if (LOCAL.includes(key) || typeof value !== 'object' || value === null) return;
  localStorage.setItem(key, JSON.stringify(value));
  // Other tabs hear about it by themselves. This one has to be told.
  dispatchEvent(new StorageEvent('storage', { key }));
}

async function jsonFiles(): Promise<{ path: string; data: string }[]> {
  const lists = await Promise.all(
    Object.entries(LISTS).map(async ([key, name]) => {
      const items = await access(key);
      return items && { path: `${name}.json`, data: json(items) };
    }),
  );
  return [...lists.filter((l) => l !== undefined), { path: SETTINGS, data: settingsText() }];
}

/** Everything a person made, for "Export everything". The same files as in the folder. */
export async function everything(): Promise<ZipFile[]> {
  const notes = (await access<Note>('notes')) ?? [];
  const images = (await access<NoteImage>('note-images')) ?? [];
  return [
    ...notes.map((note) => ({ path: `Helios/notes/${note.file}`, data: toFile(note) })),
    ...(await Promise.all(
      images.map(async ({ id, data }) => ({ path: `Helios/notes/images/${id}`, data: new Uint8Array(await data.arrayBuffer()) })),
    )),
    ...(await jsonFiles()).map((f) => ({ ...f, path: `Helios/${f.path}` })),
  ];
}

// ---- Reading and writing

async function write(dir: FileSystemDirectoryHandle, name: string, data: string | Blob): Promise<number> {
  const file = await dir.getFileHandle(name, { create: true });
  const out = await file.createWritable();
  await out.write(data);
  await out.close();
  return (await file.getFile()).lastModified;
}

const readText = async (dir: FileSystemDirectoryHandle, name: string): Promise<string | undefined> => {
  try {
    return await (await (await dir.getFileHandle(name)).getFile()).text();
  } catch (error) {
    if ((error as DOMException).name === 'NotFoundError') return undefined;
    throw error;
  }
};

const removeFile = (dir: FileSystemDirectoryHandle, name: string) =>
  dir.removeEntry(name).catch((error: DOMException) => {
    if (error.name !== 'NotFoundError') throw error;
  });

/** What was last in the folder. A new folder starts with an empty one. */
interface Index extends Item {
  notes: Synced[];
  json: Record<string, string>;
  images: string[];
}
const EMPTY: Index = { id: 'index', notes: [], json: {}, images: [] };
const readIndex = async (): Promise<Index> => (await access<Index>('folder-index'))?.[0] ?? EMPTY;
const saveIndex = (index: Index) => access<Index>('folder-index', () => [index]);

async function syncNotes(dir: Directory, index: Index): Promise<Pick<Index, 'notes' | 'images'> & { files: number; bytes: number }> {
  const notesDir = (await dir.getDirectoryHandle('notes', { create: true })) as Directory;
  const known = new Map(index.notes.map((s) => [s.file, s]));
  const disk = [];
  let bytes = 0;
  for await (const entry of notesDir.values()) {
    if (entry.kind !== 'file' || !/\.md$/i.test(entry.name)) continue;
    const file = await (entry as FileSystemFileHandle).getFile();
    bytes += file.size;
    const same = known.get(entry.name)?.modified === file.lastModified;
    disk.push({ file: entry.name, modified: file.lastModified, ...(!same && { text: await file.text() }) });
  }

  unsavedEdits.forEach((save) => save());
  const notes = (await access<Note>('notes')) ?? [];
  const plan = planNotes(notes, disk, index.notes, newId);
  const synced = [...plan.keep];

  for (const { note, was, synced: pair } of plan.update) {
    let done = false;
    await changeSaved<Note>('notes', (all = []) =>
      all.map((n) => {
        if (n.id !== note.id || hash(toFile(n)) !== was) return n;
        done = true;
        return note;
      }),
    );
    // Someone typed in it just now. The old pair stays, so the next round sees both changes.
    synced.push(done ? pair : { ...index.notes.find((s) => s.id === note.id)!, modified: 0 });
  }
  if (plan.add.length > 0) await changeSaved<Note>('notes', (all = []) => [...all, ...plan.add.map((a) => a.note)]);

  const writes = [...plan.write, ...plan.add.filter((a) => !a.synced).map((a) => ({ note: a.note, old: undefined }))];
  for (const { note, old } of writes) {
    const text = toFile(note);
    const modified = await write(notesDir, note.file, text);
    // The new file is safe before the old one goes.
    if (old && old.toLowerCase() !== note.file.toLowerCase()) await removeFile(notesDir, old);
    synced.push({ id: note.id, file: note.file, modified, fileHash: hash(text), noteHash: hash(text) });
    if (notes.find((n) => n.id === note.id)?.file !== note.file) {
      await changeSaved<Note>('notes', (all = []) => all.map((n) => (n.id === note.id ? { ...n, file: note.file } : n)));
    }
  }
  synced.push(...plan.add.flatMap((a) => a.synced ?? []));
  for (const file of plan.remove) await removeFile(notesDir, file);

  // Pictures go both ways, but are never changed or removed.
  const images = (await access<NoteImage>('note-images')) ?? [];
  const inFolder = new Set(index.images);
  const wanted = [...plan.add, ...plan.update].flatMap(({ note }) => imagesIn(note.body)).filter((id) => !images.some((i) => i.id === id));
  if (wanted.length > 0 || images.some((i) => !inFolder.has(i.id))) {
    const imagesDir = await notesDir.getDirectoryHandle('images', { create: true });
    for (const { id, data } of images) if (!inFolder.has(id)) await write(imagesDir, id, data);
    images.forEach((i) => inFolder.add(i.id));
    for (const id of new Set(wanted)) {
      const data = await imagesDir.getFileHandle(id).then((f) => f.getFile()).catch(() => undefined);
      if (!data) continue;
      await changeSaved<NoteImage>('note-images', (all = []) => (all.some((i) => i.id === id) ? all : [...all, { id, data }]));
      inFolder.add(id);
    }
  }
  return { notes: synced, images: [...inFolder], files: synced.length + inFolder.size, bytes };
}

async function writeJson(dir: Directory, index: Index) {
  const written = { ...index.json };
  let bytes = 0;
  for (const { path, data } of await jsonFiles()) {
    bytes += data.length;
    const print = hash(data);
    if (written[path] === print) continue;
    await write(dir, path, data);
    written[path] = print;
  }
  return { json: written, bytes };
}

/** One tab at a time, or two could write the same file at once. */
const alone = <T>(work: () => Promise<T>) => navigator.locks.request('helios-folder', work);

let again = false;
/** Brings the folder and Helios in line with each other. */
export async function syncFolder() {
  if (!folder || state.status === 'ask' || state.status === 'none') return;
  if (state.busy) {
    again = true;
    return;
  }
  const dir = folder;
  set({ busy: true, waiting: false });
  try {
    await alone(async () => {
      const index = await readIndex();
      const { files, bytes, ...notes } = await syncNotes(dir, index);
      // Saved in between, so a problem with the rest does not make every note look new.
      await saveIndex({ ...index, ...notes });
      const rest = await writeJson(dir, index);
      await saveIndex({ ...index, ...notes, json: rest.json });
      folderInfo.set({ name: dir.name, files: files + Object.keys(rest.json).length, bytes: bytes + rest.bytes });
    });
    set({ busy: false, status: 'ready' });
  } catch (error) {
    console.error(error);
    const allowed = await dir.queryPermission(READ_WRITE).catch(() => 'granted');
    set({ busy: false, status: allowed === 'granted' ? 'failed' : 'ask' });
  }
  if (again) {
    again = false;
    void syncFolder();
  }
}

// ---- Choosing it

/**
 * Brings back what a folder already holds, after moving to a new browser or clearing this one.
 * What is here already wins, and the folder's own file is put aside in "older".
 */
async function restore(dir: Directory, now: Date) {
  const putAside = async (name: string, text: string) => {
    const older = await dir.getDirectoryHandle('older', { create: true });
    const stamp = now.toISOString().slice(0, 19).replaceAll(':', '-');
    await write(older, name.replace('.json', ` ${stamp}.json`), text);
  };
  const parse = (text: string): unknown => {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  };

  for (const [key, name] of Object.entries(LISTS)) {
    const text = await readText(dir, `${name}.json`);
    if (text === undefined) continue;
    const found = parse(text);
    const here = await access(key);
    if (isItems(found) && (here === undefined || here.length === 0)) {
      await changeSaved(key, () => found);
    } else if (text !== json(here)) {
      await putAside(`${name}.json`, text);
    }
  }

  const text = await readText(dir, SETTINGS);
  const found = text === undefined ? undefined : parse(text);
  if (text === undefined) return;
  if (typeof found === 'object' && found !== null) {
    for (const [name, value] of Object.entries(found)) {
      if (localStorage.getItem(`helios:${name}`) === null) saveSetting(name, value);
    }
  }
  if (text !== settingsText()) await putAside(SETTINGS, text);
}

interface Saved extends Item {
  handle: FileSystemDirectoryHandle;
}

/** Lets the person choose a folder. False when they close the window without choosing. Call it straight from a click. */
export async function chooseFolder(): Promise<boolean> {
  let picked: Directory;
  try {
    picked = (await window.showDirectoryPicker!({ ...READ_WRITE, id: 'helios', startIn: 'documents' })) as Directory;
  } catch (error) {
    if ((error as DOMException).name === 'AbortError') return false;
    throw error;
  }
  const same = folder ? await folder.isSameEntry(picked).catch(() => false) : false;
  if (!same) {
    await alone(async () => {
      await restore(picked, new Date());
      await saveIndex(EMPTY);
      await access<Saved>('folder', () => [{ id: 'folder', handle: picked }]);
    });
  }
  folder = picked;
  folderInfo.set({ name: picked.name });
  set({ status: 'ready' });
  await syncFolder();
  return true;
}

/** Asks for the folder again after a restart. Call it straight from a click. */
export async function allowFolder(): Promise<boolean> {
  if (!folder || (await folder.requestPermission(READ_WRITE)) !== 'granted') return false;
  set({ status: 'ready' });
  await syncFolder();
  return true;
}

/** Goes back to the browser alone. The files stay where they are. */
export async function leaveFolder() {
  folder = undefined;
  await access('folder', () => []);
  folderInfo.set({ name: '', files: 0, bytes: 0 });
  set({ status: 'none' });
}

const WAIT = 1000;

/** Runs once in every tab: finds the folder again, and writes to it shortly after each change. */
export function watchFolder() {
  let timer: ReturnType<typeof setTimeout>;
  const soon = () => {
    clearTimeout(timer);
    if (state.status === 'ready' && !state.waiting) set({ waiting: true });
    timer = setTimeout(() => void syncFolder(), WAIT);
  };
  const look = () => {
    if (document.visibilityState === 'visible') soon();
  };
  void (async () => {
    folder = (await access<Saved>('folder'))?.[0]?.handle as Directory | undefined;
    if (!folder) return set({ status: 'none' });
    const allowed = await folder.queryPermission(READ_WRITE);
    set({ status: allowed === 'granted' ? 'ready' : 'ask' });
    soon();
  })().catch(() => set({ status: 'none' }));
  const stop = onSaved((key, by) => {
    if (by !== 'folder' && !LOCAL.includes(key)) soon();
  });
  // A file may have been changed in another app while this tab was hidden.
  document.addEventListener('visibilitychange', look);
  return () => {
    clearTimeout(timer);
    stop();
    document.removeEventListener('visibilitychange', look);
  };
}
