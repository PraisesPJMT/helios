import { useSyncExternalStore } from 'react';
import type { Item } from './list';
import { usesHelper } from './helper';
import { chooseWithHelper } from './helper-chooser';
import { access, changeSaved as change } from './list-store';
import { newId } from './lists';
import { isItems, merge, same } from './merge';
import { NativeDirectory, type NativeFile } from './native-folder';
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

/** Chrome has a folder window. Firefox does not let a page write to a folder, so it goes through the Helios helper. */
const hasPicker = () => typeof window.showDirectoryPicker === 'function';
export const canUseFolder = () => hasPicker() || usesHelper();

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
/** The folder reached through the helper, which can say where it is and open it. */
export const helperFolder = () => (folder instanceof NativeDirectory ? folder : undefined);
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
  calendars: 'calendars', events: 'events', tasks: 'tasks', alarms: 'alarms', 'focus-log': 'focus-sessions', ideas: 'ideas', snippets: 'snippets',
};
/** These belong to this computer: where it is, its folder, how it syncs and the timer that is running. */
export const LOCAL = ['helios:place', 'helios:first-run', 'helios:folder', 'helios:timer', 'helios:sync', 'helios:github', 'helios:drive', 'helios:switched', 'helios:hidden', 'helios:daily-photo'];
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

const removeFile = (dir: FileSystemDirectoryHandle, name: string) =>
  dir.removeEntry(name).catch((error: DOMException) => {
    if (error.name !== 'NotFoundError') throw error;
  });

/** What was last in the folder. A new folder starts with an empty one. */
interface Index extends Item {
  notes: Synced[];
  /** Older versions kept a fingerprint of each file. */
  json: Record<string, Written | string>;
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
  // Ideas boards keep their pictures here too.
  const onBoards = ((await access<{ image?: string }>('ideas')) ?? []).flatMap((i) => i.image ?? []);
  const wanted = [...[...plan.add, ...plan.update].flatMap(({ note }) => imagesIn(note.body)), ...onBoards].filter((id) => !images.some((i) => i.id === id));
  if (wanted.length > 0 || images.some((i) => !inFolder.has(i.id))) {
    const imagesDir = await notesDir.getDirectoryHandle('images', { create: true });
    for (const { id, data } of images) if (!inFolder.has(id)) await write(imagesDir, id, data);
    images.forEach((i) => inFolder.add(i.id));
    for (const id of new Set(wanted)) {
      const file: Blob | NativeFile | undefined = await imagesDir.getFileHandle(id).then((f) => f.getFile()).catch(() => undefined);
      if (!file) continue;
      // Through the helper, a file is read only when asked; a picture is kept whole.
      const data = file instanceof Blob ? file : new Blob([await file.arrayBuffer()], { type: file.type });
      await changeSaved<NoteImage>('note-images', (all = []) => (all.some((i) => i.id === id) ? all : [...all, { id, data }]));
      inFolder.add(id);
    }
  }
  return { notes: synced, images: [...inFolder], files: synced.length + inFolder.size, bytes };
}

interface Written {
  /** The file's own time, so an unchanged file is not read again. */
  modified: number;
  /** What the file held: the starting point when both sides changed. */
  value: unknown;
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** A copy of the folder's file in "older", before Helios writes over something it could not read or join. */
async function putAside(dir: FileSystemDirectoryHandle, name: string, text: string) {
  const older = await dir.getDirectoryHandle('older', { create: true });
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
  await write(older, name.replace('.json', ` ${stamp}.json`), text);
}

/** Joins what the folder holds with what is here. Returns what is here afterwards. */
async function mergeHere(key: string, base: unknown, theirs: unknown): Promise<unknown> {
  if (key) {
    const mine = await access(key);
    const joined = merge(base, mine, theirs) as Item[];
    // Looked at first, so nothing is written when nothing changes.
    if (!same(joined, mine)) await changeSaved(key, (now) => merge(base, now, theirs) as Item[]);
    return access(key);
  }
  const mine = readSettings();
  const joined = merge(base, mine, theirs) as Record<string, unknown>;
  for (const [name, value] of Object.entries(joined)) if (!same(value, mine[name])) saveSetting(name, value);
  return readSettings();
}

/**
 * Lists and settings go both ways, as notes do. A change on either side is kept, item by item and
 * field by field; when both changed the same field, this browser wins.
 */
async function syncJson(dir: Directory, index: Index) {
  const written: Record<string, Written> = {};
  let bytes = 0;
  const files = [...Object.entries(LISTS).map(([key, name]) => ({ key, path: `${name}.json` })), { key: '', path: SETTINGS }];
  for (const { key, path } of files) {
    const before = index.json[path];
    const handle = await dir.getFileHandle(path).catch(() => undefined);
    const file = await handle?.getFile();
    let here: unknown = key ? await access(key) : readSettings();
    let base = typeof before === 'object' ? before.value : undefined;
    /** The folder's copy, when it was read this round and could be used. */
    let read: Written | undefined;
    if (file && file.lastModified !== (typeof before === 'object' ? before.modified : -1)) {
      const text = await file.text();
      const theirs = parse(text);
      // Written by an older Helios, which kept only a fingerprint.
      if (typeof before === 'string' && hash(text) === before) base = theirs;
      const fine = key ? isItems(theirs) : typeof theirs === 'object' && theirs !== null && !Array.isArray(theirs);
      if (!fine) {
        // Broken by hand: kept aside, and written again from here.
        await putAside(dir, path, text);
      } else {
        here = await mergeHere(key, base, theirs);
        read = { modified: file.lastModified, value: theirs };
        // The first time, nothing says what either side removed, so the folder's own copy is kept too.
        if (base === undefined && !same(theirs, here)) await putAside(dir, path, text);
      }
    }
    if (here === undefined) {
      if (before !== undefined && typeof before === 'object') written[path] = before;
      continue;
    }
    const data = json(here);
    bytes += data.length;
    // Not written again when it already says the same, or two browsers would take turns forever.
    const there = read ?? (typeof before === 'object' && file?.lastModified === before.modified ? before : undefined);
    written[path] = there && same(there.value, here) ? there : { modified: await write(dir, path, data), value: here };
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
      const rest = await syncJson(dir, index);
      await saveIndex({ ...index, ...notes, json: rest.json });
      folderInfo.set({ name: nameOf(dir), files: files + Object.keys(rest.json).length, bytes: bytes + rest.bytes });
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

interface Saved extends Item {
  /** Chrome's own handle. */
  handle?: FileSystemDirectoryHandle;
  /** Firefox: the folder's whole path, for the helper. */
  path?: string;
}

const fromSaved = (saved?: Saved): Directory | undefined =>
  saved?.path ? (new NativeDirectory(saved.path) as unknown as Directory) : (saved?.handle as Directory | undefined);
const nameOf = (dir: Directory) => (dir instanceof NativeDirectory ? dir.root : dir.name);

/**
 * Lets the person choose a folder. False when they close the window without choosing. Call it straight from a click.
 * With `inside`, a folder of that name is made in the one chosen, unless the chosen one already has that name.
 */
export async function chooseFolder(inside?: string): Promise<boolean> {
  if (!hasPicker()) return usesHelper() ? chooseWithHelper(inside) : false;
  let picked: Directory;
  try {
    picked = (await window.showDirectoryPicker!({ ...READ_WRITE, id: 'helios', startIn: 'documents' })) as Directory;
  } catch (error) {
    if ((error as DOMException).name === 'AbortError') return false;
    throw error;
  }
  if (inside && picked.name !== inside) picked = (await picked.getDirectoryHandle(inside, { create: true })) as Directory;
  await adopt(picked, { id: 'folder', handle: picked });
  return true;
}

/** Firefox: uses the folder at this whole path through the helper, and makes it if it is not there. */
export async function adoptHelperFolder(path: string) {
  const picked = new NativeDirectory(path);
  await picked.ensure();
  await adopt(picked as unknown as Directory, { id: 'folder', path });
}

async function adopt(picked: Directory, saved: Saved) {
  const same = folder ? await folder.isSameEntry(picked).catch(() => false) : false;
  if (!same) {
    await alone(async () => {
      // A new folder starts from nothing: the first round joins what it holds with what is here.
      await saveIndex(EMPTY);
      await access<Saved>('folder', () => [saved]);
    });
  }
  folder = picked;
  folderInfo.set({ name: nameOf(picked) });
  set({ status: 'ready' });
  await syncFolder();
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
    folder = fromSaved((await access<Saved>('folder'))?.[0]);
    if (!folder) return set({ status: 'none' });
    const allowed = await folder.queryPermission(READ_WRITE);
    set({ status: allowed === 'granted' ? 'ready' : 'ask' });
    soon();
  })().catch(() => set({ status: 'none' }));
  const stop = onSaved((key, by) => {
    if (by !== 'folder' && !LOCAL.includes(key)) soon();
  });
  // A file may have been changed in another app or browser while this tab was hidden or in the background.
  document.addEventListener('visibilitychange', look);
  window.addEventListener('focus', soon);
  return () => {
    clearTimeout(timer);
    stop();
    document.removeEventListener('visibilitychange', look);
    window.removeEventListener('focus', soon);
  };
}
