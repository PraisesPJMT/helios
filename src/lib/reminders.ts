import { browser } from 'wxt/browser';
import { type Alarm, nextRing, type Ringing, ringsBetween, ringTitle } from './alarms';
import { isWithin } from './appearance';
import { addDays, type Calendar, type CalendarEvent, dayKey, dayName, fromKey, toOccurrence } from './calendar';
import type { Item } from './list';
import { access } from './list-store';
import type { Sound } from './sounds';
import type { Task } from './tasks';
import { minutes } from './time';
import { type Bell, type TimerOptions, timerOptions } from './timer';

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

/** Asks about notifications the first time something is set to ring. It rings whatever the answer, so do not ask again. */
export const askOnce = async () => {
  if (timerOptions.get().asked) return;
  timerOptions.set({ asked: true });
  await allowReminders().catch(() => false);
};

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
  /** Said instead of when it is. */
  message?: string;
  /** A meeting to join from the ringing card. */
  link?: string;
  /** Left out for a reminder without a sound. `stays` rings until it is dismissed. */
  ring?: { sound: Sound; stays: boolean };
}

/** Reminders for the calendars that are shown. Ones already past when saved never count. */
export const eventReminders = (events: CalendarEvent[], calendars: Calendar[] | undefined): Reminder[] =>
  events.flatMap((event) => {
    const at = reminderAt(event);
    const shown = !calendars || calendars.some((c) => c.id === event.calendar && c.shown);
    if (at === null || !shown || at <= event.saved) return [];
    const { start, end, allDay } = toOccurrence(event);
    // A minute's grace, for a reminder at the very end of a short event.
    const reminder: Reminder = { id: event.id, title: event.title, at, start, allDay, until: end + 60_000 };
    // A meeting stays on the page with Join, as an alarm before a meeting does, but makes no sound of its own.
    return [event.link ? { ...reminder, link: event.link, ring: { sound: 'silent', stays: true } } : reminder];
  });

/** Tells a task's notification from an event's. */
export const TASK_PREFIX = 'task:';

/** What a task's own reminder is. Without a choice of its own, a task with a time follows the setting. */
export const taskRemind = ({ remind, time }: Pick<Task, 'remind' | 'time'>, atDue = false) =>
  remind !== undefined ? remind : atDue && time !== undefined ? 0 : null;

/** Reminders for open tasks. A late one is still worth showing, as the task is not done. */
export const taskReminders = (tasks: Task[], atDue?: boolean): Reminder[] =>
  tasks.flatMap((task) => {
    const { id, title, date, time, saved, done } = task;
    const remind = taskRemind(task, atDue);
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

/** What the pages leave for the background worker, which cannot read their settings. */
interface Plan extends Item {
  bells: Bell[];
  tasks: boolean;
  sound: { quiet: boolean; from: string; to: string };
}

/** Saves what the timers will ring for. One that is due but not rung yet stays, whatever the timer does next. */
export const savePlan = (bells: Bell[], { tasks, quiet, quietFrom, quietTo }: TimerOptions, now: number) =>
  access<Plan>('plan', (saved) => {
    const due = (saved?.[0]?.bells ?? []).filter((b) => b.at <= now && b.at > now - LATE);
    const old = due.filter((b) => !bells.some((n) => n.id === b.id && n.at === b.at));
    return [{ id: 'plan', bells: [...bells, ...old], tasks, sound: { quiet, from: quietFrom, to: quietTo } }];
  });

/** An alarm the browser was closed for is still shown for an hour. */
const LATE = 60 * 60_000;
/** Tells what belongs to the timer tool from an event. */
export const BELL_PREFIX = 'bell:';
/** A failed check on a pull request, from the developer desk. The rest of the id is its address. */
export const DESK_PREFIX = 'desk:';

export const alarmReminders = (alarms: Alarm[], now: number): Reminder[] =>
  alarms.flatMap((alarm) => {
    const past = ringsBetween(alarm, Math.max(now - LATE, alarm.saved), now).at(-1);
    const next = nextRing(alarm, Math.max(now, alarm.saved));
    return [past, next].filter((at) => at !== undefined).map((at) => ({
      id: `${BELL_PREFIX}${alarm.id}`, title: ringTitle(alarm), at, start: at, allDay: false, until: at + LATE,
      ring: { sound: alarm.sound, stays: true },
      ...(alarm.link && { link: alarm.link, message: 'Press Join to open the meeting' }),
    }));
  });

const bellReminders = (bells: Bell[]): Reminder[] =>
  bells.map(({ id, title, at, message, sound, stays }) => ({
    id: BELL_PREFIX + id, title, at, start: at, allDay: false, until: at + LATE, message, ring: { sound, stays },
  }));

const snoozeReminders = (ringing: Ringing[]): Reminder[] =>
  ringing.flatMap(({ id, title, message, sound, until, link }) =>
    until === undefined ? [] : [{ id, title, message, at: until, start: until, allDay: false, until: until + LATE, ring: { sound, stays: true }, ...(link && { link }) }],
  );

/** Everything that will ring or remind, as it is saved now. */
async function allReminders(now: number) {
  const [events = [], calendars, tasks = [], alarms = [], ringing = [], plans] = await Promise.all([
    access<CalendarEvent>('events'), access<Calendar>('calendars'), access<Task>('tasks'),
    access<Alarm>('alarms'), access<Ringing>('ringing'), access<Plan>('plan'),
  ]);
  const plan = plans?.[0];
  const reminders = [
    ...eventReminders(events, calendars), ...taskReminders(tasks, plan?.tasks),
    ...alarmReminders(alarms, now), ...bellReminders(plan?.bells ?? []), ...snoozeReminders(ringing),
  ];
  return { reminders, plan };
}

/** Sets the browser's alarm for the next reminder. The alarm wakes the background worker. */
export async function setAlarm() {
  const now = Date.now();
  const when = nextReminder((await allReminders(now)).reminders, now);
  if (when === null) await browser.alarms.clear(ALARM);
  else await browser.alarms.create(ALARM, { when });
}

export const isQuiet = (sound: Plan['sound'] | undefined, now: Date) =>
  !!sound?.quiet && isWithin(now.getHours() * 60 + now.getMinutes(), minutes(sound.from), minutes(sound.to));

const STAYS_FOR = 12 * 60 * 60_000;

/** Background only: shows and rings what is due, then waits for the next one. */
export async function remind(sound: (sound: Sound, seconds: number) => Promise<void>) {
  const now = Date.now();
  const { reminders, plan } = await allReminders(now);
  let last = 0;
  await access<{ id: string; at: number }>('reminded', (saved) => {
    last = saved?.[0]?.at ?? 0;
    return [{ id: 'last', at: now }];
  });
  const due = dueReminders(reminders, last, now).map((r) => ({ ...r, message: r.message ?? whenText(r, new Date(now)) }));

  const staying = due.filter((r) => r.ring?.stays);
  if (staying.length > 0) {
    const cards = staying.map(({ id, title, message, ring, link }) => ({ id, title, message, sound: ring!.sound, at: now, ...(link && { link }) }));
    await access<Ringing>('ringing', (all = []) => [
      ...all.filter((r) => !cards.some((c) => c.id === r.id) && r.at > now - STAYS_FOR),
      ...cards,
    ]);
    const channel = new BroadcastChannel('helios:ringing');
    channel.postMessage(null);
    channel.close();
  }
  const loudest = staying.find((r) => r.ring!.sound !== 'silent') ?? due.find((r) => r.ring);
  if (loudest && !isQuiet(plan?.sound, new Date(now))) {
    // The message must still be shown if the sound cannot play.
    await sound(loudest.ring!.sound, loudest.ring!.stays ? 30 : 4).catch(console.error);
  }

  if (await browser.permissions.contains({ permissions: ['notifications'] })) {
    for (const { id, title, message } of due) {
      await browser.notifications.create(id, { type: 'basic', title, message, iconUrl: browser.runtime.getURL('/icon/128.png') });
    }
  }
  await setAlarm();
}

function whenText({ id, start, allDay }: Reminder, now: Date): string {
  const time = new Date(start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = dayWord(new Date(start), now);
  if (!allDay) return id.startsWith(BELL_PREFIX) ? time : `${day} at ${time}`;
  return id.startsWith(TASK_PREFIX) ? `Due ${day.toLowerCase()}` : `${day}, all day`;
}

/** A late task can be from any day before today. */
const dayWord = (day: Date, now: Date) =>
  dayKey(day) === dayKey(now) ? 'Today' : day > now ? 'Tomorrow' : dayKey(day) === dayKey(addDays(now, -1)) ? 'Yesterday' : dayName(day);

export const isReminderAlarm = (name: string) => name === ALARM;
