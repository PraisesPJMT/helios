import { isReminderAlarm, remind } from '@/lib/reminders';

const openCalendar = (id: string) => {
  void browser.notifications.clear(id);
  void browser.tabs.create({ url: browser.runtime.getURL('/newtab.html#/calendar') });
};
/** The notifications API appears once the person has allowed it. Adding the same listener twice does nothing. */
const listenForClicks = () => browser.notifications?.onClicked.addListener(openCalendar);

// Works while no Helios tab is open. Timer alarms and sync will run here too.
export default defineBackground(() => {
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (isReminderAlarm(name)) void remind();
  });
  // Alarms can be lost when the browser closes, so look again each time it starts.
  browser.runtime.onStartup.addListener(() => void remind());
  browser.runtime.onInstalled.addListener(() => void remind());
  browser.permissions.onAdded.addListener(listenForClicks);
  listenForClicks();
});
