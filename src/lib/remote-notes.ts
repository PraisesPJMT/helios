import { hash } from './note-sync';
import { fileFor, fromFile, type Note, toFile } from './notes';

/** What a note was like when this computer last saw it on the other side. */
export interface Base {
  id: string;
  file: string;
  sha: string;
  /** Of the note as Helios writes it. */
  hash: string;
  edited?: number;
}

export interface RemoteNote {
  file: string;
  sha: string;
  /** Left out when the sha is the one we know. */
  text?: string;
}

/** Says which file belongs to which note, so a note stays the same one when its name changes. */
export interface Named {
  id: string;
  file: string;
  edited: number;
}

/** A note that changed on both sides. Nothing is done with it until the person says what to keep. */
export interface Conflict {
  /** The id of the note. */
  id: string;
  file: string;
  sha: string;
  text: string;
  edited: number;
}

export type OnConflict = 'ask' | 'newest' | 'both';

export interface Pull {
  add: Note[];
  /** `was` guards against an edit made in the meantime. */
  update: { note: Note; was: string }[];
  remove: { id: string; was: string }[];
  /** The same note under two ids, on a computer that got it another way. */
  adopt: { from: string; to: string }[];
  conflicts: Conflict[];
  /** What the other side looks like now. A note in conflict keeps its old one. */
  base: Base[];
}

const print = (note: Note) => hash(toFile(note));

export const noteFrom = (c: Pick<Conflict, 'id' | 'file' | 'text' | 'edited'>, now?: Note): Note => ({
  ...(now?.created !== undefined && { created: now.created }), ...fromFile(c.text, c.file), id: c.id, file: c.file, edited: c.edited,
});
export const baseOf = (c: Conflict): Base => ({ id: c.id, file: c.file, sha: c.sha, edited: c.edited, hash: print(noteFrom(c)) });

/** The other version as a note of its own, such as "Plan (from GitHub)". */
export function copyOf(c: Conflict, taken: Iterable<string>, newId: () => string, from: string): Note {
  const copy = noteFrom(c);
  const title = `${copy.title} (from ${from})`;
  return { ...copy, id: newId(), title, file: fileFor(title, taken) };
}

/**
 * Brings the notes here in line with the other side, without losing anything:
 * - Changed on one side only: that side wins. The same goes for removing.
 * - Removed on one side but changed on the other: the note stays.
 * - Changed on both sides: as the person chose in the settings.
 */
export function planPull(
  notes: Note[], remote: RemoteNote[], names: Named[], base: Base[], onConflict: OnConflict, newId: () => string, now: number, from: string,
): Pull {
  const plan: Pull = { add: [], update: [], remove: [], adopt: [], conflicts: [], base: [] };
  const here = new Map(notes.map((n) => [n.id, n]));
  const known = new Map(base.map((b) => [b.id, b]));
  const idOf = new Map([...base, ...names].map((n) => [n.file, n.id]));
  const named = new Map(names.map((n) => [n.id, n]));
  const files = new Map(notes.map((n) => [n.file.toLowerCase(), n]));
  const taken = new Set([...notes.map((n) => n.file), ...remote.map((r) => r.file)]);
  /** Its own name, unless another note here has it. */
  const free = (note: Note): Note => {
    const other = files.get(note.file.toLowerCase());
    const file = other && other.id !== note.id ? fileFor(note.title, taken) : note.file;
    taken.add(file);
    return { ...note, file };
  };

  const seen = new Set<string>();
  for (const { file, sha, text } of remote) {
    let id = idOf.get(file);
    if (id === undefined || seen.has(id)) id = newId();
    seen.add(id);
    const last = known.get(id);
    if (last && last.sha === sha && last.file === file) {
      plan.base.push(last);
      continue;
    }
    if (text === undefined) continue;
    // A file changed on GitHub's own page does not say when.
    const said = named.get(id)?.edited;
    const edited = said !== undefined && said !== last?.edited ? said : now;
    const found: Conflict = { id, file, sha, text, edited };
    const pair: Base = { ...baseOf(found), edited: said ?? edited };
    const note = here.get(id);

    if (!note) {
      const twin = files.get(file.toLowerCase());
      if (twin && !known.has(twin.id) && !named.has(twin.id) && toFile(twin) === text) plan.adopt.push({ from: twin.id, to: id });
      else plan.add.push(free(noteFrom(found)));
      plan.base.push(pair);
      continue;
    }
    const was = print(note);
    const edits = !last || was !== last.hash || note.file !== last.file;
    if (was === pair.hash && (edits || note.file === file)) {
      plan.base.push(pair);
    } else if (!edits || (onConflict === 'newest' && edited > note.edited)) {
      plan.update.push({ note: free(noteFrom(found, note)), was });
      plan.base.push(pair);
    } else if (onConflict === 'ask') {
      plan.conflicts.push(found);
      if (last) plan.base.push(last);
    } else {
      if (onConflict === 'both') {
        const copy = copyOf(found, taken, newId, from);
        taken.add(copy.file);
        plan.add.push(copy);
      }
      plan.base.push(pair);
    }
  }

  for (const last of base) {
    const note = here.get(last.id);
    // Without a base, a note that was edited here is sent again.
    if (!seen.has(last.id) && note && print(note) === last.hash) plan.remove.push({ id: last.id, was: last.hash });
  }
  return plan;
}

export interface Push {
  write: Note[];
  /** Files on the other side that are no longer needed. */
  drop: string[];
  names: Named[];
}

/** What to send, once `planPull` is done. Notes in `hold` are left as they are on the other side. */
export function planPush(notes: Note[], base: Base[], names: Named[], hold: Set<string>): Push {
  const known = new Map(base.map((b) => [b.id, b]));
  const here = new Set(notes.map((n) => n.id));
  const write = notes.filter((n) => {
    const last = known.get(n.id);
    return !hold.has(n.id) && (!last || last.hash !== print(n) || last.file !== n.file);
  });
  const written = new Map(write.map((n) => [n.file, n]));
  const ids = new Set(write.map((n) => n.id));
  const drop = base.filter((b) => !hold.has(b.id) && (!here.has(b.id) || ids.has(b.id)) && !written.has(b.file)).map((b) => b.file);

  const old = new Map(names.map((n) => [n.id, n]));
  const next = notes.flatMap((n) => {
    if (hold.has(n.id)) return old.get(n.id) ?? [];
    const last = old.get(n.id);
    return ids.has(n.id) || last?.file !== n.file ? { id: n.id, file: n.file, edited: n.edited } : last;
  });
  // Kept when it belongs to a note that is held back and was removed here.
  next.push(...names.filter((n) => hold.has(n.id) && !here.has(n.id)));
  return { write, drop, names: next.sort((a, b) => a.id.localeCompare(b.id)) };
}

/** The first line that is not the same in two versions, to tell them apart. */
export function difference(a: string, b: string): [string, string] {
  const [one, two] = [a, b].map((t) => t.split('\n').map((l) => l.trim()).filter(Boolean)) as [string[], string[]];
  let n = 0;
  while (n < one.length && n < two.length && one[n] === two[n]) n++;
  return [one[n] ?? 'Ends here', two[n] ?? 'Ends here'];
}
