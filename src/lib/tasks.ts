import { addDays, dayKey, dayName, fromKey, MONTHS, WEEKDAYS } from './calendar';
import { readEventText } from './event-text';
import { add, type Item, insertAt, remove, replace } from './list';
import { createList } from './list-store';
import { nameFromUrl, shortUrl } from './links';
import { formatMinutes } from './time';
import { showToast } from './toast';

export const PRIORITIES = { normal: 'Normal', high: 'High', low: 'Low' };
export type Priority = keyof typeof PRIORITIES;

export const UNITS = { day: 'Days', weekday: 'Weekdays', week: 'Weeks', month: 'Months' };

export interface Repeat {
  every: number;
  unit: keyof typeof UNITS;
  /** For months: the day it began on, so the 31st comes back after a shorter month. */
  day?: number;
}

export interface Step extends Item {
  title: string;
  done: boolean;
}

export interface Task extends Item {
  title: string;
  project?: string;
  /** "2026-12-21". Left out for a task with no day. */
  date?: string;
  /** Minutes after midnight. */
  time?: number;
  /** Due before the time, rather than at it. */
  before?: boolean;
  priority: Priority;
  repeat?: Repeat;
  /** A web address, such as a pull request. */
  link?: string;
  /** The id of a note it belongs to. */
  note?: string;
  /** The idea on an ideas board it was made from. */
  idea?: string;
  details: string;
  steps: Step[];
  /** Minutes before it is due, or null for never. Left out until chosen, so it follows the timer settings. */
  remind?: number | null;
  /** When it was ticked. Left out while it is open. */
  done?: number;
  /** The next one, made when a repeating task was ticked. */
  next?: string;
  /** When it was last saved, so a reminder that had already passed is not shown late. */
  saved: number;
  /** Its place among the tasks of its day, once it was dragged there. Left out until then. */
  rank?: number;
}

export const taskList = createList<Task>('tasks', []);

export const blankTask = (): Omit<Task, 'id' | 'saved' | 'title'> => ({ priority: 'normal', details: '', steps: [] });

// ---- Reading what was typed

export interface TaskText {
  title: string;
  project?: string;
  date?: string;
  time?: number;
  before?: boolean;
  repeat?: Repeat;
}

const DAYS = WEEKDAYS.join('|');
// Has to begin with a letter, so "PR #482" is left alone.
const TAG = /(?:^|\s)#(\p{L}[\p{L}\d_-]*)/u;
const BEFORE = new RegExp(String.raw`\b(?:by|before)\s+(?=noon\b|\d{1,2}(?::[0-5]\d|\s*(?:am|pm))|today\b|tomorrow\b|(?:next\s+|this\s+)?(?:${DAYS})\b)`, 'i');
const EVERY = new RegExp(String.raw`\bevery\s+(?:(day|weekday|week|month)\b|(?=(?:${DAYS})\b))`, 'i');

/** Uses a project's existing spelling, or starts a new one with a capital. */
export const projectName = (typed: string, projects: string[]) =>
  projects.find((p) => p.toLowerCase() === typed.toLowerCase()) ?? typed.charAt(0).toUpperCase() + typed.slice(1);

/** Reads "Ship docs friday 5pm #work" into a title, a day, a time and a project. */
export function readTaskText(text: string, now: Date, projects: string[] = []): TaskText {
  const tag = TAG.exec(text);
  let rest = tag ? text.replace(tag[0], ' ') : text;
  const every = EVERY.exec(rest);
  if (every) rest = rest.replace(every[0], ' ');
  const before = BEFORE.test(rest);
  const { title, date, start } = readEventText(rest.replace(BEFORE, ''), now);
  // With nothing but a tag, there is no title yet.
  const named = title.replace(/^[\s,]+|[\s,]+$/g, '');
  return {
    title: named,
    ...(tag && { project: projectName(tag[1]!, projects) }),
    ...(date && { date }),
    ...(start !== undefined && { time: start, ...(before && { before }) }),
    ...(every && { repeat: { every: 1, unit: (every[1]?.toLowerCase() ?? 'week') as Repeat['unit'] } }),
  };
}

/** A task from what was typed, for today unless it says a day. Undefined without a title. */
export function taskFromText(text: string, now: Date, projects: string[], id: string, project?: string): Task | undefined {
  const read = readTaskText(text, now, projects);
  if (!read.title) return undefined;
  const date = read.date ?? dayKey(now);
  return {
    ...blankTask(), project, ...read, date, id, saved: now.getTime(),
    ...(read.repeat && { repeat: { ...read.repeat, day: fromKey(date).getDate() } }),
  };
}

// ---- Repeating

const isWeekend = (d: Date) => d.getDay() % 6 === 0;

function step(from: Date, { every, unit, day }: Repeat): Date {
  if (unit === 'day') return addDays(from, every);
  if (unit === 'week') return addDays(from, every * 7);
  if (unit === 'month') {
    const last = new Date(from.getFullYear(), from.getMonth() + every + 1, 0);
    return new Date(last.getFullYear(), last.getMonth(), Math.min(day ?? from.getDate(), last.getDate()));
  }
  let date = from;
  for (let left = every; left > 0; ) if (!isWeekend((date = addDays(date, 1)))) left--;
  return date;
}

/** The next day after both the one it was due and today. A late task does not come back in the past. */
export function nextDate(date: string, repeat: Repeat, now: Date): string {
  let next = step(fromKey(date), repeat);
  while (dayKey(next) <= dayKey(now)) next = step(next, repeat);
  return dayKey(next);
}

export function repeatText({ every, unit }: Repeat): string {
  return every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`;
}

// ---- Ticking

/** Ticks a task. One that repeats leaves its next one behind, open again and with fresh steps. */
export function finish(tasks: Task[], id: string, now: Date, nextId: string): Task[] {
  const task = tasks.find((t) => t.id === id);
  if (!task || task.done !== undefined) return tasks;
  const at = now.getTime();
  if (!task.repeat || !task.date) return replace(tasks, { ...task, done: at });
  const next: Task = {
    ...task,
    id: nextId,
    date: nextDate(task.date, task.repeat, now),
    steps: task.steps.map((s) => ({ ...s, done: false })),
    saved: at,
  };
  return add(replace(tasks, { ...task, done: at, next: nextId }), next);
}

/** Opens a task again. The next one goes, unless it has been changed or ticked since. */
export function reopen(tasks: Task[], id: string): Task[] {
  const task = tasks.find((t) => t.id === id);
  if (!task) return tasks;
  const { done, next, ...open } = task;
  const untouched = tasks.some((t) => t.id === next && t.saved === done && t.done === undefined);
  return replace(untouched ? remove(tasks, next!) : tasks, open);
}

// ---- Groups

export interface Groups {
  /** Due today, or before it and still open. */
  today: Task[];
  /** The six days after today. */
  week: Task[];
  later: Task[];
  undated: Task[];
}

const RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 };
/** The tasks a dragged one is ranked among: those of its day, with every late one counted as today's. */
const bucket = (task: Task, today: string) => (task.date && task.date < today ? today : (task.date ?? ''));
// Ticked tasks keep their place, so a row does not jump away from under the pointer. A task placed
// by hand keeps its place among its day's tasks; the others follow it, by day, priority and time.
const inOrder = (today: string) => (a: Task, b: Task) =>
  bucket(a, today).localeCompare(bucket(b, today)) ||
  (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
  (a.date ?? '').localeCompare(b.date ?? '') ||
  RANK[a.priority] - RANK[b.priority] ||
  (a.time ?? 1440) - (b.time ?? 1440);

/** Sorts tasks into the cards they are shown in. A ticked one stays until the day is over. */
export function groupTasks(tasks: Task[], now: Date): Groups {
  const today = dayKey(now);
  const weekEnd = dayKey(addDays(now, 6));
  const groups: Groups = { today: [], week: [], later: [], undated: [] };
  for (const task of tasks) {
    if (task.done !== undefined && dayKey(new Date(task.done)) !== today) continue;
    if (!task.date) groups.undated.push(task);
    else if (task.date <= today) groups.today.push(task);
    else if (task.date <= weekEnd) groups.week.push(task);
    else groups.later.push(task);
  }
  Object.values(groups).forEach((group: Task[]) => group.sort(inOrder(today)));
  return groups;
}

export const open = (tasks: Task[]) => tasks.filter((t) => t.done === undefined);

export type Group = keyof Groups;
export const GROUP_ORDER: Group[] = ['today', 'week', 'later', 'undated'];
export const GROUP_NAMES: Record<Group, string> = { today: 'Today', week: 'This week', later: 'Later', undated: 'No date' };

/**
 * The day a task gets when it is dragged to another card: today; tomorrow for this week; a week
 * from today for later; none for "No date". A day it already has in that card is kept.
 */
export function dateForGroup(task: Task, group: Group, now: Date): string | undefined {
  const today = dayKey(now);
  const weekEnd = dayKey(addDays(now, 6));
  const date = task.date;
  switch (group) {
    case 'today':
      return today;
    case 'week':
      return date && date > today && date <= weekEnd ? date : dayKey(addDays(now, 1));
    case 'later':
      return date && date > weekEnd ? date : dayKey(addDays(now, 7));
    case 'undated':
      return undefined;
  }
}

/** Moves a task to another card by changing its day. */
export function moveToGroup(tasks: Task[], id: string, group: Group, now: Date, at = Date.now()): Task[] {
  return tasks.map((t) => {
    if (t.id !== id) return t;
    const { date: _, rank: __, ...rest } = t;
    const date = dateForGroup(t, group, now);
    return { ...rest, ...(date && { date }), saved: at };
  });
}

/**
 * Puts a task in a card, just after the task `after`, or before `before`, or at the end. It takes the
 * day of the task it lands beside, so the cards stay sorted by day, and every task of that day is
 * given its place. Ids that are not in the card, or are the task itself, are passed over.
 */
export function placeTask(tasks: Task[], id: string, group: Group, near: { after?: string; before?: string }, now: Date, at = Date.now()): Task[] {
  const task = tasks.find((t) => t.id === id);
  if (!task) return tasks;
  const today = dayKey(now);
  const list = groupTasks(tasks, now)[group].filter((t) => t.id !== id);
  const after = list.findIndex((t) => t.id === near.after);
  const before = list.findIndex((t) => t.id === near.before);
  const index = after >= 0 ? after + 1 : before >= 0 ? before : list.length;
  const beside = list[index - 1] ?? list[index];
  // In Today a late task stays late; one brought in from another card is for today.
  const date =
    group === 'today' ? (task.date && task.date <= today ? task.date : today)
    : group === 'undated' ? undefined
    : (beside?.date ?? dateForGroup(task, group, now));
  const { date: _, ...rest } = task;
  const moved: Task = { ...rest, ...(date && { date }) };
  const order = [...list.slice(0, index), moved, ...list.slice(index)].filter((t) => bucket(t, today) === bucket(moved, today));
  const ranks = new Map(order.map((t, i) => [t.id, i]));
  return tasks.map((t) => {
    const source = t.id === id ? moved : t;
    const rank = ranks.get(t.id);
    if (rank === undefined || (t.id !== id && t.rank === rank)) return t;
    return { ...source, rank, saved: at };
  });
}

/** Every project in use, in the order they first appear. */
export const projectsOf = (tasks: Task[]) => [...new Set(tasks.flatMap((t) => t.project ?? []))];

// ---- Words

export const timeText = ({ time, before }: Pick<Task, 'time' | 'before'>, hour24: boolean) =>
  time === undefined ? '' : `${before ? 'before ' : ''}${formatMinutes(time, hour24)}`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Today", "Yesterday", "Tue" within the week ahead, then "28 Dec", with the year when it is another one. */
export function dayText(date: string, now: Date): string {
  const day = fromKey(date);
  const today = dayKey(now);
  if (date === today) return 'Today';
  if (date === dayKey(addDays(now, -1))) return 'Yesterday';
  if (date > today && date <= dayKey(addDays(now, 6))) return WEEKDAYS[day.getDay()]!.slice(0, 3);
  const year = day.getFullYear() === now.getFullYear() ? '' : ` ${day.getFullYear()}`;
  return `${day.getDate()} ${MONTHS[day.getMonth()]!.slice(0, 3)}${year}`;
}

export const isLate = (task: Task, now: Date) => task.done === undefined && !!task.date && task.date < dayKey(now);

/** What stands at the end of a task's row. */
export function dueText(task: Task, now: Date, hour24: boolean): string {
  const time = timeText(task, hour24);
  const link = task.link ? readLink(task.link).short : undefined;
  if (task.done !== undefined) return capital(time) || link || 'Done';
  if (task.date === dayKey(now) || !task.date) return capital(time) || link || '';
  return [dayText(task.date, now), time].filter(Boolean).join(' ');
}

/** "Ship docs, Friday 25 December 17:00, Work" */
export const understoodText = (read: TaskText, date: string, hour24: boolean) =>
  [
    read.title,
    `${dayName(fromKey(date))} ${timeText(read, hour24)}`.trim(),
    read.repeat && repeatText(read.repeat).toLowerCase(),
    read.project,
  ].filter(Boolean).join(', ');

/** "Today at 13:30, 10 minutes before". One that has passed will not be shown, so say so. */
export function reminderText(at: number, minutesBefore: number, now: Date, hour24: boolean): string {
  const time = new Date(at);
  const day = dayText(dayKey(time), now);
  const before = minutesBefore === 0 ? '' : minutesBefore === 60 ? ', 1 hour before' : `, ${minutesBefore} minutes before`;
  const passed = at <= now.getTime() ? '. This has passed.' : '';
  return `${day} at ${formatMinutes(time.getHours() * 60 + time.getMinutes(), hour24)}${before}${passed}`;
}

/** What a link is, from its address alone. */
export function readLink(url: string): { kind: 'pull' | 'page'; title: string; detail: string; short: string } {
  const pull = /^https?:\/\/[^/]+\/(?:.+\/)?([^/]+)\/(?:pull\/|-\/merge_requests\/)(\d+)/.exec(url);
  if (pull) return { kind: 'pull', title: 'Pull request', detail: `${pull[1]} #${pull[2]}`, short: `PR #${pull[2]}` };
  const name = nameFromUrl(url);
  return { kind: 'page', title: name, detail: shortUrl(url), short: name };
}

// ---- Changing

export function removeTask(task: Task) {
  const index = taskList.get().findIndex((t) => t.id === task.id);
  taskList.update((all) => remove(all, task.id));
  showToast(`${task.title} removed`, () => taskList.update((all) => insertAt(all, task, index)));
}
