import { useEffect } from 'react';
import { calendarList, eventList } from './calendar';
import { setAlarm } from './reminders';

/** Keeps the browser's alarm on the next reminder whenever events or calendars change. */
export function useReminders() {
  const { items: events } = eventList.use();
  const { items: calendars } = calendarList.use();
  useEffect(() => {
    // Not in a page opened without the extension, as in tests.
    if (events && calendars) void setAlarm(events, calendars).catch(() => {});
  }, [events, calendars]);
}
