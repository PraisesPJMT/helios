import { useEffect } from 'react';
import { browser } from 'wxt/browser';
import { alarmList, ringingList } from './alarms';
import { calendarList, eventList } from './calendar';
import { savePlan, setAlarm } from './reminders';
import { taskList } from './tasks';
import { advance, logFocus, nextChange, timerBells, timerOptions, timerStore } from './timer';

/** Asks the background worker to ring what is due now. Browsers may be up to half a minute late with a short alarm. */
const ringNow = async () => browser.runtime.sendMessage({ type: 'check' });

/** Keeps the timers moving, and the browser's alarm on whatever rings or reminds next. */
export function useReminders() {
  const { items: events } = eventList.use();
  const { items: calendars } = calendarList.use();
  const { items: tasks } = taskList.use();
  const { items: alarms } = alarmList.use();
  const { items: ringing } = ringingList.use();
  const timer = timerStore.use();
  const options = timerOptions.use();
  const task = tasks?.find((t) => t.id === timer.focus.task)?.title;

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const move = () => {
      const now = Date.now();
      const { state, log } = advance(timer, options, now);
      log.forEach(logFocus);
      if (state !== timer) return timerStore.set(state);
      const next = nextChange(timer, options);
      if (next === undefined) return;
      timeout = setTimeout(() => {
        // Not in a page opened without the extension, as in tests.
        void ringNow().catch(() => {});
        move();
      }, Math.max(0, next - now));
    };
    move();
    return () => clearTimeout(timeout);
  }, [timer, options]);

  useEffect(() => {
    if (!events || !calendars || !tasks || !alarms || !ringing) return;
    void savePlan(timerBells(timer, options, task), options, Date.now()).then(setAlarm).catch(() => {});
  }, [events, calendars, tasks, alarms, ringing, timer, options, task]);
}
