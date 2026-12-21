import { browser } from 'wxt/browser';
import { type Calendar, type CalendarEvent, toOccurrence } from './calendar';
import { access } from './list-store';

export const REMIND = [
  { label: 'At the time', minutes: 0 },
  { label: '10 minutes before', minutes: 10 },
  { label: '1 hour before', minutes: 60 },
  { label: 'Never', minutes: null },
];

const ALARM = 'reminders';
/** An all-day event has no start, so its reminder counts back from 9 in the morning. */
const ALL_DAY_FROM = 9 * 60;

/** Asks the browser to allow notifications. Call it straight from a click. */
export const allowReminders = async () => browser.permissions.request({ permissions: ['notifications'] });

export function reminderAt(event: CalendarEvent): number | null {
  if (event.remind === null) return null;
  const { start } = toOccurrence({ ...event, start: event.start ?? ALL_DAY_FROM });
  return start - event.remind * 60_000;
}

interface Reminder {
  at: number;
  event: CalendarEvent;
}

/** Reminders still to come, or missed, for the calendars that are shown. Ones already past when saved never count. */
function reminders(events: CalendarEvent[], calendars: Calendar[] | undefined): Reminder[] {
  return events.flatMap((event) => {
    const at = reminderAt(event);
    const shown = !calendars || calendars.some((c) => c.id === event.calendar && c.shown);
    return at !== null && shown && at > event.saved ? [{ at, event }] : [];
  });
}

export const nextReminder = (events: CalendarEvent[], calendars: Calendar[] | undefined, now: number): number | null => {
  const times = reminders(events, calendars).map((r) => r.at).filter((at) => at > now);
  return times.length > 0 ? Math.min(...times) : null;
};

/** What to show now: due since the last check, and not over yet if the browser was closed at the time. */
export const dueReminders = (events: CalendarEvent[], calendars: Calendar[] | undefined, last: number, now: number) =>
  reminders(events, calendars)
    // A minute's grace, for a reminder at the very end of a short event.
    .filter(({ at, event }) => at > last && at <= now && toOccurrence(event).end > now - 60_000)
    .map((r) => r.event);

/** Sets the browser's alarm for the next reminder. The alarm wakes the background worker. */
export async function setAlarm(events: CalendarEvent[], calendars: Calendar[] | undefined) {
  const when = nextReminder(events, calendars, Date.now());
  if (when === null) await browser.alarms.clear(ALARM);
  else await browser.alarms.create(ALARM, { when });
}

/** Background only: shows what is due, then waits for the next one. */
export async function remind() {
  const now = Date.now();
  const [events = [], calendars] = await Promise.all([access<CalendarEvent>('events'), access<Calendar>('calendars')]);
  let last = 0;
  await access<{ id: string; at: number }>('reminded', (saved) => {
    last = saved?.[0]?.at ?? 0;
    return [{ id: 'last', at: now }];
  });
  if (await browser.permissions.contains({ permissions: ['notifications'] })) {
    for (const event of dueReminders(events, calendars, last, now)) {
      const { start, allDay } = toOccurrence(event);
      const time = new Date(start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const day = new Date(start).toDateString() === new Date(now).toDateString() ? 'Today' : 'Tomorrow';
      await browser.notifications.create(event.id, {
        type: 'basic',
        title: event.title,
        message: allDay ? `${day}, all day` : `${day} at ${time}`,
        iconUrl: browser.runtime.getURL('/icon/128.png'),
      });
    }
  }
  await setAlarm(events, calendars);
}

export const isReminderAlarm = (name: string) => name === ALARM;
