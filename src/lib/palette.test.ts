import { describe, expect, it } from 'vitest';
import { activeTheme, DEFAULT_APPEARANCE } from './appearance';
import { matches, readIntents } from './palette';

describe('matches', () => {
  it('needs every word to start a word', () => {
    expect(matches('day nig', 'Switch day and night')).toBe(true);
    expect(matches('dark', 'Switch day and night', ['dark', 'light'])).toBe(true);
    expect(matches('ight', 'Switch day and night')).toBe(false);
    expect(matches('', 'Notes')).toBe(false);
  });
});

describe('readIntents', () => {
  it('reads focus, notes, uuid and tasks', () => {
    expect(readIntents('focus 25')).toEqual([{ kind: 'focus', minutes: 25 }]);
    expect(readIntents('focus')).toEqual([{ kind: 'focus', minutes: undefined }]);
    expect(readIntents('focus 999')).toEqual([{ kind: 'task', text: 'focus 999' }]);
    expect(readIntents('note Sprint ideas')).toEqual([{ kind: 'note', title: 'Sprint ideas' }]);
    expect(readIntents('uuid')).toEqual([{ kind: 'uuid' }]);
    expect(readIntents('todo ship docs friday')).toEqual([{ kind: 'task', text: 'ship docs friday' }]);
    expect(readIntents('webhook retry')).toEqual([{ kind: 'task', text: 'webhook retry' }]);
    expect(readIntents('w')).toEqual([]);
  });
});

describe('switch day and night', () => {
  const pair = { ...DEFAULT_APPEARANCE, mode: 'pair' as const, schedule: 'times' as const, dayStart: '06:00', nightStart: '18:00' };
  const at = (h: number) => new Date(2026, 11, 21, h);
  it('holds until the schedule changes', () => {
    expect(activeTheme(pair, at(10), false, null)).toBe(pair.day);
    expect(activeTheme(pair, at(10), false, null, undefined, 'day')).toBe(pair.night);
    // Night came: the switch made during the day is over.
    expect(activeTheme(pair, at(20), false, null, undefined, 'day')).toBe(pair.night);
    expect(activeTheme(pair, at(20), false, null, undefined, 'night')).toBe(pair.day);
  });
});
