import { fileFor, fromFile, type Note, toFile } from './notes';

/** What a note and its file looked like when they last agreed. */
export interface Synced {
  id: string;
  file: string;
  /** The file's own time stamp, so an unchanged file need not be read again. */
  modified: number;
  fileHash: string;
  noteHash: string;
}

export interface DiskFile {
  file: string;
  modified: number;
  /** Left out when the time stamp is the one we know. */
  text?: string;
}

export interface NotePlan {
  /** Notes to add, from files that are new. `synced` is left out when the file has to be written. */
  add: { note: Note; synced?: Synced }[];
  /** Notes to change, from files that changed. `was` guards against an edit made in the meantime. */
  update: { note: Note; was: string; synced: Synced }[];
  /** Notes to write, and the old file when the name changed. */
  write: { note: Note; old?: string }[];
  /** Files of notes that were removed. */
  remove: string[];
  /** Pairs that still agree. */
  keep: Synced[];
}

/** A short fingerprint of a text (cyrb53). */
export function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * Compares the notes with the files and says what to do. Nothing is ever lost:
 * - Changed on one side: the other side follows.
 * - Changed on both sides: the note is kept, and the file's version becomes a second note.
 * - A file that is gone is written again. Notes are only removed in Helios.
 * - A removed note takes its file along, unless the file was changed since. Then it comes back as a note.
 */
export function planNotes(notes: Note[], disk: DiskFile[], index: Synced[], newId: () => string): NotePlan {
  const plan: NotePlan = { add: [], update: [], write: [], remove: [], keep: [] };
  const files = new Map(disk.map((f) => [f.file, f]));
  const known = new Map(index.map((s) => [s.id, s]));
  const taken = new Set([...files.keys(), ...notes.map((n) => n.file)]);

  const read = (f: DiskFile, note: Partial<Note> = {}): Note => ({
    ...fromFile(f.text!, f.file), id: newId(), file: f.file, edited: f.modified, ...note,
  });
  const agreed = (note: Note, f: DiskFile): Synced => ({
    id: note.id, file: f.file, modified: f.modified, fileHash: hash(f.text!), noteHash: hash(toFile(note)),
  });
  /** Keeps the file's version as a note of its own, under a new name. */
  const addCopy = (f: DiskFile) => {
    const copy = read(f);
    const title = `${copy.title} (from the folder)`;
    const file = fileFor(title, taken);
    taken.add(file);
    plan.add.push({ note: { ...copy, title, file } });
  };

  const names = new Map<string, string>();
  for (const [id, { file }] of known) names.set(file, id);

  for (const note of notes) {
    const last = known.get(note.id);
    const f = last && files.get(last.file);
    const now = hash(toFile(note));

    if (last) {
      files.delete(last.file);
      const edited = now !== last.noteHash;
      const changed = f?.text !== undefined && hash(f.text) !== last.fileHash;
      if (changed && !edited) {
        const next: Note = { id: note.id, file: note.file, edited: f.modified, created: note.created, ...fromFile(f.text!, f.file) };
        plan.update.push({ note: next, was: now, synced: agreed(next, f) });
        continue;
      }
      if (changed && f.text !== toFile(note)) addCopy(f);
      if (f && !edited && !changed && note.file === last.file) {
        plan.keep.push({ ...last, modified: f.modified });
        continue;
      }
      // The new name may already belong to a file from another app.
      const clash = note.file !== last.file && disk.some((d) => d.file.toLowerCase() === note.file.toLowerCase() && names.get(d.file) !== note.id);
      const file = clash ? fileFor(note.title, taken) : note.file;
      taken.add(file);
      plan.write.push({ note: { ...note, file }, ...(f && last.file !== file && { old: last.file }) });
      continue;
    }

    // A note that has never been in this folder.
    const same = files.get(note.file);
    if (same?.text === toFile(note)) {
      files.delete(same.file);
      plan.keep.push(agreed(note, same));
    } else {
      const clash = disk.some((d) => d.file.toLowerCase() === note.file.toLowerCase());
      const file = clash ? fileFor(note.title, taken) : note.file;
      taken.add(file);
      plan.write.push({ note: { ...note, file } });
    }
  }

  const ids = new Set(notes.map((n) => n.id));
  for (const last of index) {
    const f = files.get(last.file);
    if (ids.has(last.id) || !f) continue;
    if (f.text !== undefined && hash(f.text) !== last.fileHash) continue; // Changed since, so it is read as new below.
    files.delete(f.file);
    plan.remove.push(f.file);
  }
  for (const f of files.values()) {
    if (f.text === undefined) continue;
    const note = read(f);
    plan.add.push({ note, synced: agreed(note, f) });
  }
  return plan;
}
