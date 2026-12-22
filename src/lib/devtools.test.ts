import { describe, expect, it } from 'vitest';
import {
  colourText, decodeJwt, describeCron, diffLines, fromBase64Text, hashText, jsonToTypeScript, nextRuns, readColour, readCron, readJson,
  readTimestamp, relativeTime, testRegex, toBase64Text, uuidV7,
} from './devtools';

const part = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

describe('decodeJwt', () => {
  it('reads the claims and when it runs out', () => {
    const token = `${part({ alg: 'HS256' })}.${part({ sub: '42', role: 'admin', exp: 1798020000 })}.sig`;
    expect(decodeJwt(token)).toEqual({ header: { alg: 'HS256' }, payload: { sub: '42', role: 'admin', exp: 1798020000 }, expires: 1798020000000 });
    expect(decodeJwt(`Bearer ${token}`)).toHaveProperty('payload.sub', '42');
  });
  it('says what is wrong', () => {
    expect(decodeJwt('abc')).toHaveProperty('problem');
    expect(decodeJwt('a.b.c.d.e')).toEqual({ problem: expect.stringContaining('encrypted') });
    expect(decodeJwt('###.###.x')).toHaveProperty('problem');
  });
  it('reads UTF-8', () => {
    const name = btoa(String.fromCharCode(...new TextEncoder().encode('{"name":"Zoë"}')));
    expect(decodeJwt(`${part({})}.${name}.x`)).toHaveProperty('payload.name', 'Zoë');
  });
});

describe('testRegex', () => {
  it('counts matches and groups', () => {
    const r = testRegex('/v(\\d+)\\.(\\d+)\\.(\\d+)/g', 'Released v8.0.4 after v8.0.3');
    expect(r).toMatchObject({ groups: 3, matches: [{ text: 'v8.0.4', groups: ['8', '0', '4'] }, { text: 'v8.0.3' }] });
  });
  it('follows its own flags, and a bare pattern finds all', () => {
    expect(testRegex('/a/', 'aaa')).toMatchObject({ matches: [{ index: 0 }] });
    expect(testRegex('/A/gi', 'aAa')).toMatchObject({ matches: [{}, {}, {}] });
    expect(testRegex('a', 'aaa')).toMatchObject({ matches: [{}, {}, {}] });
  });
  it('does not loop on empty matches', () => {
    expect((testRegex('/x*/g', 'abc') as { matches: unknown[] }).matches).toHaveLength(4);
  });
  it('says what is wrong', () => {
    expect(testRegex('/(/g', 'a')).toHaveProperty('problem');
  });
});

describe('JSON', () => {
  it('says where it broke', () => {
    expect(readJson('{\n  "a": 1,\n}')).toEqual({ problem: expect.stringMatching(/line 3/) });
  });
  it('makes TypeScript', () => {
    const ts = jsonToTypeScript({ id: 42, tags: ['a'], user: { name: 'Ada' }, items: [{ a: 1 }, { a: 2, b: 'x' }], 'odd-key': null });
    expect(ts).toBe(`export interface Root {
  id: number;
  tags: string[];
  user: User;
  items: Item[];
  "odd-key": null;
}

export interface Item {
  a: number;
  b?: string;
}

export interface User {
  name: string;
}
`);
    expect(jsonToTypeScript([1, 'a'])).toBe('export type Root = (number | string)[];\n');
  });
});

describe('diffLines', () => {
  it('finds the fewest changes', () => {
    expect(diffLines('a\nb\nc', 'a\nx\nc\nd')).toEqual([
      { kind: 'same', text: 'a' }, { kind: 'removed', text: 'b' }, { kind: 'added', text: 'x' }, { kind: 'same', text: 'c' }, { kind: 'added', text: 'd' },
    ]);
    expect(diffLines('same', 'same')).toEqual([{ kind: 'same', text: 'same' }]);
  });
});

describe('Base64', () => {
  it('goes both ways, with UTF-8', () => {
    expect(toBase64Text('héllo?>')).toBe('aMOpbGxvPz4=');
    expect(toBase64Text('héllo?>', true)).toBe('aMOpbGxvPz4');
    expect(fromBase64Text('aMOpbGxvPz4')).toEqual({ value: 'héllo?>' });
    expect(fromBase64Text('a b!')).toHaveProperty('problem');
    expect(fromBase64Text('/w==')).toHaveProperty('problem');
  });
});

describe('time', () => {
  it('reads seconds, milliseconds and dates', () => {
    expect(readTimestamp('1798020000')).toBe(1798020000000);
    expect(readTimestamp('1798020000123')).toBe(1798020000123);
    expect(readTimestamp('2026-12-21T09:30:00Z')).toBe(Date.UTC(2026, 11, 21, 9, 30));
    expect(readTimestamp('soon')).toBeUndefined();
  });
  it('says how long ago', () => {
    expect(relativeTime(0, 3 * 86_400_000)).toBe('3 days ago');
    expect(relativeTime(7_200_000, 0)).toBe('in 2 hours');
  });
  it('makes v7 ids in time order', () => {
    const id = uuidV7(Date.UTC(2026, 0, 1));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuidV7(1) < uuidV7(2 ** 40)).toBe(true);
  });
});

describe('colour', () => {
  it('reads hex, rgb and hsl', () => {
    expect(readColour('#c2410c')).toEqual({ r: 194, g: 65, b: 12, a: 1 });
    expect(readColour('#fff8')).toEqual({ r: 255, g: 255, b: 255, a: 0.53 });
    expect(readColour('rgb(194, 65, 12)')).toEqual({ r: 194, g: 65, b: 12, a: 1 });
    expect(readColour('hsl(0 100% 50% / 0.5)')).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
    expect(readColour('blue-ish')).toBeUndefined();
  });
  it('writes all three', () => {
    expect(colourText({ r: 194, g: 65, b: 12, a: 1 })).toEqual({ hex: '#c2410c', rgb: 'rgb(194 65 12)', hsl: 'hsl(17 88% 40%)' });
  });
});

describe('hash', () => {
  it('makes SHA-256', async () => {
    expect(await hashText('abc', 'SHA-256')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('cron', () => {
  const read = (text: string) => {
    const c = readCron(text);
    if ('problem' in c) throw new Error(c.problem);
    return c;
  };
  it('says when it runs', () => {
    expect(describeCron(read('0 9 * * 1-5'))).toBe('At 09:00, on Monday to Friday');
    expect(describeCron(read('*/15 * * * *'))).toBe('Every 15 minutes');
    expect(describeCron(read('@hourly'))).toBe('Every hour, on the hour');
    expect(describeCron(read('30 2 1 jan,jul *'))).toBe('At 02:30, on day 1 of the month, in January and July');
  });
  it('finds the next runs', () => {
    const from = new Date(2026, 11, 18, 10, 0).getTime(); // a Friday
    expect(nextRuns(read('0 9 * * 1-5'), from, 2)).toEqual([new Date(2026, 11, 21, 9, 0).getTime(), new Date(2026, 11, 22, 9, 0).getTime()]);
    expect(nextRuns(read('0 0 29 2 *'), from, 1)).toEqual([new Date(2028, 1, 29).getTime()]);
    expect(nextRuns(read('0 0 1 * 0'), from, 1)).toEqual([new Date(2026, 11, 20).getTime()]);
  });
  it('says what is wrong', () => {
    expect(readCron('* * *')).toHaveProperty('problem');
    expect(readCron('61 * * * *')).toEqual({ problem: expect.stringContaining('minute') });
    expect(readCron('0 0 31 2 *')).not.toHaveProperty('problem');
  });
});
