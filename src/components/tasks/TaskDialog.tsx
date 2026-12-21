import { useId, useState } from 'react';
import { dayKey, fromKey } from '@/lib/calendar';
import { clockStore } from '@/lib/clock';
import { add } from '@/lib/list';
import { newId } from '@/lib/lists';
import { toUrl } from '@/lib/links';
import { byTitle, noteList } from '@/lib/notes';
import {
  blankTask, PRIORITIES, type Priority, projectName, readTaskText, removeTask, type Repeat, type Task, taskList, understoodText, UNITS,
} from '@/lib/tasks';
import { minutes, pad } from '@/lib/time';
import { Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field, inputClass } from '../ui/Field';

interface Props {
  /** Leave out to add a new one. */
  task?: Task;
  projects: string[];
  /** The one being looked at. A new task joins it unless another is typed. */
  project?: string;
  onAdded: (task: Task) => void;
  onClose: () => void;
}

type Choice = 'never' | 'daily' | 'weekly' | 'custom';
const CHOICES: Record<Choice, string> = { never: 'Never', daily: 'Daily', weekly: 'Weekly', custom: 'Custom' };

const choiceOf = (repeat?: Repeat): Choice =>
  !repeat ? 'never' : repeat.every === 1 && repeat.unit === 'day' ? 'daily' : repeat.every === 1 && repeat.unit === 'week' ? 'weekly' : 'custom';

export function TaskDialog({ task, projects, project: current, onAdded, onClose }: Props) {
  const { hour24 } = clockStore.use();
  const [text, setText] = useState(task?.title ?? '');
  const [date, setDate] = useState(task?.date ?? '');
  const [time, setTime] = useState(task?.time === undefined ? '' : `${pad(Math.floor(task.time / 60))}:${pad(task.time % 60)}`);
  const [before, setBefore] = useState(task?.before ?? false);
  const [project, setProject] = useState(task?.project ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'normal');
  // Undefined until someone picks, so it keeps following what is typed.
  const [choice, setChoice] = useState<Choice | undefined>(task && choiceOf(task.repeat));
  const [every, setEvery] = useState(String(task?.repeat?.every ?? 2));
  const [unit, setUnit] = useState<Repeat['unit']>(task?.repeat?.unit ?? 'day');
  const { items: notes = [] } = noteList.use();
  // The one field takes an address or the title of a note. Undefined until changed.
  const [typedLink, setLink] = useState<string>();
  const link = typedLink ?? task?.link ?? notes.find((n) => n.id === task?.note)?.title ?? '';
  const [errors, setErrors] = useState<{ title?: string; date?: string; every?: string; link?: string }>({});
  const listId = useId();
  const noteId = useId();
  const notesId = useId();

  const now = new Date();
  const read = task ? { title: text.trim() } : readTaskText(text, now, projects);
  const day = task ? date : (read.date ?? dayKey(now));
  const picked = choice ?? choiceOf(read.repeat);
  const typedCustom = choice === undefined ? read.repeat : undefined;

  const repeat = (): Repeat | undefined => {
    if (picked === 'never') return undefined;
    const from = day ? { day: fromKey(day).getDate() } : {};
    // A repeat that already has a day keeps it, or one that began on the 31st would lose it in February.
    const kept = task?.repeat?.unit === 'month' && task.date === day ? { day: task.repeat.day } : {};
    if (picked === 'daily') return { every: 1, unit: 'day' };
    if (picked === 'weekly') return { every: 1, unit: 'week' };
    return { ...(typedCustom ?? { every: Number(every), unit }), ...from, ...kept };
  };

  const save = () => {
    const note = byTitle(notes, link);
    const url = link.trim() && !note ? toUrl(link) : undefined;
    const count = Number(every);
    const problems = {
      title: read.title ? undefined : 'Say what it is first.',
      date: !day && (picked !== 'never' || time) ? 'Pick a day, so there is something to count from.' : undefined,
      every: picked === 'custom' && !typedCustom && !(Number.isInteger(count) && count > 0 && count < 1000) ? 'Use a whole number, 1 or more.' : undefined,
      link: url === null ? 'That is not a web address or the title of a note.' : undefined,
    };
    setErrors(problems);
    if (Object.values(problems).some(Boolean)) return false;

    const typed = task
      ? {
          project: project.trim() ? projectName(project.trim(), projects) : undefined,
          time: time ? minutes(time) : undefined,
          before: time && before ? true : undefined,
        }
      : { project: current, time: undefined, before: undefined, ...read };
    const fields = {
      ...typed,
      title: read.title,
      date: day || undefined,
      priority,
      repeat: repeat(),
      link: url ?? undefined,
      // A task can come from a note and still have an address of its own.
      note: note?.id ?? (link.trim() || typedLink === undefined ? task?.note : undefined),
      saved: Date.now(),
    };
    // Only what this dialog shows, so steps and details changed in another tab stay.
    if (task) return taskList.update((all) => all.map((t) => (t.id === task.id ? { ...t, ...fields } : t)));
    const saved: Task = { ...blankTask(), ...fields, id: newId() };
    taskList.update((all) => add(all, saved));
    onAdded(saved);
  };

  return (
    <Dialog
      title={task ? 'Edit task' : 'New task'}
      action={task ? 'Save changes' : 'Add task'}
      width={520}
      remove={task && { label: 'Remove task', onRemove: () => removeTask(task) }}
      onSave={save}
      onClose={onClose}
    >
      <Field
        label="Task"
        help={
          task
            ? undefined
            : read.title
              ? `Understood as: ${understoodText({ ...read, project: ('project' in read && read.project) || current }, day, hour24)}`
              : 'You can type “ship docs friday 5pm #work”'
        }
        error={errors.title}
        value={text}
        spellCheck
        autoFocus
        onChange={setText}
      />
      {task && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" type="date" error={errors.date} value={date} onChange={setDate} />
            <fieldset className="min-w-0">
              <legend className="mb-1.5 text-sm/[1.4] font-medium">Time</legend>
              <div className="flex items-center gap-2">
                <input type="time" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} className={`${inputClass(false)} min-w-0 flex-1`} />
                <Chip selected={before} disabled={!time} title="Due before this time, not at it" onClick={() => setBefore(!before)}>Before</Chip>
              </div>
            </fieldset>
          </div>
          <Field label="Project" list={listId} value={project} onChange={setProject} />
          <datalist id={listId}>
            {projects.map((p) => <option key={p} value={p} />)}
          </datalist>
        </>
      )}
      <Choices label="Priority" options={PRIORITIES} value={priority} onChange={setPriority} />
      <Choices
        label="Repeat"
        options={CHOICES}
        value={picked}
        onChange={(next) => {
          if (typedCustom) {
            setEvery(String(typedCustom.every));
            setUnit(typedCustom.unit);
          }
          setChoice(next);
        }}
      >
        {picked === 'custom' && (
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-secondary text-sm">Every</span>
              <input
                type="number"
                min={1}
                max={999}
                aria-label="How many"
                aria-invalid={!!errors.every}
                aria-describedby={noteId}
                value={typedCustom?.every ?? every}
                onChange={(e) => {
                  if (typedCustom) setUnit(typedCustom.unit);
                  setChoice('custom');
                  setEvery(e.target.value);
                }}
                className={`${inputClass(!!errors.every)} w-20`}
              />
              {Object.entries(UNITS).map(([key, name]) => (
                <Chip
                  key={key}
                  selected={(typedCustom?.unit ?? unit) === key}
                  onClick={() => {
                    if (typedCustom) setEvery(String(typedCustom.every));
                    setChoice('custom');
                    setUnit(key as Repeat['unit']);
                  }}
                >
                  {name}
                </Chip>
              ))}
            </div>
            <p id={noteId} role={errors.every ? 'alert' : undefined} className="text-danger text-[13px]/[1.4] font-medium empty:hidden">{errors.every}</p>
          </div>
        )}
      </Choices>
      <Field
        label="Link a pull request or note"
        help="Paste a web address, or type the title of a note"
        list={notesId}
        error={errors.link}
        value={link}
        onChange={setLink}
      />
      <datalist id={notesId}>
        {notes.map((n) => <option key={n.id} value={n.title} />)}
      </datalist>
    </Dialog>
  );
}

interface ChoicesProps<K extends string> {
  label: string;
  options: Record<K, string>;
  value: K;
  onChange: (value: K) => void;
  children?: React.ReactNode;
}

function Choices<K extends string>({ label, options, value, onChange, children }: ChoicesProps<K>) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-base/[1.35] font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.entries(options) as [K, string][]).map(([key, name]) => (
          <Chip key={key} selected={value === key} onClick={() => onChange(key)}>{name}</Chip>
        ))}
      </div>
      {children}
    </fieldset>
  );
}
