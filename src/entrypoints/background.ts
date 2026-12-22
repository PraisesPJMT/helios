import { BELL_PREFIX, DESK_PREFIX, isReminderAlarm, remind, TASK_PREFIX } from '@/lib/reminders';
import { play, quiet, type Sound } from '@/lib/sounds';

const openTool = (id: string) => {
  void browser.notifications.clear(id);
  // A failed check opens its pull request.
  if (id.startsWith(`${DESK_PREFIX}https://github.com/`)) return void browser.tabs.create({ url: id.slice(DESK_PREFIX.length) });
  const tool = id.startsWith(TASK_PREFIX) ? 'tasks' : id.startsWith(BELL_PREFIX) ? 'timer' : 'calendar';
  void browser.tabs.create({ url: browser.runtime.getURL(`/newtab.html#/${tool}`) });
};
/** The notifications API appears once the person has allowed it. Adding the same listener twice does nothing. */
const listenForClicks = () => browser.notifications?.onClicked.addListener(openTool);

/** Firefox's background is a page and can play sound itself. Chrome's cannot, so it opens a hidden page that can. */
async function ring(sound: Sound, seconds: number) {
  if (sound === 'silent') return;
  if (typeof AudioContext !== 'undefined') return play(sound, seconds);
  if (!(await browser.offscreen.hasDocument())) {
    await browser.offscreen.createDocument({ url: '/ring.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Plays the sound of an alarm' });
  }
  await browser.runtime.sendMessage({ type: 'play', sound, seconds });
}

// Works while no Helios tab is open. Sync does not need it: each new tab catches up.
export default defineBackground(() => {
  const check = () => void remind(ring);
  browser.alarms.onAlarm.addListener(({ name }) => {
    if (isReminderAlarm(name)) check();
  });
  browser.runtime.onMessage.addListener(({ type }: { type: string }) => {
    if (type === 'check') check();
    if (type === 'quiet') quiet();
  });
  // Alarms can be lost when the browser closes, so look again each time it starts.
  browser.runtime.onStartup.addListener(check);
  browser.runtime.onInstalled.addListener(check);
  browser.permissions.onAdded.addListener(listenForClicks);
  listenForClicks();
});
