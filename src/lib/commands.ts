import { appearanceStore, placeStore, scheduledDay, switchStore } from './appearance';
import { askOnce } from './reminders';
import { createStore } from './store';
import { showToast } from './toast';
import { isFocusing, isRunning, pause, start, startFocus, timerOptions, timerStore } from './timer';

/** Everything on Home but the clock is hidden. Kept on this computer. */
export const hiddenStore = createStore('helios:hidden', { hidden: false });

export function toggleHidden() {
  const hidden = !hiddenStore.get().hidden;
  hiddenStore.set({ hidden });
  if (hidden) showToast('Everything but the clock is hidden', () => hiddenStore.set({ hidden: false }), 'Show it');
}

// ---- Next quote: only Home shows one, so only Home listens.

const quoteListeners = new Set<() => void>();
export const onNextQuote = (listener: () => void) => {
  quoteListeners.add(listener);
  return () => void quoteListeners.delete(listener);
};
export const nextQuote = () => quoteListeners.forEach((l) => l());

// ---- Day and night

const systemDark = () => globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

/**
 * A pair switches until its schedule next changes. A single theme has no schedule,
 * so it changes to the other mode, with Undo.
 */
export function switchDayNight(now = new Date()) {
  const a = appearanceStore.get();
  if (a.mode !== 'pair') {
    const mode = a.mode === 'light' ? 'dark' : 'light';
    appearanceStore.set({ mode });
    showToast(`Switched to the ${mode} theme`, () => appearanceStore.set({ mode: a.mode }));
    return;
  }
  const timer = timerStore.get();
  const day = scheduledDay(a, now, systemDark(), placeStore.get().place, isFocusing(timer) ? timer.focus.began : undefined);
  const said = day ? 'day' : 'night';
  const switched = switchStore.get().while === said;
  switchStore.set({ while: switched ? null : said });
  if (!switched) showToast(`${day ? 'Night' : 'Day'} until the schedule changes`, () => switchStore.set({ while: null }));
}

// ---- Timer

const MINUTE = 60_000;

/** Starts focus, or a break that is waiting, or pauses whichever runs. */
export function toggleFocus(now = Date.now()) {
  const options = timerOptions.get();
  const { focus } = timerStore.get();
  if (isRunning(focus.run)) {
    timerStore.set({ focus: { ...focus, run: pause(focus.run, now) } });
    showToast(focus.phase === 'break' ? 'Break paused' : 'Focus paused');
    return;
  }
  void askOnce();
  timerStore.set({ focus: focus.phase === 'break' ? { ...focus, run: start(focus.run, now) } : startFocus(focus, options, now) });
  showToast(focus.phase === 'break' ? 'Break started' : 'Focus started');
}

/** A focus session of this many minutes, from now. A session that is running is left alone. */
export function startFocusFor(minutes: number | undefined, now = Date.now()) {
  const { focus } = timerStore.get();
  if (isRunning(focus.run)) {
    showToast('A session is running already. Pause or reset it first.');
    return false;
  }
  const options = timerOptions.get();
  const length = (minutes ?? options.focus) * MINUTE;
  void askOnce();
  // A new length is a new session. One paused part way is kept going instead, unless a length was asked for.
  const keep = minutes === undefined && focus.phase === 'focus' && focus.run.done > 0;
  const fresh = keep ? focus : { ...focus, phase: 'focus' as const, run: { done: 0 }, length, began: undefined, finished: undefined };
  timerStore.set({ focus: startFocus(fresh, options, now) });
  showToast(`${length / MINUTE} minute focus started`);
  return true;
}
