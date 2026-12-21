import { newId, type Quote } from './lists';
import { createStore } from './store';

export const MAX_QUOTE = 160;

export const CHANGE_EVERY = { tab: 'Tab', half: '30 min', hour: 'Hour', day: 'Day' };
export type ChangeEvery = keyof typeof CHANGE_EVERY;

interface QuoteOptions {
  builtIn: boolean;
  onHome: boolean;
  shuffle: boolean;
  every: ChangeEvery;
}

export const quoteOptions = createStore<QuoteOptions>('helios:quotes', {
  builtIn: true,
  onHome: true,
  shuffle: true,
  every: 'half',
});

export const BUILT_IN: Quote[] = (
  [
    ['Premature optimization is the root of all evil.', 'Donald Knuth'],
    ['Beware of bugs in the above code; I have only proved it correct, not tried it.', 'Donald Knuth'],
    ['Talk is cheap. Show me the code.', 'Linus Torvalds'],
    ['Simplicity is prerequisite for reliability.', 'Edsger W. Dijkstra'],
    ['Program testing can be used to show the presence of bugs, but never to show their absence!', 'Edsger W. Dijkstra'],
    ['The competent programmer is fully aware of the strictly limited size of his own skull.', 'Edsger W. Dijkstra'],
    ['Controlling complexity is the essence of computer programming.', 'Brian Kernighan'],
    ['Programs must be written for people to read, and only incidentally for machines to execute.', 'Harold Abelson'],
    ['Adding manpower to a late software project makes it later.', 'Fred Brooks'],
    ['The cheapest, fastest, and most reliable components are those that aren’t there.', 'Gordon Bell'],
    ['Deleted code is debugged code.', 'Jeff Sickel'],
    ['Any fool can write code that a computer can understand. Good programmers write code that humans can understand.', 'Martin Fowler'],
    ['The purpose of computing is insight, not numbers.', 'Richard Hamming'],
    ['There are only two hard things in Computer Science: cache invalidation and naming things.', 'Phil Karlton'],
    ['Given enough eyeballs, all bugs are shallow.', 'Eric S. Raymond'],
    ['Everything should be built top-down, except the first time.', 'Alan Perlis'],
    ['Simplicity does not precede complexity, but follows it.', 'Alan Perlis'],
    ['A language that doesn’t affect the way you think about programming, is not worth knowing.', 'Alan Perlis'],
    ['When in doubt, use brute force.', 'Ken Thompson'],
    ['The most important property of a program is whether it accomplishes the intention of its user.', 'C. A. R. Hoare'],
    ['We can only see a short distance ahead, but we can see plenty there that needs to be done.', 'Alan Turing'],
    ['Less, but better.', 'Dieter Rams'],
    ['The details are not the details. They make the design.', 'Charles Eames'],
    ['Design is not just what it looks like and feels like. Design is how it works.', 'Steve Jobs'],
  ] as const
).map(([text, author], i) => ({ id: `built-in-${i}`, text, author }));

const MINUTES = { half: 30, hour: 60, day: 1440 };

/** Goes up by one each time the quote should change. `opened` counts the tabs opened so far. */
export function quoteStep(every: ChangeEvery, now: Date, opened: number): number {
  if (every === 'tab') return opened;
  // Local time, so a daily quote changes at midnight.
  return Math.floor((now.getTime() / 60_000 - now.getTimezoneOffset()) / MINUTES[every]);
}

/** The order of one round. The same round always gives the same order, so every tab shows the same quote. */
function shuffled(length: number, round: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  let seed = round + 1;
  for (let i = length - 1; i > 0; i--) {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) | 0;
    const j = ((seed ^ (seed >>> 14)) >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/** Shuffling shows every quote once before any comes back. */
export function quoteAt(quotes: Quote[], step: number, shuffle: boolean): Quote | undefined {
  const { length } = quotes;
  if (length === 0) return undefined;
  const at = step % length;
  return quotes[shuffle ? shuffled(length, Math.floor(step / length))[at]! : at];
}

/** Reads a text file with one "quote — author" per line, or a JSON list. Quotes that are too long are counted. */
export function parseQuotes(file: string): { quotes: Quote[]; tooLong: number } {
  let pairs: [string, string][];
  try {
    const list: unknown = JSON.parse(file);
    pairs = (Array.isArray(list) ? list : []).map((q) =>
      typeof q === 'string' ? [q, ''] : [String(q?.text ?? q?.quote ?? ''), String(q?.author ?? '')],
    );
  } catch {
    pairs = file.split(/\r?\n/).map((line) => {
      const [, text, author] = /^(.*\S)\s*(?:\s[—–-]{1,2}\s|\t|—)\s*(\S.*)$/.exec(line) ?? [];
      return [text ?? line, author ?? ''];
    });
  }
  const all = pairs
    .map(([text, author]) => ({ id: newId(), text: text.trim().replace(/^["“](.*)["”]$/s, '$1'), author: author.trim() }))
    .filter((q) => q.text);
  const quotes = all.filter((q) => q.text.length <= MAX_QUOTE);
  return { quotes, tooLong: all.length - quotes.length };
}
