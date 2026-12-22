import { Link } from '@tanstack/react-router';
import { Calendar, CalendarDays, GitPullRequest, ListChecks, NotebookPen } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { calendarOptions, eventsOn, monthName } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { deskOptions } from '@/lib/desk';
import { add } from '@/lib/list';
import { newId } from '@/lib/lists';
import { newNote, noteList } from '@/lib/notes';
import { finish, groupTasks, open, reopen, type Task, taskList } from '@/lib/tasks';
import { formatMinutes } from '@/lib/time';
import { useToolsOn } from '@/lib/tools';
import { useDesk, useDeskSignedIn } from '@/lib/use-desk';
import { useNow } from '@/lib/use-now';
import type { Panel } from '@/lib/widgets';
import { EventRow } from '../calendar/EventRow';
import { MiniMonth } from '../calendar/MiniMonth';
import { useCalendar } from '../calendar/use-calendar';
import { LocalServers, PullRow } from '../desk/DeskPage';
import { Checkbox } from '../ui/Checkbox';

const MUTED = 'text-tertiary text-[13px]/[1.4] font-medium';
// Underlined, as colour alone does not set a link apart from the words around it.
const LINK = 'text-accent font-medium underline underline-offset-2 hover:decoration-2';

/** The frame every pinned panel shares: a small heading, then what it holds. */
export function PanelFrame({ title, icon, aside, children }: { title: string; icon: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="bg-surface border-subtle rounded-card hover:border-strong animate-fade-in flex flex-col gap-1.5 border p-4 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm/[1.4] font-semibold">
          {icon}
          {title}
        </h2>
        {aside && <span className={MUTED}>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

const icon = (Icon: typeof Calendar) => <Icon size={16} className="text-secondary shrink-0" aria-hidden />;

function MonthPanel() {
  const now = useNow();
  const options = calendarOptions.use();
  const { events } = useCalendar();
  return (
    <PanelFrame title={monthName(now)} icon={icon(Calendar)}>
      <MiniMonth style={options.style} month={now} today={now} events={events} options={options} rowHeight={30} />
    </PanelFrame>
  );
}

function AgendaPanel() {
  const now = useNow();
  const { hour24 } = clockStore.use();
  const { events } = useCalendar();
  const today = eventsOn(events, now);
  const at = (t: number) => {
    const d = new Date(t);
    return formatMinutes(d.getHours() * 60 + d.getMinutes(), hour24);
  };
  return (
    <PanelFrame title="Today" icon={icon(CalendarDays)} aside={today.length === 1 ? '1 event' : `${today.length} events`}>
      {today.length === 0 ? (
        <p className={`${MUTED} py-1`}>Nothing planned today. <Link to="/calendar" className={LINK}>Open the calendar</Link></p>
      ) : (
        <ul>
          {today.slice(0, 5).map((e) => (
            <EventRow key={e.id} event={e} now={now.getTime()} title={e.title} time={e.allDay ? 'All day' : e.end > e.start ? `${at(e.start)} to ${at(e.end)}` : at(e.start)} />
          ))}
        </ul>
      )}
    </PanelFrame>
  );
}

function TasksPanel() {
  const now = useNow();
  const { hour24 } = clockStore.use();
  const { items = [] } = taskList.use();
  const today = groupTasks(items, now).today;
  const left = open(today).length;
  const tick = (task: Task, done: boolean) =>
    taskList.update((all) => (done ? finish(all, task.id, new Date(), newId()) : reopen(all, task.id)));
  const when = (t: Task) => {
    if (t.done) return 'Done';
    return t.time === undefined ? 'Today' : formatMinutes(t.time, hour24);
  };
  return (
    <PanelFrame title="Tasks" icon={icon(ListChecks)} aside={`${left} left`}>
      {today.length === 0 ? (
        <p className={`${MUTED} py-1`}>Nothing left today. <Link to="/tasks" className={LINK}>Add a task</Link></p>
      ) : (
        <ul className="flex flex-col">
          {today.slice(0, 6).map((t) => (
            <li key={t.id} className="flex items-center gap-2.5 py-1.5">
              <Checkbox label={t.title} checked={!!t.done} onChange={(done) => tick(t, done)} />
              <span className={`min-w-0 flex-1 truncate text-sm/[1.4] ${t.done ? 'text-tertiary line-through' : ''}`}>{t.title}</span>
              <span className={`${MUTED} shrink-0`}>{when(t)}</span>
            </li>
          ))}
        </ul>
      )}
    </PanelFrame>
  );
}

function PullsPanel() {
  const signedIn = useDeskSignedIn();
  const desk = useDesk();
  const pulls = desk.data?.mine ?? [];
  return (
    <PanelFrame title="Pull requests" icon={icon(GitPullRequest)}>
      {!signedIn ? (
        <p className={`${MUTED} py-1`}>Connect GitHub on the <Link to="/desk" className={LINK}>developer desk</Link> to see yours here.</p>
      ) : !desk.data ? (
        <p className={`${MUTED} py-1`}>{desk.error ? 'GitHub did not answer. The desk looks again by itself.' : 'Asking GitHub…'}</p>
      ) : pulls.length === 0 ? (
        <p className={`${MUTED} py-1`}>You have no open pull requests.</p>
      ) : (
        <ul>{pulls.slice(0, 4).map((p) => <PullRow key={p.url} pull={p} />)}</ul>
      )}
    </PanelFrame>
  );
}

function ServersPanel() {
  const { ports } = deskOptions.use();
  return <LocalServers ports={ports} />;
}

/** The quick note's file, so it is the same note on every computer. */
export const QUICK_NOTE = 'scratch.md';
const WAIT = 600;

function NotePanel() {
  const { items } = noteList.use();
  const note = items?.find((n) => n.file === QUICK_NOTE);
  const [text, setText] = useState(note?.body ?? '');
  const typing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Changed elsewhere (in Notes, or by sync), it follows, unless someone is typing here.
  useEffect(() => {
    if (!typing.current && note) setText(note.body);
  }, [note?.body]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const save = (body: string) => {
    typing.current = false;
    noteList.update((all) => {
      const had = all.find((n) => n.file === QUICK_NOTE);
      if (had) return all.map((n) => (n.id === had.id ? { ...n, body, edited: Date.now() } : n));
      return add(all, { ...newNote('Quick note'), file: QUICK_NOTE, body });
    });
  };
  return (
    <PanelFrame title="Quick note" icon={icon(NotebookPen)} aside={note ? <Link to="/notes" search={{ note: note.id }} className="hover:text-primary">Open</Link> : undefined}>
      <textarea
        aria-label="Quick note"
        value={text}
        placeholder="Jot something down. It is saved as a note."
        rows={3}
        onChange={(e) => {
          typing.current = true;
          setText(e.target.value);
          clearTimeout(timer.current);
          const body = e.target.value;
          timer.current = setTimeout(() => save(body), WAIT);
        }}
        onBlur={() => {
          if (!typing.current) return;
          clearTimeout(timer.current);
          save(text);
        }}
        className="text-secondary placeholder:text-tertiary w-full resize-none bg-transparent text-sm/[1.5] outline-none"
      />
      <span className={`${MUTED} font-mono`}>notes/{QUICK_NOTE}</span>
    </PanelFrame>
  );
}

const DRAWN: Record<Panel, () => ReactNode> = {
  month: MonthPanel,
  agenda: AgendaPanel,
  tasks: TasksPanel,
  pulls: PullsPanel,
  servers: ServersPanel,
  note: NotePanel,
};

/** The tool a panel needs. One that is turned off hides its panels too. */
const NEEDS: Record<Panel, 'calendar' | 'tasks' | 'desk' | 'notes'> = {
  month: 'calendar', agenda: 'calendar', tasks: 'tasks', pulls: 'desk', servers: 'desk', note: 'notes',
};

export function usePanelOn() {
  const on = useToolsOn();
  return (panel: Panel) => on[NEEDS[panel]];
}

export function PinnedPanel({ panel }: { panel: Panel }) {
  const Drawn = DRAWN[panel];
  return <Drawn />;
}
