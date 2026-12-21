import { Link } from '@tanstack/react-router';
import { GitPullRequest, Lightbulb, Link2, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { add, insertAt, remove } from '@/lib/list';
import { newId } from '@/lib/lists';
import { ideaList } from '@/lib/ideas';
import { noteList } from '@/lib/notes';
import { allowReminders, REMIND, reminderAt, taskRemind } from '@/lib/reminders';
import { dayText, isLate, PRIORITIES, readLink, reminderText, repeatText, type Step, type Task, taskList, timeText } from '@/lib/tasks';
import { timerOptions } from '@/lib/timer';
import { showToast } from '@/lib/toast';
import { Checkbox } from '../ui/Checkbox';
import { Chip } from '../ui/controls';

interface Props {
  task: Task;
  now: Date;
  hour24: boolean;
  onEdit: () => void;
}

const ICON_BUTTON = 'rounded-tile text-secondary hover:text-primary grid size-[34px] shrink-0 cursor-pointer place-items-center';

/** Everything about one task. The words, steps and reminder can be changed in place. */
export function TaskDetails({ task, now, hour24, onEdit }: Props) {
  /** Works on the task as it is saved, not as it was drawn, so quick changes never undo each other. */
  const change = (patch: (task: Task) => Partial<Task>) =>
    taskList.update((all) => all.map((t) => (t.id === task.id ? { ...t, ...patch(t) } : t)));
  const changeSteps = (next: (steps: Step[]) => Step[]) => change((t) => ({ steps: next(t.steps) }));

  const ref = useRef<HTMLElement>(null);
  const { steps } = task;
  const done = steps.filter((s) => s.done).length;
  const link = task.link && readLink(task.link);
  const { items: notes = [] } = noteList.use();
  const note = notes.find((n) => n.id === task.note);
  const { items: ideas = [] } = ideaList.use();
  const idea = ideas.find((i) => i.id === task.idea);
  const board = idea && ideas.find((i) => i.id === idea.board);
  const day = task.date && [dayText(task.date, now), timeText(task, hour24)].filter(Boolean).join(' ');

  const removeStep = (step: Step) => {
    const index = steps.findIndex((s) => s.id === step.id);
    changeSteps((all) => remove(all, step.id));
    showToast(`${step.title || 'Step'} removed`, () => changeSteps((all) => insertAt(all, step, index)));
    // The button that had the keyboard is gone.
    ref.current?.querySelector<HTMLElement>('[data-add-step]')?.focus();
  };

  return (
    <section ref={ref} aria-label={task.title} className="bg-surface border-subtle rounded-card p-card flex flex-col gap-2.5 border">
      <div className="flex items-start gap-2.5">
        <h2 className="min-w-0 flex-1 text-base/[1.35] font-semibold break-words">{task.title}</h2>
        <button type="button" aria-label={`Edit ${task.title}`} title="Edit" onClick={onEdit} className={`${ICON_BUTTON} -my-1.5`}>
          <Pencil size={18} />
        </button>
      </div>
      <ul className="flex flex-wrap gap-2 empty:hidden">
        {day && <Tag strong>{isLate(task, now) ? `Late, ${day}` : day}</Tag>}
        {task.project && <Tag>{task.project}</Tag>}
        {task.priority !== 'normal' && <Tag>{PRIORITIES[task.priority]} priority</Tag>}
        {task.repeat && <Tag>{repeatText(task.repeat)}</Tag>}
      </ul>

      {/* The hidden copy of the text makes the box as tall as what is in it. */}
      <div className="grid text-[15px]/[1.45]">
        <span aria-hidden className="invisible col-start-1 row-start-1 break-words whitespace-pre-wrap">{task.details}{' '}</span>
        <textarea
          aria-label="Details"
          placeholder="Add details"
          rows={1}
          value={task.details}
          onChange={(e) => {
            const details = e.target.value;
            change(() => ({ details }));
          }}
          className="text-secondary placeholder:text-tertiary col-start-1 row-start-1 resize-none overflow-hidden bg-transparent outline-none focus:text-primary"
        />
      </div>

      <h3 className="text-sm/[1.4] font-medium">{steps.length > 0 ? `Steps, ${done} of ${steps.length}` : 'Steps'}</h3>
      <ul>
        {steps.map((step) => (
          <li key={step.id} className="group py-row flex items-center gap-2.5">
            <Checkbox
              label={step.title}
              checked={step.done}
              onChange={(on) => changeSteps((all) => all.map((s) => (s.id === step.id ? { ...s, done: on } : s)))}
            />
            <input
              aria-label="Step"
              value={step.title}
              onChange={(e) => {
                const title = e.target.value;
                changeSteps((all) => all.map((s) => (s.id === step.id ? { ...s, title } : s)));
              }}
              // An emptied step is a removed one.
              onBlur={() => !step.title.trim() && changeSteps((all) => remove(all, step.id))}
              className={`min-w-0 flex-1 truncate bg-transparent text-[15px]/[1.45] outline-none ${step.done ? 'text-tertiary' : ''}`}
            />
            <button
              type="button"
              aria-label={`Remove ${step.title}`}
              title="Remove"
              onClick={() => removeStep(step)}
              className={`${ICON_BUTTON} -my-1.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100`}
            >
              <Trash2 size={18} />
            </button>
          </li>
        ))}
        <li><AddStep onAdd={(title) => changeSteps((all) => add(all, { id: newId(), title, done: false }))} /></li>
      </ul>

      {(link || task.date || note || board) && <hr className="border-subtle" />}
      {link && (
        <a href={task.link} target="_blank" rel="noreferrer" className="py-row group flex items-center gap-2.5">
          {link.kind === 'pull' ? <GitPullRequest size={18} className="text-secondary shrink-0" /> : <Link2 size={18} className="text-secondary shrink-0" />}
          <span className="flex min-w-0 flex-col gap-px">
            <span className="truncate text-sm/[1.4] font-medium group-hover:underline">{link.title}</span>
            <span className="text-tertiary truncate font-mono text-xs/[1.5]">{link.detail}</span>
          </span>
        </a>
      )}
      {task.date && <Reminder task={task} now={now} hour24={hour24} onChange={(remind) => change(() => ({ remind, saved: Date.now() }))} />}
      {note && (
        <Link to="/notes" search={{ note: note.id }} className="py-row text-accent flex items-center gap-2 self-start text-sm/[1.4] font-medium hover:underline">
          <NotebookPen size={18} className="text-secondary shrink-0" />
          {note.title}
        </Link>
      )}
      {board && (
        <Link to="/ideas" search={{ board: board.id }} className="py-row text-accent flex items-center gap-2 self-start text-sm/[1.4] font-medium hover:underline">
          <Lightbulb size={18} className="text-secondary shrink-0" />
          {board.text}
        </Link>
      )}
    </section>
  );
}

function Tag({ strong, children }: { strong?: boolean; children: React.ReactNode }) {
  return (
    <li className={`rounded-chip border px-3 py-1.5 text-[13px]/[1.4] font-medium ${strong ? 'bg-accent-soft border-accent text-accent' : 'bg-inset border-inset text-secondary'}`}>
      {children}
    </li>
  );
}

function AddStep({ onAdd }: { onAdd: (title: string) => void }) {
  const [text, setText] = useState('');
  const save = () => {
    if (text.trim()) onAdd(text.trim());
    setText('');
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="text-secondary py-row flex items-center gap-2.5">
        <Plus size={18} className="mx-px shrink-0" />
        <input
          data-add-step
          aria-label="Add a step"
          placeholder="Add a step"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          className="text-primary placeholder:text-tertiary min-w-0 flex-1 bg-transparent text-[15px]/[1.45] outline-none"
        />
      </label>
    </form>
  );
}

interface ReminderProps {
  task: Task;
  now: Date;
  hour24: boolean;
  onChange: (remind: number | null) => void;
}

function Reminder({ task, now, hour24, onChange }: ReminderProps) {
  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState(false);
  const remind = taskRemind(task, timerOptions.use().tasks);
  const at = reminderAt({ date: task.date!, start: task.time, remind });

  const pick = async (minutes: number | null) => {
    const allowed = minutes === null || (await allowReminders().catch(() => false));
    setRefused(!allowed);
    if (!allowed) return;
    onChange(minutes);
    setOpen(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <button type="button" aria-expanded={open} title="Change the reminder" onClick={() => setOpen(!open)} className="py-row flex cursor-pointer items-center gap-2.5 text-left">
        <i className={`h-8 w-[3px] shrink-0 rounded-[2px] ${at === null ? 'bg-strong' : 'bg-accent'}`} />
        <span className="flex min-w-0 flex-col gap-px font-medium">
          <span className="text-sm/[1.4]">Reminder</span>
          <span className="text-tertiary text-[13px]/[1.4]">{at === null ? 'Never' : reminderText(at, remind!, now, hour24)}</span>
        </span>
      </button>
      {open && (
        <div role="group" aria-label="Remind me" className="flex flex-wrap gap-2">
          {REMIND.map(({ label, minutes }) => (
            <Chip key={label} selected={remind === minutes} onClick={() => void pick(minutes)}>
              {minutes === 0 && task.time === undefined ? 'At 9:00' : label}
            </Chip>
          ))}
        </div>
      )}
      {refused && (
        <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">
          The browser does not allow reminders, so this one was not changed. The task is safe. Pick a time again to be asked again.
        </p>
      )}
    </div>
  );
}
