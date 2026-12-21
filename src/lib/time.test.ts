import { describe, expect, it } from 'vitest';
import { formatMinutes, timeWords } from './time';

describe('formatMinutes', () => {
  it('handles both formats, including midnight and noon', () => {
    expect(formatMinutes(1114, true)).toBe('18:34');
    expect(formatMinutes(1114, false)).toBe('6:34 pm');
    expect(formatMinutes(0, false)).toBe('12:00 am');
    expect(formatMinutes(720, false)).toBe('12:00 pm');
    expect(formatMinutes(1440, true)).toBe('00:00');
  });
});

describe('timeWords', () => {
  it('reads the time out', () => {
    expect(timeWords(10, 42, true)).toEqual(['ten', 'forty-two']);
    expect(timeWords(21, 5, false)).toEqual(['nine', 'oh five']);
    expect(timeWords(23, 30, true)).toEqual(['twenty-three', 'thirty']);
    expect(timeWords(0, 0, false)).toEqual(['twelve', 'o’clock']);
  });
});
