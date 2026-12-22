import { useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { addDays, dayKey, dayName, fromKey, WEEKDAYS } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { announce, dragProps, useDropZone } from '@/lib/drag';
import { add, remove, replace } from '@/lib/list';
import { newId } from '@/lib/lists';
import {
  dueText, finish, type Group as GroupName, GROUP_NAMES, GROUP_ORDER, groupTasks, isLate, moveToGroup, open, projectsOf, readTaskText, reopen, type Task,
  taskFromText, taskList, understoodText,
} from '@/lib/tasks';
import { showToast } from '@/lib/toast';
import { useNow } from '@/lib/use-now';
import { AppRail } from '../AppRail';
import { Checkbox } from '../ui/Checkbox';
import { Button, Chip } from '../ui/controls';
import { StorageProblem } from '../ui/ListManager';
import { TaskDetails } from './TaskDetails';
import { TaskDialog } from './TaskDialog';

export function TasksPage() {
  const now = useNow();
  const { hour24 } = clockStore.use();
  const { items, failed } = taskList.use();
  const navigate = useNavigate();
  const [chosenProject, setProject] = useState<string | null>(null);
  const { task: asked } = useSearch({ from: '/tasks' });
  const [chosen, setChosen] = useState<string | null>(asked ?? null);
  const [editing, setEditing] = useState<{ task?: Task } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const details = useRef<HTMLDivElement>(null);
  // "New task" from a shortcut or the palette.
  useEffect(() => {
    if (asked !== 'new') return;
    setEditing({});
    void navigate({ to: '/tasks', search: {}, replace: true });
  }, [asked]);

  const all = groupTasks(items ?? [], now);
  const shown = [...all.today, ...all.week, ...all.later, ...all.undated];
  const projects = projectsOf(shown);
  // A project goes when its last task does.
  const project = projects.find((p) => p === chosenProject);
  const inProject = (tasks: Task[]) => (project ? tasks.filter((t) => t.project === project) : tasks);
  const { today, week, later, undated } = {
    today: inProject(all.today), week: inProject(all.week), later: inProject(all.later), undated: inProject(all.undated),
  };
  const visible = [...today, ...week, ...later, ...undated];
  const selected = visible.find((t) => t.id === chosen) ?? open(visible)[0] ?? visible[0];

  const select = (id: string) => {
    setChosen(id);
    // In a narrow window the details are further down the page.
    requestAnimationFrame(() => details.current?.scrollIntoView({ block: 'nearest' }));
  };

  const tick = (task: Task, done: boolean) => {
    // Stay on this task, rather than going on to the next open one.
    if (selected) setChosen(selected.id);
    const at = new Date();
    const nextId = newId();
    taskList.update((tasks) => (done ? finish(tasks, task.id, at, nextId) : reopen(tasks, task.id)));
    const left = open(all.today);
    if (done && left.length === 1 && left[0]!.id === task.id) {
      const day = dayKey(addDays(at, 1));
      showToast('That was the last one for today', () => void navigate({ to: '/calendar', search: { day } }), 'Plan tomorrow');
    }
  };

  const groupOf = (task: Task) => GROUP_ORDER.find((g) => all[g].some((t) => t.id === task.id))!;
  /** Moves a task to another card, which gives it another day, with Undo. */
  const moveTo = (task: Task, group: GroupName) => {
    if (groupOf(task) === group) return;
    taskList.update((tasks) => moveToGroup(tasks, task.id, group, new Date()));
    announce(`${task.title} moved to ${GROUP_NAMES[group]}`);
    showToast(`${task.title} moved to ${GROUP_NAMES[group]}`, () => taskList.update((tasks) => replace(tasks, task)));
  };

  const row = (task: Task) => {
    const done = task.done !== undefined;
    const due = dueText(task, now, hour24);
    return (
      <li
        key={task.id}
        data-drag-item
        {...dragProps('task', task.id, { onStart: () => setDragging(task.id), onEnd: () => setDragging(null) })}
        className={`py-row hover:bg-inset/60 -mx-2 flex cursor-grab items-center gap-2.5 rounded-control px-2 transition-[background-color,opacity] active:cursor-grabbing ${dragging === task.id ? 'opacity-40' : ''}`}
      >
        <Checkbox label={task.title} checked={done} onChange={(on) => tick(task, on)} />
        <button
          type="button"
          aria-pressed={task.id === selected?.id}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          title={task.title}
          onClick={() => select(task.id)}
          onKeyDown={(e) => {
            // Alt with up or down moves the task to the card before or after, as dragging it does.
            if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
            e.preventDefault();
            const to = GROUP_ORDER[GROUP_ORDER.indexOf(groupOf(task)) + (e.key === 'ArrowUp' ? -1 : 1)];
            if (to) moveTo(task, to);
            else announce(`${task.title} cannot move further`);
          }}
          className={`min-w-0 flex-1 cursor-pointer truncate text-left text-[15px]/[1.45] ${done ? 'text-tertiary' : ''} ${
            task.id === selected?.id ? 'underline decoration-accent decoration-2 underline-offset-4' : ''
          }`}
        >
          {task.title}
        </button>
        {due && (
          <span className={`shrink-0 text-[13px]/[1.4] font-medium ${isLate(task, now) ? 'text-danger' : 'text-tertiary'}`}>
            {due}
            {isLate(task, now) && <span className="sr-only">, late</span>}
          </span>
        )}
      </li>
    );
  };

  const drop = (id: string, group: GroupName) => {
    const task = items?.find((t) => t.id === id);
    if (task) moveTo(task, group);
  };
  const left = open(today).length;
  return (
    <div className="flex h-dvh">
      <AppRail />
      <main className="min-w-0 flex-1 overflow-y-auto px-10 py-8">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-5">
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-[44px]/[1.1] font-medium tracking-[-0.02em]">Tasks</h1>
            <Button look="primary" onClick={() => setEditing({})}>New task</Button>
          </div>
          {failed && <StorageProblem onRetry={taskList.retry} />}
          {projects.length > 0 && (
            <div role="group" aria-label="Project" className="flex flex-wrap gap-2">
              <Chip selected={!project} onClick={() => setProject(null)}>Everything</Chip>
              {projects.map((p) => (
                <Chip key={p} selected={p === project} onClick={() => setProject(p)}>{p}</Chip>
              ))}
            </div>
          )}

          <div className="grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_440px]">
            <div className="flex min-w-0 flex-col gap-5">
              <Group name="today" onDrop={drop} title="Today" count={left > 0 ? `${left} left` : today.length > 0 ? 'All done' : ''}>
                {items && today.length === 0 && <p className="text-tertiary py-row text-sm/[1.4]">Nothing for today</p>}
                <ul className="flex flex-col gap-1.5">{today.map(row)}</ul>
                <QuickAdd now={now} hour24={hour24} projects={projects} project={project} />
              </Group>
              {([['week', week], ['later', later], ['undated', undated]] as const).map(
                ([name, tasks]) =>
                  // While a task is held, every card shows, so it can be dropped on an empty one.
                  (tasks.length > 0 || dragging) && (
                    <Group key={name} name={name} onDrop={drop} title={GROUP_NAMES[name]} count={tasks.length === 0 ? '' : open(tasks).length || 'All done'}>
                      {tasks.length === 0 && <p className="text-tertiary py-row text-sm/[1.4]">Drop a task here</p>}
                      <ul className="flex flex-col gap-1.5">{tasks.map(row)}</ul>
                    </Group>
                  ),
              )}
            </div>
            {selected && (
              <div ref={details} className="min-w-0">
                <TaskDetails key={selected.id} task={selected} now={now} hour24={hour24} onEdit={() => setEditing({ task: selected })} />
              </div>
            )}
          </div>
        </div>
      </main>
      {editing && (
        <TaskDialog
          {...editing}
          projects={projects}
          project={project}
          onAdded={(task) => {
            setChosen(task.id);
            // Do not add a task out of sight.
            if (project && task.project !== project) setProject(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function Group({ name, title, count, onDrop, children }: { name: GroupName; title: string; count: ReactNode; onDrop: (id: string, group: GroupName) => void; children: ReactNode }) {
  const zone = useDropZone('task', (id) => onDrop(id, name));
  return (
    <section
      {...zone.props}
      aria-label={title}
      className={`bg-surface rounded-card p-card animate-fade-in flex flex-col gap-1.5 border transition-colors ${zone.over ? 'border-accent bg-accent-soft/40' : 'border-subtle'}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="text-base/[1.35] font-semibold">{title}</h2>
        <span className="text-tertiary text-[13px]/[1.4] font-medium">{count}</span>
      </div>
      {children}
    </section>
  );
}

interface QuickAddProps {
  now: Date;
  hour24: boolean;
  projects: string[];
  /** The one being looked at. A new task joins it. */
  project?: string;
}

/** The line at the end of Today. Without a day, a task is for today. */
function QuickAdd({ now, hour24, projects, project }: QuickAddProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const read = readTaskText(text, now, projects);
  const date = read.date ?? dayKey(now);
  const understood = read.date || read.time !== undefined || read.project || read.repeat;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        const at = new Date();
        const task = taskFromText(text, at, projects, newId(), project);
        if (!task) return setError(true);
        const { title } = task;
        taskList.update((all) => add(all, task));
        setText('');
        if (date !== dayKey(at)) {
          const near = date <= dayKey(addDays(at, 6));
          const day = near ? WEEKDAYS[fromKey(date).getDay()] : dayName(fromKey(date));
          showToast(`${title} added for ${day}`, () => taskList.update((all) => remove(all, task.id)));
        }
      }}
      className="flex flex-col"
    >
      <label className="text-secondary py-row flex items-center gap-2.5">
        <Plus size={18} className="shrink-0" />
        <input
          aria-label="Add a task"
          aria-describedby="quick-add-note"
          autoComplete="off"
          placeholder="Add a task. Try “ship docs friday 5pm #work”"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
          }}
          className="text-primary placeholder:text-tertiary min-w-0 flex-1 bg-transparent text-[15px]/[1.45] outline-none"
        />
      </label>
      <p
        id="quick-add-note"
        role={error ? 'alert' : undefined}
        className={`pl-7 text-[13px]/[1.4] font-medium empty:hidden ${error ? 'text-danger' : 'text-tertiary'}`}
      >
        {error ? 'Say what the task is too.' : understood && read.title ? `Understood as: ${understoodText(read, date, hour24)}` : ''}
      </p>
    </form>
  );
}
