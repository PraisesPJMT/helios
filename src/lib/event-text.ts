import { addDays, dayKey, MONTHS, WEEKDAYS } from './calendar';

export interface EventText {
  title: string;
  date?: string;
  start?: number;
  end?: number;
}

const TIME = String.raw`(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?`;
const RANGE = new RegExp(String.raw`\b(?:at\s+|from\s+)?${TIME}\s*(?:-|–|to|until)\s*${TIME}(?![\w:])`, 'i');
const SINGLE = new RegExp(String.raw`\b(?:at\s+)?${TIME}(?![\w:])`, 'gi');
const NOON = /\b(?:at\s+)?noon\b/i;
const MONTH = MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join('|');
const DAY_MONTH = new RegExp(String.raw`\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTH})\b`, 'i');
const MONTH_DAY = new RegExp(String.raw`\b(?:on\s+)?(${MONTH})\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!:)`, 'i');
const RELATIVE = /\b(today|tomorrow)\b/i;
const WEEKDAY = new RegExp(String.raw`\b(?:on\s+)?(next\s+|this\s+)?(${WEEKDAYS.join('|')})\b`, 'i');

function toMinutes(hour: string, minute = '0', half?: string): number | undefined {
  const h = Number(hour);
  if (half ? h < 1 || h > 12 : h > 23) return undefined;
  return ((half ? h % 12 : h) + (half?.toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(minute);
}

/** Finds a time. A bare number, as in "Review 3 designs", is not one: it needs am, pm or minutes. */
function findTime(text: string): { found: string; start: number; end: number } | undefined {
  const range = RANGE.exec(text);
  if (range) {
    const [found, h1, m1, half1, h2, m2, half2] = range as unknown as string[];
    const end = toMinutes(h2!, m2, half2);
    // "3-4pm" is 3 pm, and "11-1pm" is 11 am.
    const shared = half1 ?? half2;
    let start = toMinutes(h1!, m1, shared);
    if (!half1 && half2 && start !== undefined && end !== undefined && start >= end) start = toMinutes(h1!, m1, 'am');
    if (start !== undefined && end !== undefined && (shared || (m1 && m2))) return { found: found!, start, end };
  }
  for (const [found, h, m, half] of text.matchAll(SINGLE)) {
    const start = half || m ? toMinutes(h!, m, half) : undefined;
    if (start !== undefined) return { found, start, end: (start + 60) % 1440 };
  }
  const noon = NOON.exec(text);
  return noon ? { found: noon[0], start: 720, end: 780 } : undefined;
}

function findDate(text: string, now: Date): { found: string; date: Date } | undefined {
  const relative = RELATIVE.exec(text);
  if (relative) return { found: relative[0], date: addDays(now, relative[1]!.toLowerCase() === 'today' ? 0 : 1) };

  const dayFirst = DAY_MONTH.exec(text);
  const named = dayFirst ?? MONTH_DAY.exec(text);
  if (named) {
    const [day, name] = dayFirst ? [Number(named[1]), named[2]!] : [Number(named[2]), named[1]!];
    const month = MONTHS.findIndex((m) => m.slice(0, 3).toLowerCase() === name.slice(0, 3).toLowerCase());
    let date = new Date(now.getFullYear(), month, day);
    // A day that has gone by means next year.
    if (dayKey(date) < dayKey(now)) date = new Date(now.getFullYear() + 1, month, day);
    if (day > 0 && date.getMonth() === month) return { found: named[0], date };
  }

  const weekday = WEEKDAY.exec(text);
  if (weekday) {
    const target = WEEKDAYS.findIndex((d) => d.toLowerCase() === weekday[2]!.toLowerCase());
    let days = (target - now.getDay() + 7) % 7 || 7;
    if (weekday[1]?.trim().toLowerCase() === 'next') {
      // "Next Friday" is the Friday of next week, counting weeks from Monday.
      days = 7 - ((now.getDay() + 6) % 7) + ((target + 6) % 7);
    }
    return { found: weekday[0], date: addDays(now, days) };
  }
}

/** Reads "Pair with Ada tomorrow 3pm" into a title, a date and a time. */
export function readEventText(text: string, now: Date): EventText {
  const day = findDate(text, now);
  const rest = day ? text.replace(day.found, ' ') : text;
  const time = findTime(rest);
  const title = (time ? rest.replace(time.found, ' ') : rest).replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '');
  return {
    title: title || text.trim(),
    ...(day && { date: dayKey(day.date) }),
    ...(time && { start: time.start, end: time.end }),
  };
}
