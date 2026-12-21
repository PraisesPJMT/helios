import { useEffect } from 'react';
import { calendarList, eventList } from './calendar';
import { eventReminders, setAlarm, taskReminders } from './reminders';
import { taskList } from './tasks';

/** Keeps the browser's alarm on the next reminder whenever events, calendars or tasks change. */
export function useReminders() {
  const { items: events } = eventList.use();
  const { items: calendars } = calendarList.use();
  const { items: tasks } = taskList.use();
  useEffect(() => {
    // Not in a page opened without the extension, as in tests.
    if (events && calendars && tasks) void setAlarm([...eventReminders(events, calendars), ...taskReminders(tasks)]).catch(() => {});
  }, [events, calendars, tasks]);
}
