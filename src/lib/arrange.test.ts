import { describe, expect, it } from 'vitest';
import { buildWords, type Pull } from './desk-github';
import { arrowStep, dropIndex } from './drag';
import { moveToCorner, placePanel, pinned } from './widgets';

const empty = { left: [], center: [], right: [] };

describe('placing panels', () => {
  it('puts a panel in a column, taking it from wherever it was', () => {
    const a = placePanel(empty, 'month', 'left');
    const b = placePanel(a, 'tasks', 'left', 0);
    expect(b.left).toEqual(['tasks', 'month']);
    const c = placePanel(b, 'month', 'right');
    expect(c).toEqual({ left: ['tasks'], center: [], right: ['month'] });
    expect(pinned(c)).toEqual(['tasks', 'month']);
  });

  it('keeps an index inside the column', () => {
    expect(placePanel(empty, 'note', 'center', 9).center).toEqual(['note']);
    expect(placePanel({ ...empty, left: ['month'] }, 'agenda', 'left', -3).left).toEqual(['agenda', 'month']);
  });
});

describe('corners', () => {
  const start = { ai: 'top-left', quotes: 'top-right', bookmarks: 'bottom-left' } as const;
  it('swaps with the widget already in the corner', () => {
    expect(moveToCorner(start, 'bookmarks', 'top-left')).toEqual({ ai: 'bottom-left', quotes: 'top-right', bookmarks: 'top-left' });
  });
  it('leaves things alone when moved to its own corner', () => {
    expect(moveToCorner(start, 'ai', 'top-left')).toEqual(start);
  });
});

describe('dropping in a list', () => {
  it('counts the item that leaves its place', () => {
    const ids = ['a', 'b', 'c', 'd'];
    // Dropped before "d": "a" leaves first, so it lands at 2.
    expect(dropIndex(ids, 'a', 3)).toBe(2);
    expect(dropIndex(ids, 'd', 1)).toBe(1);
    expect(dropIndex(ids, 'new', 2)).toBe(2);
  });

  it('reads arrow keys', () => {
    expect(arrowStep('ArrowUp')).toBe(-1);
    expect(arrowStep('ArrowRight')).toBe(1);
    expect(arrowStep('ArrowUp', 'x')).toBe(0);
    expect(arrowStep('Enter')).toBe(0);
  });
});

describe('build status on the glance line', () => {
  const pull = (checks: Pull['checks']): Pull => ({ url: '', title: '', repo: '', number: 1, draft: false, sha: '', checks, failing: 0 });
  it('says a failure first, then what runs, then passing', () => {
    expect(buildWords([pull('passing'), pull('failing')])).toEqual({ text: '1 build failing', state: 'failing' });
    expect(buildWords([pull('passing'), pull('running'), pull('running')])?.text).toBe('2 builds are running');
    expect(buildWords([pull('passing')])?.text).toBe('Your build is passing');
    expect(buildWords([pull('none')])).toBeUndefined();
  });
});
