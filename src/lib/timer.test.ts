import { describe, expect, it } from 'vitest';
import { type Alarm, alarmDetail, alarmTitle, isOn, nextRing, onceDate, ringsBetween } from './alarms';
import { alarmReminders, dueReminders, isQuiet, taskRemind } from './reminders';
import {
  advance, countText, hoursText, lastWeek, leftText, pause, readyNext, start, startFocus, timerBells, timerOptions, type TimerState, timerStore,
} from './timer';

const MIN = 60_000;
const at = (h: number, m = 0, day = 21) => new Date(2026, 11, day, h, m).getTime(); // the 21st is a Monday
const options = timerOptions.get();
const idle = timerStore.get();
const focusing = (over = options, session = 1): TimerState => ({ ...idle, focus: startFocus({ ...idle.focus, session }, over, at(10)) });

describe('counting', () => {
  it('leaves out the time it was paused', () => {
    const run = start(pause(start({ done: 0 }, at(10)), at(10, 5)), at(11));
    expect(pause(run, at(11, 2)).done).toBe(7 * MIN);
  });
  it('shows time left rounded up, and time passed rounded down', () => {
    expect(leftText(17 * MIN + 47_200)).toBe('17:48');
    expect(leftText(-5)).toBe('00:00');
    expect(countText(62 * MIN + 30_900)).toBe('1:02:30');
    expect(hoursText(565)).toBe('9 h 25 min');
  });
});

describe('focus', () => {
  it('stays as it is until the time is up', () => {
    const state = focusing();
    expect(advance(state, options, at(10, 24)).state).toBe(state);
  });
  it('starts the break by itself, from the moment the session ended', () => {
    const { state, log } = advance(focusing(), options, at(10, 27));
    expect(state.focus).toMatchObject({ phase: 'break', run: { since: at(10, 25) }, length: 5 * MIN });
    expect(log).toEqual([{ id: String(at(10)), at: at(10, 25), minutes: 25 }]);
  });
  it('is ready for the next session when nobody looked for hours', () => {
    const { state, log } = advance(focusing(), options, at(15));
    expect(state.focus).toMatchObject({ phase: 'focus', session: 2, run: { done: 0 } });
    expect(log).toHaveLength(1);
  });
  it('asks first when breaks do not start by themselves', () => {
    const { state } = advance(focusing({ ...options, autoBreak: false }), { ...options, autoBreak: false }, at(11));
    expect(state.focus.finished).toEqual({ minutes: 25 });
    expect(state.focus.run.since).toBeUndefined();
  });
  it('gives a long break after the last session, then starts over', () => {
    const { state } = advance(focusing(options, 4), options, at(10, 26));
    expect(state.focus.length).toBe(15 * MIN);
    expect(readyNext(state.focus, options).session).toBe(1);
  });
  it('counts sessions from one again on a new day', () => {
    const { state } = advance(focusing(), options, at(15));
    expect(advance(state, options, at(18)).state).toBe(state);
    expect(advance(state, options, at(9, 0, 22)).state.focus.session).toBe(1);
  });
  it('rings for the end of the session and of the break after it', () => {
    expect(timerBells(focusing(), options, 'Docs').map((b) => [b.at, b.title, b.message])).toEqual([
      [at(10, 25), 'Take 5 minutes', 'You focused for 25 minutes on “Docs”.'],
      [at(10, 30), 'Your break is over', 'Session 2 is ready when you are.'],
    ]);
  });
  it('counts minutes by day', () => {
    const week = lastWeek([{ id: 'a', at: at(9), minutes: 25 }, { id: 'b', at: at(12), minutes: 5 }, { id: 'c', at: at(9, 0, 14), minutes: 60 }], new Date(at(13)));
    expect(week.map((d) => d.minutes)).toEqual([0, 0, 0, 0, 0, 0, 30]);
  });
});

const alarm = (over: Partial<Alarm> = {}): Alarm => ({
  id: 'a', name: 'Stand-up', time: 685, days: [1, 2, 3, 4, 5], sound: 'bell', onArc: true, on: true, saved: 0, ...over,
});

describe('alarms', () => {
  const now = new Date(at(10, 42));
  it('finds the next time', () => {
    expect(nextRing(alarm(), at(10))).toBe(at(11, 25));
    expect(nextRing(alarm(), at(12, 0, 25))).toBe(at(11, 25, 28)); // Friday to Monday
    expect(nextRing(alarm({ days: [1] }), at(11, 25))).toBe(at(11, 25, 28));
    expect(nextRing(alarm({ on: false }), at(10))).toBeUndefined();
  });
  it('rings once, today or tomorrow, and is then off', () => {
    expect(onceDate({ time: 990 }, now)).toBe('2026-12-21');
    expect(onceDate({ time: 600 }, now)).toBe('2026-12-22');
    const once = alarm({ days: [], date: '2026-12-21', time: 990 });
    expect(isOn(once, at(16))).toBe(true);
    expect(isOn(once, at(16, 30))).toBe(false);
    expect(alarmDetail(once, now, true)).toBe('Today only');
    expect(alarmDetail(once, new Date(at(17)), true)).toBe('Once');
  });
  it('rings every so often, also past midnight', () => {
    const stretch = alarm({ name: 'Stretch', time: 540, every: { minutes: 90, until: 1080 }, days: [0, 1, 2, 3, 4, 5, 6] });
    expect(ringsBetween(stretch, at(0), at(23))).toHaveLength(7);
    expect(alarmTitle(stretch, true)).toBe('Stretch');
    expect(alarmDetail(stretch, now, true)).toBe('Every 90 minutes, 09:00 to 18:00');
    const night = alarm({ time: 1380, every: { minutes: 60, until: 60 }, days: [1] });
    expect(ringsBetween(night, at(22), at(12, 0, 22))).toEqual([at(23), at(0, 0, 22), at(1, 0, 22)]);
  });
  it('says which days', () => {
    expect(alarmTitle(alarm(), true)).toBe('Stand-up, 11:25');
    expect(alarmDetail(alarm(), now, true)).toBe('Weekdays');
    expect(alarmDetail(alarm({ days: [6, 0] }), now, true)).toBe('Weekends');
    expect(alarmDetail(alarm({ days: [0, 3] }), now, true)).toBe('Wed, Sun');
  });
  it('is due once, and not when it was saved after its time', () => {
    const due = (last: number, time: number, over = {}) => dueReminders(alarmReminders([alarm(over)], time), last, time).length;
    expect(due(at(11), at(11, 25))).toBe(1);
    expect(due(at(11, 25), at(11, 26))).toBe(0);
    expect(due(at(8), at(12, 20))).toBe(1);
    expect(due(at(8), at(13))).toBe(0);
    expect(due(at(8), at(11, 40), { saved: at(11, 30) })).toBe(0);
  });
});

describe('settings', () => {
  it('knows quiet hours across midnight', () => {
    const night = { quiet: true, from: '22:00', to: '07:00' };
    expect(isQuiet(night, new Date(at(23)))).toBe(true);
    expect(isQuiet(night, new Date(at(7)))).toBe(false);
    expect(isQuiet({ ...night, quiet: false }, new Date(at(23)))).toBe(false);
  });
  it('reminds about a task at its time, unless the task says otherwise', () => {
    expect(taskRemind({ time: 600 }, true)).toBe(0);
    expect(taskRemind({ time: 600 }, false)).toBeNull();
    expect(taskRemind({}, true)).toBeNull();
    expect(taskRemind({ time: 600, remind: null }, true)).toBeNull();
  });
});
