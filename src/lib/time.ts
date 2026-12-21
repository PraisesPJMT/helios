export function minutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

export const pad = (n: number) => String(n).padStart(2, '0');

/** Hours as shown on a clock: 0 to 23 with a leading zero, or 1 to 12 without one. */
export const hourText = (h: number, hour24: boolean) => (hour24 ? pad(h) : String(h % 12 || 12));

/** Minutes after midnight as "18:34" or "6:34 pm". */
export function formatMinutes(total: number, hour24: boolean): string {
  const h = Math.floor(total / 60) % 24;
  const text = `${hourText(h, hour24)}:${pad(total % 60)}`;
  return hour24 ? text : `${text} ${h < 12 ? 'am' : 'pm'}`;
}

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];

function numberWords(n: number): string {
  if (n < 20) return ONES[n]!;
  const one = n % 10;
  return TENS[Math.floor(n / 10)]! + (one ? `-${ONES[one]}` : '');
}

/** The time as it is said out loud: ["ten", "forty-two"], ["nine", "oh five"], ["six", "o’clock"]. */
export function timeWords(h: number, m: number, hour24: boolean): [string, string] {
  const hour = numberWords(hour24 ? h : h % 12 || 12);
  if (m === 0) return [hour, 'o’clock'];
  return [hour, m < 10 ? `oh ${ONES[m]}` : numberWords(m)];
}
