import { describe, expect, it } from 'vitest';
import { add, insertAt, move, remove, replace } from './list';

const list = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
const ids = (items: { id: string }[]) => items.map((i) => i.id).join('');

describe('managed lists', () => {
  it('moves an item up and down', () => {
    expect(ids(move(list, 'd', 1))).toBe('adbc');
    expect(ids(move(list, 'a', 2))).toBe('bcad');
  });
  it('stops at both ends, and ignores an item another tab removed', () => {
    expect(ids(move(list, 'b', -1))).toBe('bacd');
    expect(ids(move(list, 'b', 9))).toBe('acdb');
    expect(ids(move(list, 'gone', 0))).toBe('abcd');
  });
  it('puts a removed item back in its place, once', () => {
    const without = remove(list, 'c');
    expect(ids(without)).toBe('abd');
    expect(ids(insertAt(without, { id: 'c' }, 2))).toBe('abcd');
    expect(ids(insertAt(list, { id: 'c' }, 2))).toBe('abcd');
  });
  it('adds at the end and replaces in place', () => {
    expect(ids(add(list, { id: 'e' }))).toBe('abcde');
    expect(replace([{ id: 'a', n: 1 }, { id: 'b', n: 1 }], { id: 'a', n: 2 })).toEqual([{ id: 'a', n: 2 }, { id: 'b', n: 1 }]);
  });
  it('never changes the list it was given', () => {
    move(list, 'a', 3);
    remove(list, 'a');
    expect(ids(list)).toBe('abcd');
  });
});
