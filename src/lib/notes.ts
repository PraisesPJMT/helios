import { addDays, dayKey, MONTHS, WEEKDAYS } from './calendar';
import { type Item, insertAt, remove } from './list';
import { createList } from './list-store';
import { formatMinutes } from './time';
import { showToast } from './toast';

export interface Note extends Item {
  title: string;
  /** Markdown, without the title and the tags. */
  body: string;
  tags: string[];
  /** Its file in the notes folder, such as "webhook-retry-strategy.md". */
  file: string;
  /** Lines from the top of a file that Helios does not use, kept as they are. */
  front?: string;
  /** Not known for a file from another app that does not say. */
  created?: number;
  edited: number;
}

export const noteList = createList<Note>('notes', []);

/** A picture in a note. The note's Markdown says images/ and the id. */
export interface NoteImage extends Item {
  data: Blob;
}
export const noteImages = createList<NoteImage>('note-images', []);

/** Editors with words that are not saved yet. The folder asks for them before it compares anything. */
export const unsavedEdits = new Set<() => void>();

export const UNTITLED = 'Untitled';

/** A new, empty note. Add it to `noteList` to keep it. */
export const newNote = (title = UNTITLED, tags: string[] = []): Note => ({
  id: crypto.randomUUID(), title, body: '', tags, created: Date.now(), edited: Date.now(), file: fileFor(title, noteList.get().map((n) => n.file)),
});

// ---- Files

/** "Webhook retry strategy" as "webhook-retry-strategy". Letters of every language stay. */
const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'untitled';

/** A file name no other note has. Names that differ only in capitals are the same file on some computers. */
export function fileFor(title: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  const name = slug(title);
  let file = `${name}.md`;
  for (let n = 2; used.has(file); n++) file = `${name}-${n}.md`;
  return file;
}

/** A tag has no spaces or signs that mean something in the file. */
export const cleanTag = (typed: string) =>
  typed.trim().replace(/^#+/, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_/-]/gu, '').toLowerCase();

type InFile = Pick<Note, 'title' | 'body' | 'tags' | 'front' | 'created'>;

const pad = (n: number) => String(n).padStart(2, '0');

/** A day without a time is kept as its first minute, and written as a day again. */
const isDayOnly = (date: Date) => date.getHours() + date.getMinutes() === 0;

/** "2026-12-21T10:31", in this computer's own time, as other note apps write it. */
function createdLine(created: number): string {
  const date = new Date(created);
  return `created: ${dayKey(date)}${isDayOnly(date) ? '' : `T${pad(date.getHours())}:${pad(date.getMinutes())}`}`;
}

const CREATED = /^created:[ \t]*["']?(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)[ ]?(Z|[+-]\d{2}:?\d{2})?)?["']?[ \t]*(?:\n|$)/m;

export function toFile({ title, body, tags, front, created }: InFile): string {
  const top = [tags.length > 0 && `tags: [${tags.join(', ')}]`, created !== undefined && createdLine(created), front].filter(Boolean).join('\n');
  return `${top ? `---\n${top}\n---\n\n` : ''}# ${title}\n${body ? `\n${body}\n` : ''}`;
}

/** Reads a Markdown file made by Helios or by any other app. */
export function fromFile(text: string, file: string): InFile {
  let rest = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  let tags: string[] = [];
  let front: string | undefined;
  let created: number | undefined;
  const top = /^---\n([\s\S]*?)\n?---(?:\n|$)/.exec(rest);
  if (top) {
    rest = rest.slice(top[0].length);
    // "tags: [a, b]", "tags: a, b", or one to a line below it.
    const line = /^tags:[ \t]*(.*)((?:\n[ \t]*-[ \t].*)*)(?:\n|$)/m.exec(top[1]!);
    if (line) {
      const inline = line[1]!.replace(/^\[|\]\s*$/g, '').split(',');
      const listed = line[2]!.split('\n').map((l) => l.replace(/^\s*-\s*/, ''));
      tags = [...new Set([...inline, ...listed].map((t) => cleanTag(t.replace(/["']/g, ''))).filter(Boolean))];
    }
    front = line ? top[1]!.replace(line[0], '') : top[1]!;
    const made = CREATED.exec(front);
    const time = made ? new Date(`${made[1]}T${made[2] ?? '00:00'}${made[3] ?? ''}`).getTime() : NaN;
    if (!Number.isNaN(time)) {
      created = time;
      front = front.replace(made![0], '');
    }
    front = front.trim() || undefined;
  }
  const heading = /^\s*# +(.+?)[ \t]*#*[ \t]*(?:\n|$)/.exec(rest);
  if (heading) rest = rest.slice(heading[0].length);
  return {
    title: heading?.[1] ?? file.replace(/\.(md|markdown|txt)$/i, ''),
    body: rest.replace(/^\n+|\s+$/g, ''),
    tags,
    ...(front && { front }),
    ...(created !== undefined && { created }),
  };
}

/** The pictures a note shows from its own folder. */
export const imagesIn = (body: string) => [...body.matchAll(/!\[[^\]]*\]\(images\/([^)\s]+)/g)].map((m) => m[1]!);

// ---- Lists

/** The first words of a note, without the Markdown signs. */
export function previewText(body: string): string {
  for (const line of body.split('\n')) {
    const text = line
      .replace(/^\s*(?:[-*+] \[[ xX]\]|[-*+]|\d+\.|>|#{1,6})\s+/, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/&nbsp;/g, ' ')
      .replace(/(?<!\\)[*_~`|]/g, '')
      .replace(/\\([^\w\s])/g, '$1')
      .trim();
    if (text && !/^[-:\s]+$/.test(text)) return text;
  }
  return '';
}

/** The tags in use, the most used first. */
export function tagsOf(notes: Note[]): string[] {
  const count = new Map<string, number>();
  for (const tag of notes.flatMap((n) => n.tags)) count.set(tag, (count.get(tag) ?? 0) + 1);
  return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b));
}

/** Notes with every word somewhere in them. Those with the words in the title come first, then the newest. */
export function findNotes(notes: Note[], words: string): Note[] {
  const wanted = words.toLowerCase().replaceAll('#', '').split(/\s+/).filter(Boolean);
  const has = (text: string) => wanted.every((w) => text.toLowerCase().includes(w));
  return notes
    .filter((n) => has(`${n.title} ${n.tags.join(' ')} ${n.body}`))
    .sort((a, b) => Number(has(b.title)) - Number(has(a.title)) || b.edited - a.edited);
}

/** "10:31" today, "Yesterday", "Fri" within the week, then "14 Dec". */
export function editedText(edited: number, now: Date, hour24: boolean): string {
  const date = new Date(edited);
  const key = dayKey(date);
  if (key === dayKey(now)) return formatMinutes(date.getHours() * 60 + date.getMinutes(), hour24);
  if (key === dayKey(addDays(now, -1))) return 'Yesterday';
  if (key > dayKey(addDays(now, -7)) && key < dayKey(now)) return WEEKDAYS[date.getDay()]!.slice(0, 3);
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()]!.slice(0, 3)}${year}`;
}

/** The same with the time of day: "10:31", "Yesterday, 09:00", "14 Dec, 16:20". */
export function whenText(time: number, now: Date, hour24: boolean): string {
  const date = new Date(time);
  if (dayKey(date) === dayKey(now) && isDayOnly(date)) return 'Today';
  const day = editedText(time, now, hour24);
  if (dayKey(date) === dayKey(now) || isDayOnly(date)) return day;
  return `${day}, ${formatMinutes(date.getHours() * 60 + date.getMinutes(), hour24)}`;
}

/** How long ago something was synced: "just now", "2 min ago", "3 h ago", then the day. */
export function agoText(time: number, now: Date, hour24: boolean): string {
  const minutes = Math.floor((now.getTime() - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 12 * 60) return `${Math.floor(minutes / 60)} h ago`;
  const text = whenText(time, now, hour24);
  return text.startsWith('Yesterday') ? text.toLowerCase() : text;
}

export const byTitle = (notes: Note[], title: string) => notes.find((n) => n.title.toLowerCase() === title.trim().toLowerCase());

/** Follows a note that got a new title, in every note that links to it. */
export const renameLinks = (notes: Note[], from: string, to: string): Note[] =>
  from.trim() && from !== UNTITLED
    ? notes.map((n) => (n.body.includes(`[[${from}]]`) ? { ...n, body: n.body.replaceAll(`[[${from}]]`, `[[${to}]]`) } : n))
    : notes;

export function removeNote(note: Note) {
  const index = noteList.get().findIndex((n) => n.id === note.id);
  noteList.update((all) => remove(all, note.id));
  showToast(`${note.title} removed`, () => noteList.update((all) => insertAt(all, note, index)));
}
