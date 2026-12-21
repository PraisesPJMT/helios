import type { Editor, Range } from '@tiptap/core';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import type { SuggestionProps } from '@tiptap/suggestion';
import {
  Bold, Code, Hash, Heading, Image, Italic, Lightbulb, Link, List, ListChecks, type LucideIcon, Minus, NotebookPen, Plus, Quote, Table, Trash2, X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clockStore } from '@/lib/clock';
import { add, remove } from '@/lib/list';
import { newId } from '@/lib/lists';
import { toUrl } from '@/lib/links';
import {
  byTitle, cleanTag, fileFor, findNotes, type Note, noteImages, noteList, removeNote, renameLinks, unsavedEdits, UNTITLED, whenText,
} from '@/lib/notes';
import { addDays, dayKey } from '@/lib/calendar';
import { blankTask, projectsOf, readTaskText, type Task, taskList } from '@/lib/tasks';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/use-now';
import { Button, Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { extensions, type MenuBridge } from './extensions';
import { type MenuItem, SuggestMenu } from './SuggestMenu';

/** Words are saved this long after the last key. */
const SAVE_AFTER = 300;

interface Props {
  note: Note;
  onOpen: (id: string) => void;
  /** Opens the note with this title, or offers to make it. */
  onFollow: (title: string) => void;
}

const patchNote = (id: string, patch: (note: Note) => Partial<Note>) =>
  noteList.update((all) => all.map((n) => (n.id === id ? { ...n, ...patch(n) } : n)));

/** The same words, without the empty lines an editor leaves at the end. */
const bodyOf = (editor: Editor) => editor.getMarkdown().replace(/(?:\s|&nbsp;)+$/, '');

const INSERT: MenuItem[] = [
  { label: 'Heading', icon: Heading, hint: '#', run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run() },
  { label: 'Checklist', icon: ListChecks, hint: '[]', run: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run() },
  { label: 'Code block', icon: Code, hint: '```', run: (e, r) => e.chain().focus().deleteRange(r).setCodeBlock().run() },
  { label: 'Table', icon: Table, hint: '|', run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3 }).run() },
  { label: 'List', icon: List, hint: '-', run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
  { label: 'Quote', icon: Quote, hint: '>', run: (e, r) => e.chain().focus().deleteRange(r).setBlockquote().run() },
  { label: 'Line across', icon: Minus, hint: '---', run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
];

/** Adds the line the cursor is on to Tasks. The words stay in the note. */
function makeTask(noteId: string, day: Date | null) {
  return (editor: Editor, range: Range) => {
    editor.chain().focus().deleteRange(range).run();
    const text = editor.state.selection.$from.parent.textContent.trim();
    if (!text) return showToast('Write what the task is first, then type @');
    const at = new Date();
    const read = readTaskText(text, at, projectsOf(taskList.get()));
    const task: Task = { ...blankTask(), ...read, title: read.title || text, date: read.date ?? (day ? dayKey(day) : undefined), note: noteId, id: newId(), saved: at.getTime() };
    taskList.update((all) => add(all, task));
    showToast(`${task.title} added to Tasks`, () => taskList.update((all) => remove(all, task.id)));
  };
}

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' };

function addImages(editor: Editor, files: Iterable<File>): boolean {
  let added = false;
  for (const file of files) {
    const end = EXTENSION[file.type];
    if (!end) continue;
    const id = `${newId()}.${end}`;
    noteImages.update((all) => add(all, { id, data: file }));
    editor.chain().focus().setImage({ src: `images/${id}`, alt: file.name.replace(/\.\w+$/, '').replace(/[[\]]/g, '') }).run();
    added = true;
  }
  return added;
}

export function NoteEditor({ note, onOpen, onFollow }: Props) {
  const now = useNow();
  const { hour24 } = clockStore.use();
  const [menu, setMenu] = useState<{ props: SuggestionProps<MenuItem, MenuItem>; title: string } | null>(null);
  const [linking, setLinking] = useState(false);
  const menuRef = useRef<{ onKey: (event: KeyboardEvent) => boolean }>(null);
  /** The body as this editor last saw it, to tell a change made elsewhere from its own. */
  const seen = useRef(note.body);
  /** What the editor makes of that body before anyone types, so opening a note never rewrites its file. */
  const untouched = useRef<string>(undefined);
  const save = useRef<() => void>(() => {});
  const waiting = useRef<() => boolean>(() => false);
  const { id } = note;

  const all = useMemo(() => {
    const bridge: MenuBridge = {
      show: (props, title) => setMenu(props && { props, title }),
      onKey: (event) => menuRef.current?.onKey(event) ?? false,
      items: {
        '/': (query) => INSERT.filter((i) => i.label.toLowerCase().includes(query.toLowerCase())),
        '[[': (query) => {
          const link = (title: string) => (e: Editor, r: Range) =>
            e.chain().focus().insertContentAt(r, [{ type: 'noteLink', attrs: { title } }, { type: 'text', text: ' ' }]).run();
          const found = findNotes(noteList.get().filter((n) => n.id !== id), query).slice(0, 6);
          const typed = query.replace(/[[\]]/g, '').trim();
          return [
            ...found.map((n) => ({ label: n.title, icon: NotebookPen, run: link(n.title) })),
            ...(typed && !byTitle(noteList.get(), typed) ? [{ label: `New note “${typed}”`, icon: Plus, run: link(typed) }] : []),
          ];
        },
        '@': (query) => {
          const today = new Date();
          return [
            { label: 'Task for today', icon: ListChecks, run: makeTask(id, today) },
            { label: 'Task for tomorrow', icon: ListChecks, run: makeTask(id, addDays(today, 1)) },
            { label: 'Task without a day', icon: ListChecks, run: makeTask(id, null) },
          ].filter((i) => i.label.toLowerCase().includes(query.toLowerCase()));
        },
      },
    };
    return extensions(bridge);
  }, [id]);

  const editor: Editor = useEditor({
    extensions: all,
    content: note.body,
    contentType: 'markdown',
    editorProps: {
      attributes: { class: 'note', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Note' },
      handlePaste: (_, event) => !!event.clipboardData?.files.length && addImages(editor, event.clipboardData.files),
      handleDrop: (_, event, __, moved) => !moved && !!event.dataTransfer?.files.length && addImages(editor, event.dataTransfer.files),
      handleClick: (_, __, event) => {
        const link = (event.target as Element).closest('a');
        if (!link) return false;
        const title = link.getAttribute('data-note');
        if (title) onFollowRef.current(title);
        else if ((event.ctrlKey || event.metaKey) && /^https?:|^mailto:/i.test(link.href)) window.open(link.href, '_blank', 'noopener');
        else return false;
        return true;
      },
    },
  });
  const onFollowRef = useRef(onFollow);
  onFollowRef.current = onFollow;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const now = () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      const body = bodyOf(editor);
      const base = seen.current;
      if (body === base || body === untouched.current) return;
      seen.current = body;
      untouched.current = undefined;
      const edited = Date.now();
      const copyId = newId();
      noteList.update((all) => {
        const old = all.find((n) => n.id === id);
        const saved = all.map((n) => (n.id === id ? { ...n, body, edited } : n));
        if (!old || old.body === base || old.body === body) return saved;
        // The folder changed it in this very moment. That version becomes a note of its own.
        const title = `${old.title} (from the folder)`;
        return [...saved, { ...old, id: copyId, title, file: fileFor(title, all.map((n) => n.file)) }];
      });
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(now, SAVE_AFTER);
    };
    save.current = now;
    untouched.current ??= bodyOf(editor);
    waiting.current = () => timer !== undefined;
    editor.on('update', later);
    unsavedEdits.add(now);
    document.addEventListener('visibilitychange', now);
    return () => {
      now();
      editor.off('update', later);
      unsavedEdits.delete(now);
      document.removeEventListener('visibilitychange', now);
    };
  }, [editor, id]);

  useEffect(() => {
    // Changed in another tab or in the folder.
    if (note.body === seen.current) return;
    if (waiting.current()) return save.current();
    seen.current = note.body;
    editor.commands.setContent(note.body, { contentType: 'markdown', emitUpdate: false });
    untouched.current = bodyOf(editor);
  }, [note.body, editor]);

  return (
    <>
      <Toolbar editor={editor} onLink={() => setLinking(true)} />
      <article className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-6 pt-4 pb-16">
        <Title note={note} onDone={() => {
            editor.commands.setTextSelection(0);
            // The editor's own focus command waits a frame, and quick typing would still go to the title.
            editor.view.focus();
          }} />
        <div className="flex flex-wrap items-center gap-2">
          <Tags note={note} />
          <span className="text-tertiary flex flex-wrap gap-x-3 text-[13px]/[1.4] font-medium">
            {note.created !== undefined && <span>Created {whenText(note.created, now, hour24)}</span>}
            <span>Edited {whenText(note.edited, now, hour24)}</span>
          </span>
          <button
            type="button"
            aria-label={`Remove ${note.title}`}
            title="Remove"
            onClick={() => {
              save.current();
              removeNote(noteList.get().find((n) => n.id === id) ?? note);
            }}
            className="rounded-tile text-secondary hover:text-primary ml-auto grid size-[34px] cursor-pointer place-items-center"
          >
            <Trash2 size={18} />
          </button>
        </div>
        <EditorContent editor={editor} />
        {!note.body && (
          <p className="bg-accent-soft rounded-control flex items-center gap-3.5 px-[18px] py-3.5 text-[15px]/[1.45]">
            <Lightbulb size={20} className="text-accent shrink-0" />
            Type / for blocks, [[ to link another note, or @ to turn a line into a task.
          </p>
        )}
        <LinkedFrom note={note} onOpen={onOpen} />
      </article>
      {menu && <SuggestMenu ref={menuRef} menu={menu.props} title={menu.title} />}
      {linking && <LinkDialog editor={editor} onClose={() => setLinking(false)} />}
    </>
  );
}

function Title({ note, onDone }: { note: Note; onDone: () => void }) {
  const [text, setText] = useState(note.title === UNTITLED ? '' : note.title);
  /** The title before this round of typing, for links in other notes. */
  const before = useRef(note.title);
  const focused = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focused.current) return;
    setText(note.title === UNTITLED ? '' : note.title);
    before.current = note.title;
  }, [note.title]);
  // A new note begins with its title.
  useEffect(() => {
    if (note.title === UNTITLED && !note.body) box.current?.focus();
  }, []);

  /** The file and the links follow once the title is finished, not at every key. */
  const finish = () => {
    focused.current = false;
    const title = text.trim() || UNTITLED;
    if (title === before.current) return;
    const from = before.current;
    before.current = title;
    unsavedEdits.forEach((save) => save());
    noteList.update((all) => {
      const file = fileFor(title, all.filter((n) => n.id !== note.id).map((n) => n.file));
      const renamed = all.map((n) => (n.id === note.id ? { ...n, title, file } : n));
      // Another note may still have the old title, and then the links are its.
      return byTitle(renamed, from) ? renamed : renameLinks(renamed, from, title);
    });
  };
  const latest = useRef(finish);
  latest.current = finish;
  useEffect(() => () => latest.current(), []);

  return (
    // The hidden copy makes the box as tall as the title.
    <h1 className="font-display grid text-[44px]/[1.1] font-medium tracking-[-0.02em]">
      <span aria-hidden className="invisible col-start-1 row-start-1 pb-[0.15em] break-words whitespace-pre-wrap">{text || UNTITLED}{' '}</span>
      <textarea
        ref={box}
        aria-label="Title"
        placeholder={UNTITLED}
        rows={1}
        value={text}
        onFocus={() => (focused.current = true)}
        onBlur={finish}
        onChange={(e) => {
          const title = e.target.value.replace(/[\n[\]]/g, '');
          setText(title);
          patchNote(note.id, () => ({ title: title.trim() || UNTITLED, edited: Date.now() }));
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onDone();
        }}
        className="placeholder:text-tertiary col-start-1 row-start-1 resize-none overflow-hidden bg-transparent pb-[0.15em] outline-none"
      />
    </h1>
  );
}

function Tags({ note }: { note: Note }) {
  const [text, setText] = useState('');
  const put = () => {
    const tag = cleanTag(text);
    setText('');
    if (tag) patchNote(note.id, (n) => (n.tags.includes(tag) ? {} : { tags: [...n.tags, tag], edited: Date.now() }));
  };
  return (
    <>
      {note.tags.map((tag) => (
        <span key={tag} className="bg-inset text-secondary rounded-chip flex items-center gap-1 py-1.5 pr-1.5 pl-3 text-[13px]/[1.4] font-medium">
          #{tag}
          <button
            type="button"
            aria-label={`Remove the tag ${tag}`}
            title="Remove"
            onClick={() => patchNote(note.id, (n) => ({ tags: n.tags.filter((t) => t !== tag), edited: Date.now() }))}
            className="hover:text-primary cursor-pointer p-0.5"
          >
            <X size={14} />
          </button>
        </span>
      ))}
      <input
        aria-label="Add a tag"
        placeholder="Add a tag"
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={put}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ',') return;
          e.preventDefault();
          put();
        }}
        className="placeholder:text-tertiary w-[88px] rounded-[4px] bg-transparent text-[13px]/[1.4] font-medium"
      />
    </>
  );
}

/** Other notes with a [[link]] to this one. */
function LinkedFrom({ note, onOpen }: { note: Note; onOpen: (id: string) => void }) {
  const { items = [] } = noteList.use();
  const from = items.filter((n) => n.id !== note.id && n.body.toLowerCase().includes(`[[${note.title.toLowerCase()}]]`));
  if (from.length === 0) return null;
  return (
    <p className="text-tertiary flex flex-wrap items-center gap-2 pt-2 text-[13px]/[1.4] font-medium">
      Linked from
      {from.map((n) => <Chip key={n.id} selected={false} aria-pressed={undefined} onClick={() => onOpen(n.id)}>{n.title}</Chip>)}
    </p>
  );
}

function Toolbar({ editor, onLink }: { editor: Editor; onLink: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      heading: e.isActive('heading'), bold: e.isActive('bold'), italic: e.isActive('italic'), list: e.isActive('bulletList'),
      tasks: e.isActive('taskList'), quote: e.isActive('blockquote'), code: e.isActive('codeBlock') || e.isActive('code'), link: e.isActive('link'),
      table: e.isActive('table'),
    }),
  });
  const chain = () => editor.chain().focus();
  const tile = (name: string, Icon: LucideIcon, active: boolean, run: () => void) => (
    <button
      type="button"
      aria-label={name}
      aria-pressed={active}
      title={name}
      // Keeps the selection in the note.
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      className={`rounded-tile grid size-11 cursor-pointer place-items-center border ${
        active ? 'bg-accent-soft border-accent text-accent' : 'text-secondary hover:text-primary border-transparent'
      }`}
    >
      <Icon size={20} />
    </button>
  );
  return (
    <div className="sticky top-0 z-10 flex flex-col items-center gap-2 px-4 pt-6 pb-2">
      <div role="toolbar" aria-label="Formatting" className="bg-surface border-subtle rounded-card flex flex-wrap justify-center border p-1">
        {tile('Heading', Hash, on.heading, () => chain().toggleHeading({ level: 2 }).run())}
        {tile('Bold', Bold, on.bold, () => chain().toggleBold().run())}
        {tile('Italic', Italic, on.italic, () => chain().toggleItalic().run())}
        {tile('List', List, on.list, () => chain().toggleBulletList().run())}
        {tile('Checklist', ListChecks, on.tasks, () => chain().toggleTaskList().run())}
        {tile('Quote', Quote, on.quote, () => chain().toggleBlockquote().run())}
        {/* Some words become code in the line. Otherwise the whole line becomes a block. */}
        {tile('Code', Code, on.code, () => (editor.state.selection.empty || editor.isActive('codeBlock') ? chain().toggleCodeBlock() : chain().toggleCode()).run())}
        {tile('Link', Link, on.link, onLink)}
        {tile('Picture', Image, false, () => picker.current?.click())}
        <input
          ref={picker}
          type="file"
          accept={Object.keys(EXTENSION).join()}
          multiple
          hidden
          onChange={(e) => {
            addImages(editor, e.target.files ?? []);
            e.target.value = '';
          }}
        />
      </div>
      {on.table && (
        <div role="group" aria-label="Table" onMouseDown={(e) => e.preventDefault()} className="flex flex-wrap justify-center gap-2">
          <Chip selected={false} aria-pressed={undefined} onClick={() => chain().addRowAfter().run()}>Add row</Chip>
          <Chip selected={false} aria-pressed={undefined} onClick={() => chain().addColumnAfter().run()}>Add column</Chip>
          <Chip selected={false} aria-pressed={undefined} onClick={() => chain().deleteRow().run()}>Remove row</Chip>
          <Chip selected={false} aria-pressed={undefined} onClick={() => chain().deleteColumn().run()}>Remove column</Chip>
          <Chip selected={false} aria-pressed={undefined} onClick={() => chain().deleteTable().run()}>Remove table</Chip>
        </div>
      )}
    </div>
  );
}

function LinkDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const old: string = editor.getAttributes('link').href ?? '';
  const [address, setAddress] = useState(old);
  const [error, setError] = useState('');
  return (
    <Dialog
      title={old ? 'Edit link' : 'Add link'}
      action="Save link"
      width={460}
      extra={
        old && (
          <Button
            look="ghost"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              onClose();
            }}
          >
            Remove link
          </Button>
        )
      }
      onSave={() => {
        const href = toUrl(address);
        if (!href) {
          setError('That is not a web address. Copy it from the address bar.');
          return false;
        }
        const chain = editor.chain().focus();
        // With nothing selected, the address is its own text.
        if (editor.state.selection.empty && !old) chain.insertContent({ type: 'text', text: address.trim(), marks: [{ type: 'link', attrs: { href } }] }).run();
        else chain.extendMarkRange('link').setLink({ href }).run();
      }}
      onClose={onClose}
    >
      <Field
        label="Address"
        help="Hold Ctrl or ⌘ and click a link to open it"
        error={error}
        autoFocus
        inputMode="url"
        value={address}
        onChange={(value) => {
          setAddress(value);
          setError('');
        }}
      />
    </Dialog>
  );
}
