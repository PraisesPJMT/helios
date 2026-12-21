import { dayKey } from './calendar';
import { add, type Item } from './list';
import { createList } from './list-store';
import type { Sound } from './sounds';
import { createStore } from './store';
import { pad } from './time';

const MINUTE = 60_000;
const LONG_BREAK = 15;

export const timerOptions = createStore('helios:timer-options', {
  /** Minutes. */
  focus: 25,
  short: 5,
  /** Sessions before a long break, or 0 for never. */
  longAfter: 4,
  autoBreak: true,
  hideHome: false,
  sound: 'bell' as Sound,
  snooze: 5,
  /** Starts off, although Figma shows it on: it needs the browser's permission. */
  tasks: false,
  quiet: false,
  quietFrom: '22:00',
  quietTo: '07:00',
  /** The browser has been asked about notifications once, so starting a timer does not ask again. */
  asked: false,
});
export type TimerOptions = ReturnType<typeof timerOptions.get>;

/** Time that can be paused. Works out from the clock, so it is right after the tab or computer sleeps. */
export interface Run {
  /** When it was last started. Left out while it stands still. */
  since?: number;
  /** Milliseconds counted before that. */
  done: number;
}

export interface TimerState {
  tab: 'focus' | 'countdown' | 'stopwatch';
  focus: {
    phase: 'focus' | 'break';
    run: Run;
    /** Milliseconds. Left out until it starts, so it follows the settings. */
    length?: number;
    session: number;
    task?: string;
    /** When this session first started. */
    began?: number;
    /** When the session before this one began. The count starts over on a new day. */
    last?: number;
    /** A session is over and the person has not said what comes next. */
    finished?: { minutes: number };
  };
  countdown: { name: string; length: number; run: Run };
  stopwatch: { run: Run };
}

const STILL: Run = { done: 0 };

export const timerStore = createStore<TimerState>('helios:timer', {
  tab: 'focus',
  focus: { phase: 'focus', run: STILL, session: 1 },
  countdown: { name: '', length: 5 * MINUTE, run: STILL },
  stopwatch: { run: STILL },
});

/** Focused time. One entry for each session. */
export interface FocusLog extends Item {
  at: number;
  minutes: number;
}
export const focusLog = createList<FocusLog>('focus-log', []);
/** Several open tabs may each notice that a session ended, so an entry is only added once. */
export const logFocus = (entry: FocusLog) => focusLog.update((all) => (all.some((e) => e.id === entry.id) ? all : add(all, entry)));

// ---- Counting

export const elapsed = ({ since, done }: Run, now: number) => done + (since === undefined ? 0 : Math.max(0, now - since));
/** A moment this run's seconds are counted from, for useNow. */
export const beat = ({ since = 0, done }: Run) => since - done;
export const start = (run: Run, now: number): Run => (run.since === undefined ? { ...run, since: now } : run);
export const pause = (run: Run, now: number): Run => ({ done: elapsed(run, now) });
export const isRunning = (run: Run) => run.since !== undefined;
/** When a run reaches its length, or undefined while it stands still. */
const endOf = ({ since, done }: Run, length: number) => (since === undefined ? undefined : since + length - done);

// ---- Focus

export const breakMinutes = (session: number, { short, longAfter }: TimerOptions) =>
  longAfter > 0 && session >= longAfter ? LONG_BREAK : short;

export const nextSession = (session: number, { longAfter }: TimerOptions) => (longAfter > 0 && session >= longAfter ? 1 : session + 1);

export const focusLength = ({ length, phase, session }: TimerState['focus'], options: TimerOptions) =>
  length ?? (phase === 'break' ? breakMinutes(session, options) : options.focus) * MINUTE;

export const isFocusing = ({ focus }: TimerState) => focus.phase === 'focus' && isRunning(focus.run);

type Focus = TimerState['focus'];

export function startFocus(focus: Focus, options: TimerOptions, now: number): Focus {
  return { ...focus, run: start(focus.run, now), length: focusLength(focus, options), began: focus.began ?? now, finished: undefined };
}
export const startBreak = ({ session, task }: Focus, options: TimerOptions, now: number): Focus => ({
  phase: 'break', session, task, run: { since: now, done: 0 }, length: breakMinutes(session, options) * MINUTE, began: now,
});
/** Ready for the next session, but not started. */
export const readyNext = ({ session, task, began }: Focus, options: TimerOptions): Focus => ({
  phase: 'focus', session: nextSession(session, options), task, run: STILL, last: began,
});

/** Moves the timers on to where they should be by now: sessions that ended, breaks that began by themselves. */
export function advance(state: TimerState, options: TimerOptions, now: number): { state: TimerState; log: FocusLog[] } {
  const log: FocusLog[] = [];
  let { focus, countdown } = state;

  for (;;) {
    const end = endOf(focus.run, focusLength(focus, options));
    if (end === undefined || end > now) break;
    if (focus.phase === 'break') {
      focus = readyNext(focus, options);
      break;
    }
    const minutes = focusLength(focus, options) / MINUTE;
    log.push({ id: String(focus.began ?? end), at: end, minutes });
    focus = options.autoBreak ? startBreak(focus, options, end) : { ...focus, run: { done: minutes * MINUTE }, finished: { minutes } };
  }
  const idle = !isRunning(focus.run) && focus.run.done === 0;
  if (idle && focus.last !== undefined && dayKey(new Date(focus.last)) !== dayKey(new Date(now))) focus = { ...focus, session: 1, last: undefined };

  const over = endOf(countdown.run, countdown.length);
  if (over !== undefined && over <= now) countdown = { ...countdown, run: STILL };

  const same = focus === state.focus && countdown === state.countdown;
  return { state: same ? state : { ...state, focus, countdown }, log };
}

export interface Bell {
  id: string;
  at: number;
  title: string;
  message: string;
  sound: Sound;
  /** Rings until it is dismissed. Otherwise it sounds once. */
  stays: boolean;
}

/** What the timers will ring for, so the background worker can do it with no tab open. */
export function timerBells({ focus, countdown }: TimerState, options: TimerOptions, task?: string): Bell[] {
  const bells: Bell[] = [];
  const { sound } = options;
  const ready = `Session ${nextSession(focus.session, options)} is ready when you are.`;
  const end = endOf(focus.run, focusLength(focus, options));
  if (end !== undefined && focus.phase === 'focus') {
    const rest = breakMinutes(focus.session, options);
    const minutes = Math.round(focusLength(focus, options) / MINUTE);
    bells.push({ id: 'focus', at: end, title: `Take ${rest} minutes`, message: focusedText(minutes, task), sound, stays: false });
    if (options.autoBreak) bells.push({ id: 'break', at: end + rest * MINUTE, title: 'Your break is over', message: ready, sound, stays: false });
  } else if (end !== undefined) {
    bells.push({ id: 'break', at: end, title: 'Your break is over', message: ready, sound, stays: false });
  }
  const over = endOf(countdown.run, countdown.length);
  if (over !== undefined) {
    bells.push({ id: 'countdown', at: over, title: countdown.name || 'Countdown', message: 'Time is up', sound, stays: true });
  }
  return bells;
}

/** The next moment something changes by itself. */
export function nextChange({ focus, countdown }: TimerState, options: TimerOptions): number | undefined {
  const ends = [endOf(focus.run, focusLength(focus, options)), endOf(countdown.run, countdown.length)].filter((e) => e !== undefined);
  return ends.length > 0 ? Math.min(...ends) : undefined;
}

// ---- Words

export const focusedText = (minutes: number, task?: string) =>
  `You focused for ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}${task ? ` on “${task}”` : ''}.`;

/** "17:48", or "1:02:30" from an hour up. */
export function countText(ms: number): string {
  const total = Math.floor(ms / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Time left, rounded up so it reaches 00:00 as it rings. */
export const leftText = (ms: number) => countText(Math.max(0, Math.ceil(ms / 1000)) * 1000);

/** "9 h 25 min" */
export function hoursText(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Focused minutes on each of the last seven days, today last. */
export function lastWeek(log: FocusLog[], now: Date): { date: Date; minutes: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i);
    const key = dayKey(date);
    return { date, minutes: log.filter((e) => dayKey(new Date(e.at)) === key).reduce((sum, e) => sum + e.minutes, 0) };
  });
}
