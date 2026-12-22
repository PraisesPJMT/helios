/**
 * The developer desk's tools. Everything here runs on this computer and sends nothing.
 * No side effects, so each can be tested alone.
 */

// ---- JWT

export interface Jwt {
  header: unknown;
  payload: Record<string, unknown>;
  /** When it runs out, from `exp`. */
  expires?: number;
}

const fromBase64Url = (part: string) => {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  return new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
};

/** Reads a token. The signature is not checked: that needs the key. */
export function decodeJwt(token: string): Jwt | { problem: string } {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length !== 3 && parts.length !== 5) return { problem: 'A token has three parts joined by dots. This one does not.' };
  if (parts.length === 5) return { problem: 'This token is encrypted, so only the server can read it.' };
  try {
    const header = JSON.parse(fromBase64Url(parts[0]!));
    const payload = JSON.parse(fromBase64Url(parts[1]!));
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return { problem: 'The middle part is not a set of claims.' };
    return { header, payload, ...(typeof payload.exp === 'number' && { expires: payload.exp * 1000 }) };
  } catch {
    return { problem: 'One part is not readable. Check that the whole token was pasted.' };
  }
}

// ---- Regular expressions

export interface RegexResult {
  matches: { index: number; text: string; groups: (string | undefined)[] }[];
  /** Groups in the pattern, whether or not they matched. */
  groups: number;
}

const MAX_MATCHES = 1000;

/** Takes "/a(b)/gi" or a bare pattern, which then finds every match. */
export function testRegex(input: string, text: string): RegexResult | { problem: string } {
  const literal = /^\/(.*)\/([a-z]*)$/s.exec(input.trim());
  const [source, flags] = literal ? [literal[1]!, literal[2]!] : [input, 'g'];
  let re: RegExp;
  try {
    re = new RegExp(source, flags.includes('g') ? flags : `${flags}g`);
  } catch (error) {
    return { problem: (error as Error).message.replace(/^Invalid regular expression: /, '') };
  }
  const groups = new RegExp(`${source}|`, flags.replace(/[gy]/g, '')).exec('')!.length - 1;
  if (source === '') return { matches: [], groups };
  // A bare pattern finds them all. Written with slashes, it follows its own flags.
  const all = !literal || flags.includes('g');
  const matches: RegexResult['matches'] = [];
  for (const m of text.matchAll(re)) {
    matches.push({ index: m.index, text: m[0], groups: m.slice(1) });
    if (!all || matches.length >= MAX_MATCHES) break;
  }
  return { matches, groups };
}

// ---- JSON

/** Where JSON stopped making sense, in words. */
function jsonProblem(text: string, error: unknown): string {
  const message = (error as Error).message;
  const at = /position (\d+)/.exec(message)?.[1] ?? /column (\d+)/.exec(message)?.[1];
  if (at === undefined) return `Not valid JSON: ${message}`;
  const before = text.slice(0, Number(at));
  const line = before.split('\n').length;
  return `Not valid JSON. Look at line ${line}, column ${before.length - before.lastIndexOf('\n')}.`;
}

export function readJson(text: string): { value: unknown } | { problem: string } {
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { problem: jsonProblem(text, error) };
  }
}

const NAME = /^[A-Za-z_$][\w$]*$/;
const typeName = (key: string) => {
  const name = key.replace(/[^\w]+(.)?/g, (_, c: string | undefined) => (c ?? '').toUpperCase()).replace(/^\d/, '_$&');
  return (name[0]?.toUpperCase() ?? '') + name.slice(1) || 'Item';
};

/** TypeScript interfaces for a JSON value. Objects in arrays are joined into one, with fields some lack made optional. */
export function jsonToTypeScript(value: unknown, root = 'Root'): string {
  const out: string[] = [];
  const used = new Set<string>();
  const unique = (name: string) => {
    let n = name;
    for (let i = 2; used.has(n); i++) n = `${name}${i}`;
    used.add(n);
    return n;
  };

  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

  /** One type for several values: their objects become one interface. */
  const typeOfAll = (values: unknown[], name: string): string[] => {
    const objects = values.filter(isObject);
    const types = [...new Set(values.filter((v) => !isObject(v)).map((v) => typeOf(v, name)))];
    if (objects.length > 0) types.push(objectType(objects, name));
    return types;
  };

  const typeOf = (v: unknown, name: string): string => {
    if (v === null) return 'null';
    if (Array.isArray(v)) {
      const types = typeOfAll(v, name.replace(/s$/, '') || 'Item');
      if (types.length === 0) return 'unknown[]';
      return types.length === 1 ? `${types[0]}[]` : `(${types.join(' | ')})[]`;
    }
    if (isObject(v)) return objectType([v], name);
    return typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string' ? typeof v : 'unknown';
  };

  const objectType = (all: Record<string, unknown>[], name: string): string => {
    const id = unique(typeName(name));
    const keys = [...new Set(all.flatMap(Object.keys))];
    const lines = keys.map((key) => {
      const present = all.filter((o) => key in o).map((o) => o[key]);
      const types = typeOfAll(present, key);
      const optional = present.length < all.length ? '?' : '';
      return `  ${NAME.test(key) ? key : JSON.stringify(key)}${optional}: ${types.join(' | ')};`;
    });
    out.push(`export interface ${id} {\n${lines.join('\n')}\n}`);
    return id;
  };

  const top = typeOf(value, root);
  if (!used.has(top)) return `export type ${typeName(root)} = ${top};\n`;
  // The root was written last, and reads best first.
  return `${out.reverse().join('\n\n')}\n`;
}

// ---- Differences

export interface DiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

/** Up to this many lines a side. Past it, the comparison would take too long. */
export const MAX_DIFF_LINES = 4000;

/** Line by line, the fewest changes that turn `before` into `after`. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  // Lines the same at both ends need no table.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const x = a.slice(start, a.length - end);
  const y = b.slice(start, b.length - end);
  const longest = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) {
    for (let j = y.length - 1; j >= 0; j--) {
      longest[i]![j] = x[i] === y[j] ? longest[i + 1]![j + 1]! + 1 : Math.max(longest[i + 1]![j]!, longest[i]![j + 1]!);
    }
  }
  const middle: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      middle.push({ kind: 'same', text: x[i++]! });
      j++;
    } else if (j < y.length && (i === x.length || longest[i]![j + 1]! > longest[i + 1]![j]!)) middle.push({ kind: 'added', text: y[j++]! });
    else middle.push({ kind: 'removed', text: x[i++]! });
  }
  const same = (lines: string[]) => lines.map((text): DiffLine => ({ kind: 'same', text }));
  return [...same(a.slice(0, start)), ...middle, ...same(a.slice(a.length - end))];
}

// ---- Base64

export function toBase64Text(text: string, urlSafe = false): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  const plain = btoa(binary);
  return urlSafe ? plain.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : plain;
}

export function fromBase64Text(text: string): { value: string } | { problem: string } {
  const clean = text.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/_-]*=*$/.test(clean)) return { problem: 'Base64 uses letters, digits, + and / (or - and _). Something else is in there.' };
  try {
    const value = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(clean.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(clean.length / 4) * 4, '=')), (c) => c.charCodeAt(0)));
    return { value };
  } catch {
    return { problem: 'That decodes to bytes that are not text, such as a picture.' };
  }
}

// ---- UUID

export const uuidV4 = () => crypto.randomUUID();

/** Sorts by time, which keeps database indexes tidy. */
export function uuidV7(now = Date.now()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) & 0xff;
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// ---- Time

/** Reads seconds, milliseconds or a written date. Numbers past the year 5000 in seconds are taken as milliseconds. */
export function readTimestamp(input: string): number | undefined {
  const text = input.trim();
  if (text === '') return undefined;
  if (/^-?\d+(\.\d+)?$/.test(text)) {
    const n = Number(text);
    return Math.abs(n) < 1e11 ? n * 1000 : n;
  }
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? undefined : ms;
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000_000], ['month', 2_592_000_000], ['week', 604_800_000], ['day', 86_400_000], ['hour', 3_600_000], ['minute', 60_000], ['second', 1000]];

export function relativeTime(ms: number, now: number): string {
  const gap = ms - now;
  const [unit, size] = UNITS.find(([, size]) => Math.abs(gap) >= size) ?? ['second', 1000];
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.round(gap / size), unit);
}

// ---- Colour

export interface Colour {
  r: number;
  g: number;
  b: number;
  /** 0 to 1. */
  a: number;
}

export function readColour(input: string): Colour | undefined {
  const text = input.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: full.length === 8 ? Math.round((n(6) / 255) * 100) / 100 : 1 };
  }
  const fn = /^(rgba?|hsla?)\(([^)]*)\)$/.exec(text);
  if (!fn) return undefined;
  const parts = fn[2]!.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return undefined;
  const num = (p: string, scale: number) => (p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p));
  const a = parts[3] === undefined ? 1 : Math.min(1, Math.max(0, num(parts[3], 1)));
  if (fn[1]!.startsWith('rgb')) {
    const [r, g, b] = parts.slice(0, 3).map((p) => Math.round(Math.min(255, Math.max(0, num(p, 255)))));
    return [r, g, b].some((v) => Number.isNaN(v)) ? undefined : { r: r!, g: g!, b: b!, a };
  }
  const h = ((parseFloat(parts[0]!) % 360) + 360) % 360;
  const s = Math.min(1, num(parts[1]!, 1) / (parts[1]!.endsWith('%') ? 1 : 100));
  const l = Math.min(1, num(parts[2]!, 1) / (parts[2]!.endsWith('%') ? 1 : 100));
  if ([h, s, l].some(Number.isNaN)) return undefined;
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return { r: f(0), g: f(8), b: f(4), a };
}

export function colourText({ r, g, b, a }: Colour): { hex: string; rgb: string; hsl: string } {
  const hex = `#${[r, g, b, ...(a < 1 ? [Math.round(a * 255)] : [])].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    const [rr, gg, bb] = [r / 255, g / 255, b / 255];
    h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
    h = Math.round(h * 60 + 360) % 360;
  }
  const alpha = a < 1 ? ` / ${a}` : '';
  return { hex, rgb: `rgb(${r} ${g} ${b}${alpha})`, hsl: `hsl(${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}%${alpha})` };
}

// ---- Hashes

export const HASHES = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;

export async function hashText(text: string, algorithm: (typeof HASHES)[number]): Promise<string> {
  const digest = await crypto.subtle.digest(algorithm, new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---- Cron

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of the month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTHS },
  { name: 'day of the week', min: 0, max: 7, names: DAYS },
];
const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
};

export interface Cron {
  minutes: Set<number>;
  hours: Set<number>;
  days: Set<number>;
  months: Set<number>;
  weekdays: Set<number>;
  /** Both day fields are limited, so either one is enough, as cron does. */
  either: boolean;
  fields: string[];
}

export function readCron(input: string): Cron | { problem: string } {
  const text = MACROS[input.trim().toLowerCase()] ?? input.trim();
  const fields = text.split(/\s+/);
  if (fields.length !== 5) return { problem: `Cron has five parts: minute, hour, day, month and weekday. This has ${fields[0] === '' ? 'none' : fields.length}.` };
  const sets: Set<number>[] = [];
  for (const [i, field] of fields.entries()) {
    const { name, min, max, names } = FIELDS[i]!;
    const value = (p: string) => {
      const at = names?.indexOf(p.toLowerCase().slice(0, 3)) ?? -1;
      return at >= 0 && /^[a-z]+$/i.test(p) ? at + (min === 1 ? 1 : 0) : /^\d+$/.test(p) ? Number(p) : NaN;
    };
    const set = new Set<number>();
    for (const part of field.split(',')) {
      const [range, stepText] = part.split('/');
      const step = stepText === undefined ? 1 : Number(stepText);
      let [from, to] = range === '*' ? [min, max] : range!.split('-').map(value) as [number, number?];
      if (to === undefined) to = stepText === undefined ? from : max;
      if (![from, to, step].every(Number.isInteger) || step < 1 || from < min || to > max || from > to) {
        return { problem: `The ${name} part, “${field}”, is not right. It takes ${min} to ${max}${names ? ', or names' : ''}, with * , - and /.` };
      }
      for (let v = from; v <= to; v += step) set.add(i === 4 && v === 7 ? 0 : v);
    }
    sets.push(set);
  }
  return { minutes: sets[0]!, hours: sets[1]!, days: sets[2]!, months: sets[3]!, weekdays: sets[4]!, either: fields[2] !== '*' && fields[4] !== '*', fields };
}

const runsOn = (cron: Cron, d: Date) => {
  const day = cron.days.has(d.getDate());
  const weekday = cron.weekdays.has(d.getDay());
  const dayOk = cron.either ? day || weekday : day && weekday;
  return dayOk && cron.months.has(d.getMonth() + 1);
};

/** The next times it runs, in this computer's time zone. Looks up to five years ahead. */
export function nextRuns(cron: Cron, from: number, count: number): number[] {
  const runs: number[] = [];
  const d = new Date(from);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const last = from + 5 * 366 * 86_400_000;
  while (runs.length < count && d.getTime() < last) {
    if (!runsOn(cron, d)) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0);
      continue;
    }
    if (!cron.hours.has(d.getHours())) {
      d.setHours(d.getHours() + 1, 0);
      continue;
    }
    if (cron.minutes.has(d.getMinutes())) runs.push(d.getTime());
    d.setMinutes(d.getMinutes() + 1);
  }
  return runs;
}

const pad = (n: number) => String(n).padStart(2, '0');
const list = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const every = (field: string, unit: string) => {
  const step = /^\*\/(\d+)$/.exec(field)?.[1];
  return step ? `every ${step} ${unit}s` : undefined;
};

/** Says when it runs, as plainly as the fields allow. */
export function describeCron(cron: Cron): string {
  const [m, h, dom, mon, dow] = cron.fields as [string, string, string, string, string];
  let when: string;
  if (m === '*' && h === '*') when = 'Every minute';
  else if (/^\d+$/.test(m) && /^\d+$/.test(h)) when = `At ${pad(Number(h))}:${pad(Number(m))}`;
  else if (/^\d+$/.test(m) && h === '*') when = Number(m) === 0 ? 'Every hour, on the hour' : `Every hour, at ${m} past`;
  else {
    const minutes = every(m, 'minute') ?? (m === '*' ? 'every minute' : `at minute ${list([...cron.minutes].map(String))}`);
    const hours = every(h, 'hour') ?? (h === '*' ? '' : ` past ${list([...cron.hours].map((x) => pad(x) + ':00'))}`);
    when = (minutes + (hours.startsWith('every') ? `, ${hours}` : hours)).replace(/^./, (c) => c.toUpperCase());
  }
  const parts = [when];
  if (dom !== '*') parts.push(`on day ${list([...cron.days].map(String))} of the month`);
  if (dow !== '*') {
    const days = [...cron.weekdays].sort();
    const word = days.join() === '1,2,3,4,5' ? 'Monday to Friday' : days.join() === '0,6' ? 'Saturday and Sunday' : list(days.map((d) => WEEKDAY_NAMES[d]!));
    parts.push(`${dom !== '*' ? 'or ' : ''}on ${word}`);
  }
  if (mon !== '*') parts.push(`in ${list([...cron.months].map((x) => MONTH_NAMES[x - 1]!))}`);
  return parts.join(', ');
}
