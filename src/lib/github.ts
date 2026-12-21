import { useSyncExternalStore } from 'react';
import { decrypt, encrypt, type Keys, type Lock, newLock, openLock, secretName } from './encrypt';
import { json, LISTS, LOCAL, readSettings, saveSetting, SETTINGS } from './folder';
import { type Change, commit, GitHubError, type Head, readBlob, readHead, type Reason, type Repo, signOut } from './github-api';
import type { Item } from './list';
import { access, changeSaved as change, createList } from './list-store';
import { newId } from './lists';
import { isItems, merge, same } from './merge';
import { hash } from './note-sync';
import { type Note, type NoteImage, toFile, unsavedEdits } from './notes';
import { type Base, baseOf, type Conflict, copyOf, type Named, noteFrom, type OnConflict, planPull, planPush } from './remote-notes';
import { onSaved } from './saved';
import { createStore } from './store';
import type { Task } from './tasks';

export const WHEN = { change: 'After each change', hourly: 'Hourly', manual: 'Manually' };
export const ON_CONFLICT: Record<OnConflict, string> = { ask: 'Ask me', newest: 'Keep newest', both: 'Keep both' };

export const syncOptions = createStore('helios:sync', {
  notes: true, tasks: true, calendar: true, alarms: true, links: true,
  /** Starts off, so each computer can look its own way. */
  look: false,
  when: 'change' as keyof typeof WHEN,
  both: 'ask' as OnConflict,
});
type Group = 'notes' | 'tasks' | 'calendar' | 'alarms' | 'links' | 'look';

const GROUPS: Record<string, Group> = {
  bookmarks: 'links', engines: 'links', 'ai-links': 'links', quotes: 'links',
  calendars: 'calendar', events: 'calendar', tasks: 'tasks', alarms: 'alarms', 'focus-log': 'alarms',
};

/** locked: the files are encrypted and the passphrase has not been given here. */
export type Problem = '' | Exclude<Reason, 'moved'> | 'locked';

/** What to show about it. Known without asking GitHub. An empty repo means it is not connected. */
export const gitHubInfo = createStore('helios:github', {
  login: '', repo: '', branch: '', encrypted: false, files: 0, synced: 0, committed: 0,
  problem: '' as Problem,
  /** Changes that are not on GitHub yet, counted when it could not be reached. */
  waiting: 0,
});

export const conflictList = createList<Conflict>('sync-conflicts', []);

interface SyncState {
  busy: boolean;
  /** Something changed that is not on GitHub yet. */
  waiting: boolean;
  done: number;
  total: number;
}
let state: SyncState = { busy: false, waiting: false, done: 0, total: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSync = () => useSyncExternalStore(subscribe, () => state);
const step = (files = 1) => set({ done: state.done + files });

const changeSaved = <T>(key: string, how: (saved: T[] | undefined) => T[]) => change<T>(key, how, 'github');

// ---- What was last the same on both sides

interface Index extends Item {
  head?: Head;
  /** The real names of encrypted files. */
  real: Record<string, string>;
  notes: Base[];
  names: Named[];
  namesSha?: string;
  json: Record<string, { sha: string; value: unknown }>;
  /** Pictures that are on GitHub. */
  images: string[];
}
const EMPTY: Index = { id: 'index', real: {}, notes: [], names: [], json: {}, images: [] };
const readIndex = async (): Promise<Index> => (await access<Index>('github-index'))?.[0] ?? EMPTY;
const saveIndex = (index: Index) => access<Index>('github-index', () => [index]);

interface SavedKeys extends Item, Keys {}
const readKeys = async (): Promise<Keys | undefined> => (await access<SavedKeys>('github-keys'))?.[0];
const saveKeys = (keys?: Keys) => access<SavedKeys>('github-keys', () => (keys ? [{ id: 'keys', data: keys.data, names: keys.names }] : []));

/** One tab at a time. */
const alone = <T>(work: () => Promise<T>) => navigator.locks.request('helios-github', work);

// ---- Files on GitHub, encrypted or not

const LOCK = 'encryption.json';
const HIDDEN = 'encrypted/';
const NAMES = 'notes-index.json';
const NOTE = /^notes\/([^/]+\.md)$/i;
const IMAGE = /^notes\/images\/([^/]+)$/;

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const parse = (bytes: Uint8Array): unknown => {
  try {
    return JSON.parse(decode(bytes));
  } catch {
    return undefined;
  }
};

/** A few at a time: quick, without looking like an attack. */
async function each<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}

/** The files by their real names, however they are stored. */
async function openFiles(repo: Repo, head: Head, keys: Keys | undefined, real: Record<string, string>) {
  const files = new Map<string, { sha: string; at: string }>();
  const texts = new Map<string, Uint8Array<ArrayBuffer>>();
  const names: Record<string, string> = {};
  if (!keys) {
    for (const [at, sha] of Object.entries(head.files)) files.set(at, { sha, at });
  } else {
    const hidden = Object.entries(head.files).filter(([at]) => at.startsWith(HIDDEN));
    await each(hidden, async ([at, sha]) => {
      let path = real[at];
      if (path === undefined) {
        const file = await decrypt(keys, decode(await readBlob(repo, sha)));
        path = file.path;
        texts.set(path, file.content);
      }
      names[at] = path;
      files.set(path, { sha, at });
    });
  }
  const read = async (path: string) => {
    const bytes = texts.get(path) ?? (await readBlob(repo, files.get(path)!.sha));
    return keys && !texts.has(path) ? (await decrypt(keys, decode(bytes))).content : bytes;
  };
  return { files, read, names };
}

/** Turns changes to real files into changes to what is stored. */
async function hide(keys: Keys | undefined, changes: Change[], real: Record<string, string>): Promise<Change[]> {
  if (!keys) return changes;
  const hidden: Change[] = [];
  for (const { path, content } of changes) {
    const at = HIDDEN + (await secretName(keys, path));
    if (content !== null) real[at] = path;
    hidden.push({ path: at, content: content === null ? null : await encrypt(keys, path, typeof content === 'string' ? new TextEncoder().encode(content) : content) });
  }
  return hidden;
}

// ---- Bringing both sides in line

const JSON_FILES = [...Object.entries(LISTS).map(([key, name]) => ({ key, path: `${name}.json`, group: GROUPS[key]! })), { key: '', path: SETTINGS, group: 'look' as Group }];
const wanted = () => {
  const options = syncOptions.get();
  return { notes: options.notes, json: JSON_FILES.filter((f) => options[f.group]) };
};

const readLocal = async (key: string) => (key ? await access(key) : readSettings());

/** Joins what GitHub has with what is here. */
async function mergeLocal(key: string, base: unknown, theirs: unknown) {
  if (key) {
    const mine = await access(key);
    // Looked at first, so nothing is written when nothing changes.
    if (isItems(theirs) && !same(merge(base, mine, theirs), mine)) await changeSaved(key, (now) => merge(base, now, theirs) as Item[]);
    return;
  }
  const mine = readSettings();
  const joined = merge(base, mine, theirs) as Record<string, unknown>;
  for (const [name, value] of Object.entries(joined)) if (!same(value, mine[name])) saveSetting(name, value);
}

type Files = Awaited<ReturnType<typeof openFiles>>;

/** Takes over what changed on GitHub. What it returns is true even if nothing is sent afterwards. */
async function pull(index: Index, { files, read, names }: Files, head: Head): Promise<{ index: Index; hold: Set<string> }> {
  const want = wanted();
  const next: Index = { ...index, head, real: names, json: { ...index.json } };
  const hold = new Set<string>();

  const changed = want.json.filter(({ path }) => files.has(path) && files.get(path)!.sha !== index.json[path]?.sha);
  const inRepo = [...files.keys()].flatMap((path) => NOTE.exec(path)?.[1] ?? []);
  const known = new Set(index.notes.map((b) => `${b.file} ${b.sha}`));
  const newNotes = want.notes ? inRepo.filter((file) => !known.has(`${file} ${files.get(`notes/${file}`)!.sha}`)) : [];
  const pictures = want.notes ? [...files.keys()].flatMap((path) => IMAGE.exec(path)?.[1] ?? []) : [];
  const here = new Set(want.notes ? ((await access<NoteImage>('note-images')) ?? []).map((i) => i.id) : []);
  const newPictures = pictures.filter((id) => !here.has(id));
  set({ total: state.total + changed.length + newNotes.length + newPictures.length });

  await each(changed, async ({ key, path }) => {
    const theirs = parse(await read(path));
    const base = index.json[path]?.value;
    // A file that was broken by hand changes nothing here, and is written again.
    const fine = key ? isItems(theirs) : typeof theirs === 'object' && theirs !== null;
    if (fine) await mergeLocal(key, base, theirs);
    next.json[path] = { sha: files.get(path)!.sha, value: fine ? theirs : undefined };
    step();
  });
  for (const { path } of want.json) if (!files.has(path)) delete next.json[path];
  if (!want.notes) return { index: next, hold };

  // Pictures first, so a new note can show them at once. They are never changed or removed.
  await each(newPictures, async (id) => {
    const type = { svg: 'image/svg+xml', jpg: 'image/jpeg' }[id.split('.').at(-1)!] ?? `image/${id.split('.').at(-1)}`;
    const data = new Blob([await read(`notes/images/${id}`)], { type });
    await changeSaved<NoteImage>('note-images', (all = []) => (all.some((i) => i.id === id) ? all : [...all, { id, data }]));
    step();
  });
  next.images = pictures;

  const namesSha = files.get(NAMES)?.sha;
  if (namesSha !== index.namesSha) {
    const found = namesSha ? parse(await read(NAMES)) : [];
    next.names = isItems(found) ? (found as Named[]) : [];
    next.namesSha = namesSha;
  }
  const texts = new Map<string, string>();
  await each(newNotes, async (file) => {
    texts.set(file, decode(await read(`notes/${file}`)));
    step();
  });

  unsavedEdits.forEach((save) => save());
  const notes = (await access<Note>('notes')) ?? [];
  const remote = inRepo.map((file) => ({ file, sha: files.get(`notes/${file}`)!.sha, text: texts.get(file) }));
  const plan = planPull(notes, remote, next.names, index.notes, syncOptions.get().both, newId, Date.now());
  const base = new Map(plan.base.map((b) => [b.id, b]));
  // Someone typed in it just now. The old base stays, so the next round sees both changes.
  const later = (id: string) => {
    hold.add(id);
    const old = index.notes.find((b) => b.id === id);
    if (old) base.set(id, old);
    else base.delete(id);
  };

  const adopted = new Map(plan.adopt.map((a) => [a.from, a.to]));
  if (plan.add.length + plan.update.length + plan.remove.length + adopted.size > 0) {
    await changeSaved<Note>('notes', (all = []) => {
      const was = new Map([...plan.update.map((u) => [u.note.id, u.was] as const), ...plan.remove.map((r) => [r.id, r.was] as const)]);
      const updates = new Map(plan.update.map((u) => [u.note.id, u.note]));
      const kept = all.flatMap((n) => {
        if (!was.has(n.id)) return adopted.has(n.id) ? { ...n, id: adopted.get(n.id)! } : n;
        if (hash(toFile(n)) !== was.get(n.id)) {
          later(n.id);
          return n;
        }
        return updates.get(n.id) ?? [];
      });
      return [...kept, ...plan.add];
    });
  }
  if (adopted.size > 0) {
    await changeSaved<Task>('tasks', (all = []) => all.map((t) => (t.note && adopted.has(t.note) ? { ...t, note: adopted.get(t.note)! } : t)));
  }
  plan.conflicts.forEach((c) => hold.add(c.id));
  const before = (await access<Conflict>('sync-conflicts')) ?? [];
  if (!same(before.map((c) => [c.id, c.sha]), plan.conflicts.map((c) => [c.id, c.sha]))) await changeSaved<Conflict>('sync-conflicts', () => plan.conflicts);
  next.notes = [...base.values()];
  return { index: next, hold };
}

/** What is here but not on GitHub yet. */
async function planSend(index: Index, hold: Set<string>) {
  const want = wanted();
  const lists: { path: string; value: unknown }[] = [];
  for (const { key, path } of want.json) {
    const value = await readLocal(key);
    if (value !== undefined && !same(value, index.json[path]?.value)) lists.push({ path, value });
  }
  const notes = want.notes ? planPush((await access<Note>('notes')) ?? [], index.notes, index.names, hold) : { write: [], drop: [], names: index.names };
  const sent = new Set(index.images);
  const images = want.notes ? ((await access<NoteImage>('note-images')) ?? []).filter((i) => !sent.has(i.id)) : [];
  return { lists, notes, images, count: lists.length + notes.write.length + notes.drop.length + images.length };
}

/** "Update “Plan”, tasks", for the history on GitHub. */
function describe({ lists, notes, images }: Awaited<ReturnType<typeof planSend>>): string {
  const parts = [
    ...(notes.write.length === 1 ? [`“${notes.write[0]!.title}”`] : notes.write.length > 1 ? [`${notes.write.length} notes`] : []),
    ...lists.map((l) => l.path.replace('.json', '').replaceAll('-', ' ')),
    ...(images.length > 0 ? ['pictures'] : []),
  ];
  return parts.length > 0 ? `Update ${parts.join(', ')}` : notes.drop.length > 0 ? `Remove ${notes.drop.join(', ')}` : 'Update from Helios';
}

async function push(repo: Repo, old: Index, hold: Set<string>, keys: Keys | undefined): Promise<Index> {
  const plan = await planSend(old, hold);
  const named = !same(plan.notes.names, old.names);
  if (plan.count === 0 && !named) return old;
  set({ total: state.total + plan.count + (named ? 1 : 0) });

  const changes: Change[] = [
    ...plan.notes.drop.map((file) => ({ path: `notes/${file}`, content: null })),
    ...plan.notes.write.map((note) => ({ path: `notes/${note.file}`, content: toFile(note) })),
    ...plan.lists.map(({ path, value }) => ({ path, content: json(value) })),
    ...(await Promise.all(plan.images.map(async ({ id, data }) => ({ path: `notes/images/${id}`, content: new Uint8Array(await data.arrayBuffer()) })))),
    ...(named ? [{ path: NAMES, content: json(plan.notes.names) }] : []),
  ];
  const real = { ...old.real };
  const stored = await hide(keys, changes, real);
  const head = await commit(repo, old.head!, stored, keys ? 'Update from Helios' : describe(plan), step);
  gitHubInfo.set({ committed: Date.now() });

  const shas = new Map(changes.map((c, i) => [c.path, head.files[stored[i]!.path]!]));
  const written = new Set(plan.notes.write.map((n) => n.id));
  const dropped = new Set(plan.notes.drop);
  const lists = plan.lists.map(({ path, value }) => [path, { sha: shas.get(path)!, value }]);
  return {
    ...old,
    head,
    real: Object.fromEntries(Object.entries(real).filter(([at]) => at in head.files)),
    notes: [
      ...old.notes.filter((b) => !written.has(b.id) && !dropped.has(b.file)),
      ...plan.notes.write.map((n) => ({ id: n.id, file: n.file, sha: shas.get(`notes/${n.file}`)!, hash: hash(toFile(n)), edited: n.edited })),
    ],
    names: plan.notes.names,
    ...(named && { namesSha: shas.get(NAMES) }),
    json: { ...old.json, ...Object.fromEntries(lists) },
    images: [...old.images, ...plan.images.map((i) => i.id)],
  };
}

const repoNow = (): Repo => ({ name: gitHubInfo.get().repo, branch: gitHubInfo.get().branch });

const TRIES = 4;

async function round() {
  const repo = repoNow();
  for (let n = 1; ; n++) {
    let old = await readIndex();
    const head = await readHead(repo, old.head);
    const encrypted = LOCK in head.files;
    const keys = encrypted ? await readKeys() : undefined;
    gitHubInfo.set({ encrypted });
    if (encrypted && !keys) return 'locked';
    // Someone emptied the folder on GitHub. That is no reason to remove everything here, so it is filled again.
    if (Object.keys(head.files).every((path) => path === 'README.md' || path === LOCK)) old = EMPTY;

    const files = await openFiles(repo, head, keys, old.real);
    const pulled = await pull(old, files, head);
    await saveIndex(pulled.index);
    try {
      const done = await push(repo, pulled.index, pulled.hold, keys);
      await saveIndex(done);
      gitHubInfo.set({ files: Object.keys(done.head!.files).length });
      return '';
    } catch (error) {
      // Another computer saved in between. Its changes come first, then ours again.
      if (!(error instanceof GitHubError && error.reason === 'moved') || n === TRIES) throw error;
    }
  }
}

const problemOf = (error: unknown): Problem => {
  if (!(error instanceof GitHubError) || error.reason === 'moved') return 'failed';
  return error.reason;
};

let again = false;
/** Brings GitHub and Helios in line with each other. */
export async function syncGitHub(): Promise<void> {
  if (!gitHubInfo.get().repo) return;
  if (state.busy) {
    again = true;
    return;
  }
  set({ busy: true, waiting: false, done: 0, total: 0 });
  await alone(async () => {
    const { repo } = gitHubInfo.get();
    // Another tab may have disconnected it.
    if (!repo) return;
    try {
      const problem = await round();
      gitHubInfo.set({ problem, waiting: 0, ...(!problem && { synced: Date.now() }) });
    } catch (error) {
      if (!(error instanceof GitHubError)) console.error(error);
      const { count } = await planSend(await readIndex(), new Set());
      gitHubInfo.set({ problem: problemOf(error), waiting: count });
    }
  }).catch((error) => {
    console.error(error);
    gitHubInfo.set({ problem: 'failed' });
  });
  set({ busy: false });
  if (again) {
    again = false;
    await syncGitHub();
  }
}

// ---- Connecting

export async function connectRepo(login: string, repo: Repo) {
  const old = gitHubInfo.get();
  // Signing in again to the same one goes on where it stopped.
  if (old.repo !== repo.name) {
    await alone(async () => {
      await saveIndex(EMPTY);
      await saveKeys();
    });
  }
  gitHubInfo.set({ login, repo: repo.name, branch: repo.branch, problem: '', ...(old.repo !== repo.name && { files: 0, synced: 0, committed: 0, encrypted: false, waiting: 0 }) });
  await syncGitHub();
}

/** Forgets the sign-in. The files stay on GitHub and here. */
export async function disconnectGitHub() {
  gitHubInfo.set({ login: '', repo: '', branch: '', encrypted: false, files: 0, synced: 0, committed: 0, problem: '', waiting: 0 });
  await alone(async () => {
    await signOut();
    await saveKeys();
    await saveIndex(EMPTY);
    await changeSaved<Conflict>('sync-conflicts', () => []);
  });
}

// ---- A note that changed in two places

export async function settleConflict(conflict: Conflict, keep: 'mine' | 'theirs' | 'both') {
  await alone(async () => {
    const index = await readIndex();
    // From now on only this computer's side counts as changed.
    await saveIndex({ ...index, notes: [...index.notes.filter((b) => b.id !== conflict.id), baseOf(conflict)] });
    if (keep !== 'mine') {
      await changeSaved<Note>('notes', (all = []) =>
        keep === 'both'
          ? [...all, copyOf(conflict, all.map((n) => n.file), newId)]
          : all.map((n) => (n.id === conflict.id ? { ...noteFrom(conflict, n), file: n.file } : n)),
      );
    }
    await changeSaved<Conflict>('sync-conflicts', (all = []) => all.filter((c) => c.id !== conflict.id));
  });
  void syncGitHub();
}

// ---- Encrypting

/** Gives this computer the passphrase that was chosen on another one. False when it is wrong. */
export async function unlock(passphrase: string): Promise<boolean> {
  const repo = repoNow();
  const head = await readHead(repo);
  const sha = head.files[LOCK];
  if (sha) {
    const keys = await openLock(passphrase, JSON.parse(decode(await readBlob(repo, sha))) as Lock);
    if (!keys) return false;
    await saveKeys(keys);
  }
  void syncGitHub();
  return true;
}

/** Writes every file again, encrypted with a passphrase or, without one, readable. */
export async function setEncryption(passphrase?: string) {
  await syncGitHub();
  const { problem } = gitHubInfo.get();
  if (problem) throw new GitHubError(problem === 'locked' ? 'failed' : problem);
  set({ busy: true, done: 0, total: 0 });
  try {
    await alone(async () => {
      const repo = repoNow();
      const old = await readIndex();
      const head = await readHead(repo, old.head);
      const { files, read } = await openFiles(repo, head, LOCK in head.files ? await readKeys() : undefined, old.real);
      const made = passphrase === undefined ? undefined : await newLock(passphrase);

      const changes: Change[] = [];
      const paths = [...files.keys()].filter((path) => path !== 'README.md' && path !== LOCK);
      set({ total: paths.length * 2 });
      await each(paths, async (path) => {
        const bytes = await read(path);
        changes.push({ path, content: /\.(md|json)$/i.test(path) ? decode(bytes) : bytes });
        step();
      });
      const real: Record<string, string> = {};
      const stored = await hide(made?.keys, changes, real);
      const fresh = new Set(stored.map((c) => c.path));
      const gone = paths.map((path) => files.get(path)!.at).filter((at) => !fresh.has(at));
      stored.push(...gone.map((path) => ({ path, content: null })));
      if (made) stored.push({ path: LOCK, content: json(made.lock) });
      else if (LOCK in head.files) stored.push({ path: LOCK, content: null });

      const next = await commit(repo, head, stored, made ? 'Encrypt the files' : 'Stop encrypting the files', step);
      const sha = new Map(changes.map((c, i) => [c.path, next.files[stored[i]!.path]!]));
      const shaOf = (path: string, before: string) => sha.get(path) ?? before;
      // Same content under new fingerprints, so the next round has nothing to do.
      await saveIndex({
        ...old, head: next, real,
        notes: old.notes.map((b) => ({ ...b, sha: shaOf(`notes/${b.file}`, b.sha) })),
        namesSha: old.namesSha && shaOf(NAMES, old.namesSha),
        json: Object.fromEntries(Object.entries(old.json).map(([path, j]) => [path, { ...j, sha: shaOf(path, j.sha) }])),
      });
      await saveKeys(made?.keys);
      gitHubInfo.set({ encrypted: !!made, files: Object.keys(next.files).length, committed: Date.now() });
    });
  } finally {
    set({ busy: false });
  }
}

// ---- When

const MINUTE = 60_000;
/** Long enough to finish a sentence. */
const WAIT = 5000;
const DUE = { change: 10 * MINUTE, hourly: 60 * MINUTE, manual: Infinity };

/** Runs once in every tab: syncs when Helios opens, shortly after each change, and now and then. */
export function watchGitHub() {
  let timer: ReturnType<typeof setTimeout>;
  const now = () => void syncGitHub();
  const automatic = () => gitHubInfo.get().repo !== '' && syncOptions.get().when === 'change';
  const look = () => {
    if (document.visibilityState !== 'visible' || !gitHubInfo.get().repo) return;
    if (automatic() || Date.now() - gitHubInfo.get().synced >= DUE[syncOptions.get().when]) now();
  };
  const check = () => {
    if (Date.now() - gitHubInfo.get().synced >= DUE[syncOptions.get().when]) look();
  };
  look();
  const every = setInterval(check, MINUTE);
  const stop = onSaved((key, by) => {
    if (by === 'github' || LOCAL.includes(key) || !(key.startsWith('helios:') ? syncOptions.get().look : isSynced(key)) || !automatic()) return;
    clearTimeout(timer);
    if (!state.waiting) set({ waiting: true });
    timer = setTimeout(now, WAIT);
  });
  document.addEventListener('visibilitychange', look);
  window.addEventListener('online', look);
  return () => {
    clearTimeout(timer);
    clearInterval(every);
    stop();
    document.removeEventListener('visibilitychange', look);
    window.removeEventListener('online', look);
  };
}

const isSynced = (key: string) => {
  const group = key === 'notes' || key === 'note-images' ? 'notes' : GROUPS[key];
  return group !== undefined && syncOptions.get()[group];
};
