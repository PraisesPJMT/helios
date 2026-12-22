import { useQueryClient } from '@tanstack/react-query';
import { type LinkProps, useNavigate } from '@tanstack/react-router';
import {
  Bookmark, Calendar, Clock, Command, Eye, GitPullRequest, Home, Keyboard, KeyRound, LayoutGrid, Lightbulb, ListChecks, type LucideIcon, NotebookPen, Palette as PaletteIcon,
  Plus, Quote, RefreshCw, Search, MessageSquareText, SunMoon, Terminal, Timer,
} from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { startFocusFor } from '@/lib/commands';
import type { Desk } from '@/lib/desk-github';
import { uuidV4 } from '@/lib/devtools';
import { add, remove } from '@/lib/list';
import { aiList, aiOptions, engineList, newId, searchOptions } from '@/lib/lists';
import { findNotes, newNote, noteList } from '@/lib/notes';
import { closePalette, matches, readIntents, usePalette } from '@/lib/palette';
import { quoteOptions } from '@/lib/quotes';
import { askable, queryUrl, readQuery } from '@/lib/search';
import { keysOf, keysText, type ShortcutId, shortcutStore, stepOf } from '@/lib/shortcuts';
import { open as openTasks, projectsOf, taskFromText, taskList } from '@/lib/tasks';
import { timerOptions } from '@/lib/timer';
import { showToast } from '@/lib/toast';
import { toolOfPath, useToolsOn } from '@/lib/tools';
import { TOOLS } from '../desk/ToolDialog';
import { KeyCap } from '../ui/controls';
import { SiteIcon } from '../ui/SiteIcon';
import { useActions } from './use-actions';

interface Row {
  key: string;
  icon: ReactNode;
  title: string;
  /** The small grey words on the right: where it is from, or what to type. */
  code?: string;
  keys?: string;
  run: () => void;
}

interface Section {
  name: string;
  rows: Row[];
}

const MOST_OF_EACH = 2;
const MOST_ACTIONS = 6;

const icon = (Icon: LucideIcon) => <Icon size={18} />;

type To = LinkProps['to'];

/** Places to go, with words they also answer to. */
const PLACES: { title: string; to: To; icon: LucideIcon; also: string[]; shortcut?: ShortcutId }[] = [
  { title: 'Home', to: '/', icon: Home, also: ['clock', 'start'], shortcut: 'home' },
  { title: 'Calendar', to: '/calendar', icon: Calendar, also: ['events', 'month'], shortcut: 'calendar' },
  { title: 'Notes', to: '/notes', icon: NotebookPen, also: ['markdown'], shortcut: 'notes' },
  { title: 'Ideas', to: '/ideas', icon: Lightbulb, also: ['board', 'brainstorm'], shortcut: 'ideas' },
  { title: 'Tasks', to: '/tasks', icon: ListChecks, also: ['todo'], shortcut: 'tasks' },
  { title: 'Timer and alarms', to: '/timer', icon: Timer, also: ['focus', 'pomodoro', 'stopwatch', 'countdown'], shortcut: 'timer' },
  { title: 'Developer desk', to: '/desk', icon: Terminal, also: ['github', 'pull', 'requests', 'jwt', 'regex', 'snippets'], shortcut: 'desk' },
  { title: 'Appearance settings', to: '/settings/appearance', icon: PaletteIcon, also: ['theme', 'dark', 'light', 'accent', 'colour', 'color'], shortcut: 'settings' },
  { title: 'Clock settings', to: '/settings/clock', icon: Clock, also: ['face', 'arc', '24'] },
  { title: 'Widget settings', to: '/settings/widgets', icon: LayoutGrid, also: ['widgets', 'hide', 'home', 'dock', 'arrange'] },
  { title: 'Search engine settings', to: '/settings/search-engines', icon: Search, also: ['google', 'suggestions'] },
  { title: 'AI link settings', to: '/settings/ai-links', icon: MessageSquareText, also: ['assistant', 'claude', 'chatgpt'] },
  { title: 'Bookmark settings', to: '/settings/bookmarks', icon: Bookmark, also: ['links', 'import'] },
  { title: 'Quote settings', to: '/settings/quotes', icon: Quote, also: [] },
  { title: 'Calendar settings', to: '/settings/calendar', icon: Calendar, also: ['ics', 'google'] },
  { title: 'Timer settings', to: '/settings/timer', icon: Timer, also: ['sound', 'quiet', 'break'] },
  { title: 'Developer desk settings', to: '/settings/desk', icon: Terminal, also: ['ports', 'tools'] },
  { title: 'Storage and sync', to: '/settings/storage', icon: RefreshCw, also: ['folder', 'github', 'drive', 'backup', 'export'] },
  { title: 'Shortcuts', to: '/settings/shortcuts', icon: Keyboard, also: ['keys', 'keyboard'] },
];

export function Palette() {
  const { open, text: start } = usePalette();
  if (!open) return null;
  return <PaletteDialog start={start} />;
}

function PaletteDialog({ start }: { start: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const listId = useId();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [text, setText] = useState(start);
  const [selected, setSelected] = useState(0);
  const changed = shortcutStore.use();
  const { items: notes = [] } = noteList.use();
  const { items: tasks = [] } = taskList.use();
  const { items: engines = [] } = engineList.use();
  const { items: assistants = [] } = aiList.use();
  const { ask: askOn } = aiOptions.use();
  const { newTab } = searchOptions.use();
  const { focus: focusMinutes } = timerOptions.use();
  const act = useActions();
  const on = useToolsOn();
  const { onHome: quotesOn } = quoteOptions.use();
  useEffect(() => ref.current?.showModal(), []);

  const close = () => ref.current?.close();
  /** Runs a row, then closes, so focus goes back where it was before anything moves. */
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const go = (to: To, search?: Record<string, string>) => run(() => void navigate({ to, search } as never));
  const keys = (id: ShortcutId) => keysText(keysOf(id, changed)) || undefined;
  const openUrl = (url: string, inNewTab: boolean) => (inNewTab ? window.open(url, '_blank', 'noopener') : location.assign(url));

  const typed = text.trim();
  const query = readQuery(text, engines, undefined, askOn ? askable(assistants) : undefined);
  const sections: Section[] = [];

  // ---- Your work
  if (typed.length >= 2) {
    const wanted = typed.toLowerCase();
    const desk = client.getQueryData<Desk>(['desk', 'pulls']);
    const pulls = desk && on.desk ? [...desk.reviews, ...desk.mine.filter((m) => !desk.reviews.some((r) => r.url === m.url))] : [];
    const rows: Row[] = [
      ...(on.notes ? findNotes(notes, typed) : []).slice(0, MOST_OF_EACH).map((n): Row => ({
        key: `note ${n.id}`, icon: icon(NotebookPen), title: n.title, code: 'note', run: go('/notes', { note: n.id }),
      })),
      ...pulls.filter((p) => matches(wanted, p.title, [p.repo, String(p.number)])).slice(0, MOST_OF_EACH).map((p): Row => ({
        key: `pull ${p.url}`, icon: icon(GitPullRequest), title: p.title, code: `${p.repo} #${p.number}`, run: run(() => void window.open(p.url, '_blank', 'noopener')),
      })),
      ...(on.tasks ? openTasks(tasks) : []).filter((t) => matches(wanted, t.title, t.project ? [t.project] : [])).slice(0, MOST_OF_EACH).map((t): Row => ({
        key: `task ${t.id}`, icon: icon(ListChecks), title: t.title, code: 'task', run: go('/tasks', { task: t.id }),
      })),
    ];
    if (rows.length > 0) sections.push({ name: 'Your work', rows });
  }

  // ---- Search with. A typed short code puts its engine first, and is not searched for.
  if (typed) {
    const coded = !query.ask && query.words !== typed;
    const words = query.ask || coded ? query.words : typed;
    const first = coded ? query.engine : undefined;
    const ordered = first ? [first, ...engines.filter((e) => e !== first)] : engines;
    const rows: Row[] = ordered.slice(0, 9).map((e, i): Row => ({
      key: `engine ${e.id}`, icon: <SiteIcon url={e.url} size={18} />, title: `Search ${e.name}`, code: e.code, keys: keysText(`Mod+${i + 1}`),
      run: run(() => openUrl(queryUrl({ engine: e, words })!, newTab)),
    }));
    if (query.ask && words) {
      const url = queryUrl(query);
      if (url) rows.unshift({ key: 'ask', icon: icon(MessageSquareText), title: `Ask ${query.ask.name}`, code: 'ai', run: run(() => openUrl(url, aiOptions.get().newTab)) });
    }
    if (words) sections.push({ name: 'Search with', rows });
  }

  // ---- Actions
  const actions: Row[] = [];
  const intents = readIntents(text);
  let newTask: Row | undefined;
  const intentTool = { focus: on.timer, task: on.tasks, note: on.notes, uuid: true };
  for (const intent of intents.filter((i) => intentTool[i.kind])) {
    if (intent.kind === 'focus') {
      const minutes = intent.minutes ?? focusMinutes;
      actions.push({ key: 'focus', icon: icon(Timer), title: `Start ${minutes} minute focus`, code: `focus ${minutes}`, run: run(() => startFocusFor(minutes)) });
    } else if (intent.kind === 'task') {
      newTask = {
        key: 'task', icon: icon(Plus), title: `New task “${intent.text}”`, code: 'todo',
        run: run(() => {
          const task = taskFromText(intent.text, new Date(), projectsOf(taskList.get()), newId());
          if (!task) return;
          taskList.update((all) => add(all, task));
          showToast(`${task.title} added`, () => taskList.update((all) => remove(all, task.id)));
        }),
      };
    } else if (intent.kind === 'note') {
      actions.push({
        key: 'note', icon: icon(NotebookPen), title: `New note “${intent.title}”`, code: 'note',
        run: run(() => {
          const note = newNote(intent.title);
          noteList.update((all) => add(all, note));
          void navigate({ to: '/notes', search: { note: note.id } });
        }),
      });
    } else {
      actions.push({
        key: 'uuid', icon: icon(KeyRound), title: 'Generate UUID', code: 'uuid',
        run: run(() => {
          const id = uuidV4();
          void navigator.clipboard.writeText(id).then(() => showToast(`${id} copied`), () => showToast(id));
        }),
      });
    }
  }
  const commandTool: Record<string, boolean> = { 'new-note': on.notes, 'new-task': on.tasks, 'focus-toggle': on.timer, quote: quotesOn };
  const commands: (Row & { also?: string[] })[] = [
    { key: 'new-note', icon: icon(NotebookPen), title: 'New note', keys: keys('newNote'), also: ['write'], run: run(act.newNote) },
    { key: 'new-task', icon: icon(Plus), title: 'New task', keys: keys('newTask'), also: ['todo', 'add'], run: run(act.newTask) },
    { key: 'focus-toggle', icon: icon(Timer), title: 'Start or pause timer', keys: keys('focus'), also: ['focus', 'pomodoro'], run: run(act.focus) },
    { key: 'day-night', icon: icon(SunMoon), title: 'Switch day and night', keys: keys('dayNight'), also: ['dark', 'light', 'theme'], run: run(act.dayNight) },
    { key: 'hide', icon: icon(Eye), title: 'Hide everything', keys: keys('hide'), also: ['show', 'clock', 'screen', 'share'], run: run(act.hide) },
    { key: 'quote', icon: icon(Quote), title: 'Next quote', keys: keys('quote'), run: run(act.quote) },
    { key: 'help', icon: icon(Keyboard), title: 'Show all shortcuts', keys: keys('help'), also: ['keys', 'keyboard'], run: run(act.help) },
    ...TOOLS.map((tool) => ({ key: `tool ${tool}`, icon: icon(Terminal), title: `${tool} tool`, code: 'desk', also: ['convert', 'quick'], run: go('/desk', { tool }) })),
  ].filter((c) => (c.key.startsWith('tool ') ? on.desk : commandTool[c.key] ?? true));
  const places = PLACES.filter((p) => {
    const tool = toolOfPath(p.to as string);
    return !tool || on[tool];
  }).map((p): Row & { also?: string[] } => ({ key: `go ${p.to}`, icon: icon(p.icon), title: p.title, keys: p.shortcut && keys(p.shortcut), also: p.also, run: go(p.to) }));
  if (typed) {
    const found = [...commands, ...places].filter((c) => matches(typed, c.title, c.also));
    // "todo" in front asks for a task. Without it, any words could be one, so it comes after what they name.
    const todo = /^(todo|task)\s/i.test(typed);
    if (newTask && todo) actions.unshift(newTask);
    actions.push(...found);
    if (newTask && !todo) actions.push(newTask);
    // "focus 25", "uuid" or "json" ask for the action, so Enter does it rather than search for the words.
    const asked = todo || intents.some((i) => i.kind !== 'task') || found.some((c) => c.title.toLowerCase().startsWith(typed.toLowerCase()));
    if (actions.length > 0) sections[asked ? 'unshift' : 'push']({ name: 'Actions', rows: actions.slice(0, MOST_ACTIONS) });
  } else {
    sections.push({ name: 'Go to', rows: places.filter((p) => !p.title.endsWith(' settings') && p.title !== 'Storage and sync') });
    sections.push({ name: 'Actions', rows: commands.filter((c) => !c.key.startsWith('tool ')) });
  }

  const rows = sections.flatMap((s) => s.rows);
  const at = Math.min(selected, Math.max(0, rows.length - 1));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const step = stepOf(e.nativeEvent);
    const engine = step && /^Mod\+([1-9])$/.exec(step)?.[1];
    if (engine) {
      const row = sections.find((s) => s.name === 'Search with')?.rows.filter((r) => r.key.startsWith('engine '))[Number(engine) - 1];
      if (row) {
        e.preventDefault();
        row.run();
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (rows.length) setSelected((at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      rows[at]?.run();
    }
  };

  let index = 0;
  return (
    <dialog
      ref={ref}
      aria-label="Search and commands"
      onClose={closePalette}
      // A press on the dimmed page around it closes it.
      onClick={(e) => e.target === ref.current && close()}
      className="bg-raised text-primary border-strong rounded-card backdrop:bg-inset/80 animate-pop mx-auto mt-[min(133px,12dvh)] max-h-[min(720px,80dvh)] w-[680px] max-w-[calc(100vw-32px)] overflow-hidden border p-0 shadow-xl"
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-center gap-3 px-5 py-[18px]">
          <Command size={20} className="text-secondary shrink-0" />
          <input
            role="combobox"
            aria-label="Search and commands"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={rows.length ? `${listId}-${at}` : undefined}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            value={text}
            placeholder="Search, go somewhere or do something"
            onChange={(e) => {
              setText(e.target.value);
              setSelected(0);
            }}
            onKeyDown={onKeyDown}
            className="placeholder:text-tertiary min-w-0 flex-1 bg-transparent text-[17px]/[1.55] outline-none"
          />
          <KeyCap>esc</KeyCap>
        </div>
        <hr className="border-subtle" />
        <div role="listbox" id={listId} aria-label="Results" className="overflow-y-auto">
          {sections.map((section) => (
            <div key={section.name} role="group" aria-label={section.name} className="flex flex-col gap-0.5 px-2.5 py-3">
              <p aria-hidden className="text-tertiary px-2.5 py-0.5 text-[13px]/[1.4] font-medium">{section.name}</p>
              {section.rows.map((row) => {
                const i = index++;
                const on = i === at;
                return (
                  <div
                    key={row.key}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={on}
                    onPointerMove={() => setSelected(i)}
                    onClick={row.run}
                    className={`rounded-control flex cursor-pointer items-center gap-3 p-2.5 ${on ? 'bg-inset' : ''}`}
                  >
                    <span className={`grid size-[18px] shrink-0 place-items-center ${on ? 'text-primary' : 'text-secondary'}`}>{row.icon}</span>
                    <span className="min-w-0 flex-1 truncate text-sm/[1.4] font-medium">{row.title}</span>
                    {row.code && <span className="text-tertiary shrink-0 font-mono text-xs/[1.5]">{row.code}</span>}
                    {row.keys ? <KeyCap>{row.keys}</KeyCap> : on && <KeyCap>↵</KeyCap>}
                  </div>
                );
              })}
            </div>
          ))}
          {rows.length === 0 && <p className="text-tertiary px-5 py-6 text-sm/[1.4] font-medium">Nothing matches. Add some words, or press Esc.</p>}
        </div>
      </div>
    </dialog>
  );
}
