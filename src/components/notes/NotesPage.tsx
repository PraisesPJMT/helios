import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { CircleAlert, CircleCheck, FileUp, Globe, NotebookPen, Plus, RefreshCw, Search, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clockStore } from '@/lib/clock';
import { useFileDrop } from '@/lib/drag';
import { allowFolder, canUseFolder, chooseFolder, folderInfo, syncFolder, useFolder } from '@/lib/folder';
import { services } from '@/lib/services';
import { add } from '@/lib/list';
import { newId } from '@/lib/lists';
import { byTitle, editedText, fileFor, findNotes, fromFile, newNote, type Note, noteList, previewText, tagsOf, UNTITLED } from '@/lib/notes';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/use-now';
import { AppRail } from '../AppRail';
import { Button, Chip } from '../ui/controls';
import { ConflictDialog } from '../sync/ConflictDialog';
import { StorageProblem } from '../ui/ListManager';
import { NoteEditor } from './NoteEditor';

async function importFiles(files: File[]): Promise<Note[]> {
  const notes: Note[] = [];
  for (const file of files) {
    const read = fromFile(await file.text(), file.name);
    const taken = [...noteList.get(), ...notes].map((n) => n.file);
    notes.push({ ...read, id: newId(), edited: file.lastModified, file: fileFor(read.title, taken) });
  }
  noteList.update((all) => add(all, ...notes));
  return notes;
}

export function NotesPage() {
  const now = useNow();
  const { hour24 } = clockStore.use();
  const { items, failed } = noteList.use();
  const { note: asked } = useSearch({ from: '/notes' });
  const navigate = useNavigate();
  const picker = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState('');
  const [chosenTag, setTag] = useState<string | null>(null);
  const lists = services.map((s) => s.conflicts.use().items ?? []);
  /** The version that was left for later, so it does not ask again at once. */
  const [later, setLater] = useState('');

  const notes = items ?? [];
  const tags = tagsOf(notes);
  // A tag goes with the last note that has it.
  const tag = tags.find((t) => t === chosenTag);
  const newest = [...notes].sort((a, b) => b.edited - a.edited);
  const shown = (words.trim() ? findNotes(notes, words) : newest).filter((n) => !tag || n.tags.includes(tag));
  const note = notes.find((n) => n.id === asked) ?? newest[0];

  // The note that is open must not change when another one becomes the newest.
  useEffect(() => {
    if (note && note.id !== asked) void navigate({ to: '/notes', search: { note: note.id }, replace: true });
  }, [note?.id, asked]);

  const at = lists.findIndex((list) => list.some((c) => c.id === note?.id));
  const conflict = lists[at]?.find((c) => c.id === note?.id);

  const open = (id: string) => void navigate({ to: '/notes', search: { note: id }, replace: true });
  const bring = async (files: File[]) => {
    const added = await importFiles(files);
    if (added[0]) open(added[0].id);
    if (added.length > 0) showToast(added.length === 1 ? `${added[0]!.title} added` : `${added.length} notes added`);
  };
  // Markdown files dropped anywhere on the page become notes. Pictures are left to the editor.
  const drop = useFileDrop(bring, (f) => /\.(md|markdown|txt)$/i.test(f.name), (mime) => !mime.startsWith('image/'));
  const make = (title = UNTITLED) => {
    const made = newNote(title, tag && title === UNTITLED ? [tag] : []);
    noteList.update((all) => add(all, made));
    setWords('');
    open(made.id);
  };
  const follow = (title: string) => {
    const found = byTitle(noteList.get(), title);
    if (found) open(found.id);
    else showToast(`No note is called “${title}” yet`, () => make(title), 'Write it');
  };

  return (
    <div {...drop.props} className="relative flex h-dvh">
      {drop.over && (
        <div aria-hidden className="bg-canvas/80 border-accent rounded-card animate-fade-in pointer-events-none absolute inset-3 z-30 grid place-items-center border-2 border-dashed">
          <p className="text-accent flex items-center gap-2 text-lg font-semibold">
            <FileUp size={22} />
            Drop Markdown files to add them as notes
          </p>
        </div>
      )}
      <AppRail />
      <nav aria-label="Notes" className="bg-surface border-subtle flex w-[264px] shrink-0 flex-col gap-1.5 overflow-y-auto border-r px-4 py-8">
        <div className="flex items-center justify-between pl-2">
          <h2 className="font-display text-[28px]/[1.2] font-medium tracking-[-0.01em]">Notes</h2>
          <span className="flex-1" />
          <button
            type="button"
            aria-label="Import Markdown files"
            title="Import Markdown files, or drop them here"
            onClick={() => picker.current?.click()}
            className="rounded-tile border-subtle bg-surface text-secondary hover:text-primary mr-1.5 grid size-11 cursor-pointer place-items-center border"
          >
            <Upload size={20} />
          </button>
          <button
            type="button"
            aria-label="New note"
            title="New note"
            onClick={() => make()}
            className="rounded-tile border-subtle bg-surface text-secondary hover:text-primary grid size-11 cursor-pointer place-items-center border"
          >
            <Plus size={20} />
          </button>
        </div>
        <label className="bg-inset rounded-control focus-within:inset-ring-accent flex h-10 shrink-0 items-center gap-2 px-3 focus-within:inset-ring">
          <Search size={16} className="text-secondary shrink-0" />
          <input
            type="search"
            aria-label="Search notes"
            placeholder="Search notes"
            value={words}
            onChange={(e) => setWords(e.target.value)}
            className="placeholder:text-tertiary min-w-0 flex-1 bg-transparent text-sm/[1.4] font-medium outline-none"
          />
        </label>
        {tags.length > 0 && (
          <div role="group" aria-label="Tag" className="flex flex-wrap gap-1.5 py-1.5">
            <Chip selected={!tag} onClick={() => setTag(null)}>All</Chip>
            {tags.map((t) => <Chip key={t} selected={t === tag} onClick={() => setTag(t)}>#{t}</Chip>)}
          </div>
        )}
        {items && shown.length === 0 && (
          <p className="text-tertiary py-1.5 text-[13px]/[1.4] font-medium">{notes.length === 0 ? 'No notes yet' : 'No note has those words'}</p>
        )}
        <ul className="flex flex-col gap-1.5">
          {shown.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                aria-current={n.id === note?.id}
                onClick={() => open(n.id)}
                className={`rounded-control flex w-full cursor-pointer flex-col gap-[3px] p-3 text-left font-medium ${n.id === note?.id ? 'bg-inset text-primary' : 'hover:bg-inset/60'}`}
              >
                <span className="flex w-full items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm/[1.4]">{n.title}</span>
                  <span className="text-tertiary shrink-0 text-[13px]/[1.4]">{editedText(n.edited, now, hour24)}</span>
                </span>
                <span className="text-secondary line-clamp-2 text-[13px]/[1.4] break-words">{previewText(n.body) || 'Nothing written yet'}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1 overflow-y-auto">
          {failed && <div className="p-4"><StorageProblem onRetry={noteList.retry} /></div>}
          {note && <NoteEditor key={note.id} note={note} onOpen={open} onFollow={follow} />}
          {items && notes.length === 0 && (
            <div className="flex flex-col items-center gap-4 px-6 pt-[246px] text-center">
              <NotebookPen size={40} className="text-secondary" />
              <h1 className="font-display text-[28px]/[1.2] font-medium tracking-[-0.01em]">Write your first note</h1>
              <p className="text-secondary text-[17px]/[1.5]">
                {canUseFolder() ? 'It is saved as a Markdown file in your Helios folder as you type.' : 'It is saved in this browser as you type.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button look="primary" onClick={() => make()}>New note</Button>
                <Button onClick={() => picker.current?.click()}>Import Markdown files</Button>
              </div>
            </div>
          )}
        </main>
        {items && <FileStatus note={note} />}
      </div>
      {note && conflict && conflict.sha !== later && (
        <ConflictDialog key={conflict.sha} sync={services[at]!} note={note} conflict={conflict} onClose={() => setLater(conflict.sha)} />
      )}
      <input
        ref={picker}
        type="file"
        accept=".md,.markdown,.txt"
        multiple
        hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          await bring(files);
        }}
      />
    </div>
  );
}

const LINK = 'text-accent cursor-pointer hover:underline';

/** Where the note is kept, and whether it has arrived there. */
function FileStatus({ note }: { note?: Note }) {
  const { status, busy, waiting } = useFolder();
  const { name } = folderInfo.use();
  const infos = services.map((s) => s.info.use());
  const states = services.map((s) => s.use());
  const fine = services.filter((_, i) => infos[i]!.place && !infos[i]!.problem);
  const troubled = services.find((_, i) => infos[i]!.place && infos[i]!.problem);
  const arriving = states.some((s, i) => infos[i]!.place && (s.busy || s.waiting));
  // A folder that needs help comes first. This follows "Saved to folder" or "Saved in this browser".
  const names = fine.map((s) => s.name).join(' and ');
  const onGitHub = fine.length > 0 && (arriving ? `, syncing to ${names}` : `, synced to ${names}`);
  const inFolder = status === 'ready' || status === 'ask' || status === 'failed';
  const act = (work: () => Promise<unknown>) => () => void work().catch(() => showToast('The folder could not be opened. Your notes are safe in this browser.'));

  return (
    <footer className="border-subtle flex min-h-[43px] flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t px-6 py-2">
      <span className="text-tertiary min-w-0 truncate font-mono text-xs/[1.5]">{note && inFolder && `${name}/notes/${note.file}`}</span>
      <span aria-live="polite" className="text-secondary flex items-center gap-2 text-[13px]/[1.4] font-medium">
        {status === 'ready' && (busy || waiting
          ? <><RefreshCw size={16} />Saving to folder</>
          : <><CircleCheck size={16} className="text-success" />Saved to folder{onGitHub}</>)}
        {status === 'ask' && (
          <>
            <CircleAlert size={16} className="text-warning" />
            Saved in this browser. The folder needs your permission.
            <button type="button" onClick={act(allowFolder)} className={LINK}>Allow access</button>
          </>
        )}
        {status === 'failed' && (
          <>
            <CircleAlert size={16} className="text-danger" />
            Saved in this browser. The folder did not answer.
            <button type="button" onClick={() => void syncFolder()} className={LINK}>Try again</button>
          </>
        )}
        {status === 'none' && (
          <>
            {onGitHub && !arriving ? <CircleCheck size={16} className="text-success" /> : <Globe size={16} />}
            Saved in this browser{onGitHub}
            {canUseFolder() && <button type="button" onClick={act(chooseFolder)} className={LINK}>Save to a folder</button>}
          </>
        )}
        {troubled && <Link to="/settings/storage" className={LINK}>{troubled.info.get().problem === 'offline' ? `${troubled.name} does not answer` : `${troubled.name} needs a look`}</Link>}
      </span>
    </footer>
  );
}
