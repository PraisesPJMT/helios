import { browser } from 'wxt/browser';
import { addDays, type Calendar, type CalendarEvent, dayKey, dayName, fromKey, toOccurrence } from './calendar';
import type { Item } from './list';
import { access } from './list-store';
import type { Task } from './tasks';

export const REMIND = [
  { label: 'At the time', minutes: 0 },
  { label: '10 minutes before', minutes: 10 },
  { label: '1 hour before', minutes: 60 },
  { label: 'Never', minutes: null },
];

const ALARM = 'reminders';
/** An all-day event or a task without a time has no start, so its reminder counts back from 9 in the morning. */
const ALL_DAY_FROM = 9 * 60;

/** Asks the browser to allow notifications. Call it straight from a click. */
export const allowReminders = async () => browser.permissions.request({ permissions: ['notifications'] });

type Timed = Pick<CalendarEvent, 'date' | 'start' | 'remind'>;

export function reminderAt({ date, start = ALL_DAY_FROM, remind }: Timed): number | null {
  if (remind === null) return null;
  return fromKey(date).setMinutes(start) - remind * 60_000;
}

export interface Reminder extends Item {
  title: string;
  at: number;
  /** When it is about, and whether that is a whole day. */
  start: number;
  allDay: boolean;
  /** After this there is no point in showing it. */
  until: number;
}

/** Reminders for the calendars that are shown. Ones already past when saved never count. */
export const eventReminders = (events: CalendarEvent[], calendars: Calendar[] | undefined): Reminder[] =>
  events.flatMap((event) => {
    const at = reminderAt(event);
    const shown = !calendars || calendars.some((c) => c.id === event.calendar && c.shown);
    if (at === null || !shown || at <= event.saved) return [];
    const { start, end, allDay } = toOccurrence(event);
    // A minute's grace, for a reminder at the very end of a short event.
    return [{ id: event.id, title: event.title, at, start, allDay, until: end + 60_000 }];
  });

/** Tells a task's notification from an event's. */
export const TASK_PREFIX = 'task:';

/** Reminders for open tasks. A late one is still worth showing, as the task is not done. */
export const taskReminders = (tasks: Task[]): Reminder[] =>
  tasks.flatMap(({ id, title, date, time, remind, saved, done }) => {
    const at = date ? reminderAt({ date, start: time, remind }) : null;
    if (!date || at === null || done !== undefined || at <= saved) return [];
    const start = fromKey(date).setMinutes(time ?? 0);
    return [{ id: TASK_PREFIX + id, title, at, start, allDay: time === undefined, until: Infinity }];
  });

export const nextReminder = (reminders: Reminder[], now: number): number | null => {
  const times = reminders.map((r) => r.at).filter((at) => at > now);
  return times.length > 0 ? Math.min(...times) : null;
};

/** What to show now: due since the last check, and still worth showing if the browser was closed at the time. */
export const dueReminders = (reminders: Reminder[], last: number, now: number) =>
  reminders.filter(({ at, until }) => at > last && at <= now && until > now);

/** Sets the browser's alarm for the next reminder. The alarm wakes the background worker. */
export async function setAlarm(reminders: Reminder[]) {
  const when = nextReminder(reminders, Date.now());
  if (when === null) await browser.alarms.clear(ALARM);
  else await browser.alarms.create(ALARM, { when });
}

/** Background only: shows what is due, then waits for the next one. */
export async function remind() {
  const now = Date.now();
  const [events = [], calendars, tasks = []] = await Promise.all([
    access<CalendarEvent>('events'), access<Calendar>('calendars'), access<Task>('tasks'),
  ]);
  const reminders = [...eventReminders(events, calendars), ...taskReminders(tasks)];
  let last = 0;
  await access<{ id: string; at: number }>('reminded', (saved) => {
    last = saved?.[0]?.at ?? 0;
    return [{ id: 'last', at: now }];
  });
  if (await browser.permissions.contains({ permissions: ['notifications'] })) {
    for (const { id, title, start, allDay } of dueReminders(reminders, last, now)) {
      const time = new Date(start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const day = dayWord(new Date(start), new Date(now));
      await browser.notifications.create(id, {
        type: 'basic',
        title,
        message: allDay ? (id.startsWith(TASK_PREFIX) ? `Due ${day.toLowerCase()}` : `${day}, all day`) : `${day} at ${time}`,
        iconUrl: browser.runtime.getURL('/icon/128.png'),
      });
    }
  }
  await setAlarm(reminders);
}

/** A late task can be from any day before today. */
const dayWord = (day: Date, now: Date) =>
  dayKey(day) === dayKey(now) ? 'Today' : day > now ? 'Tomorrow' : dayKey(day) === dayKey(addDays(now, -1)) ? 'Yesterday' : dayName(day);

export const isReminderAlarm = (name: string) => name === ALARM;
