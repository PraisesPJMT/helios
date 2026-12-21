import { describe, expect, it } from 'vitest';
import { BUILT_IN, MAX_QUOTE, parseQuotes, quoteAt, quoteStep } from './quotes';

describe('built-in quotes', () => {
  it('are 24, each short enough and only once', () => {
    expect(BUILT_IN).toHaveLength(24);
    expect(new Set(BUILT_IN.map((q) => q.text)).size).toBe(24);
    for (const q of BUILT_IN) expect(q.text.length).toBeLessThanOrEqual(MAX_QUOTE);
  });
});

describe('which quote shows', () => {
  const round = (from: number, shuffle: boolean) => BUILT_IN.map((_, i) => quoteAt(BUILT_IN, from + i, shuffle)!.id);

  it('follows the list order without shuffle, and starts over', () => {
    expect(round(0, false)).toEqual(BUILT_IN.map((q) => q.id));
    expect(quoteAt(BUILT_IN, 24, false)).toBe(BUILT_IN[0]);
  });
  it('shows every quote once per round when shuffled, in a new order each round', () => {
    const [first, second] = [round(24 * 20_000, true), round(24 * 20_001, true)];
    expect(new Set(first).size).toBe(24);
    expect(new Set(second).size).toBe(24);
    expect(first).not.toEqual(second);
    expect(first).not.toEqual(BUILT_IN.map((q) => q.id));
  });
  it('is the same in every tab', () => {
    expect(quoteAt(BUILT_IN, 987_654, true)).toBe(quoteAt(BUILT_IN, 987_654, true));
  });
  it('has nothing to show from an empty list', () => {
    expect(quoteAt([], 5, true)).toBeUndefined();
  });
  it('changes on the half hour, the hour, midnight or each tab', () => {
    const at = (h: number, m: number, day = 21) => new Date(2026, 11, day, h, m);
    expect(quoteStep('half', at(10, 30), 0)).toBe(quoteStep('half', at(10, 29), 0) + 1);
    expect(quoteStep('hour', at(11, 0), 0)).toBe(quoteStep('hour', at(10, 59), 0) + 1);
    expect(quoteStep('day', at(23, 59), 0)).toBe(quoteStep('day', at(0, 0), 0));
    expect(quoteStep('day', at(0, 0, 22), 0)).toBe(quoteStep('day', at(23, 59), 0) + 1);
    expect(quoteStep('tab', at(10, 0), 7)).toBe(7);
  });
});

describe('importing quotes', () => {
  const pairs = (file: string) => parseQuotes(file).quotes.map((q) => [q.text, q.author]);
  it('reads one quote per line', () => {
    expect(pairs('“Less, but better.” — Dieter Rams\r\n\nStay well-read.\nKeep it - simple - Me\nTabbed\tSomeone\n')).toEqual([
      ['Less, but better.', 'Dieter Rams'],
      ['Stay well-read.', ''],
      ['Keep it - simple', 'Me'],
      ['Tabbed', 'Someone'],
    ]);
  });
  it('reads JSON', () => {
    expect(pairs('[{"text":"A","author":"B"},{"quote":"C"},"D",{}]')).toEqual([['A', 'B'], ['C', ''], ['D', '']]);
  });
  it('counts the ones that are too long', () => {
    const { quotes, tooLong } = parseQuotes(`${'x'.repeat(161)}\nshort`);
    expect([quotes.length, tooLong]).toEqual([1, 1]);
  });
});
