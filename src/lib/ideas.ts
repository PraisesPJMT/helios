import { dayKey } from './calendar';
import { fillUrl, siteOf } from './links';
import { type Item, insertAt } from './list';
import { createList } from './list-store';
import type { AiLink } from './lists';
import { askable } from './search';
import { blankTask, type Task } from './tasks';

/**
 * Everything on every board is one list, so two computers can each change one idea and both
 * changes are kept. A board is its own question; the rest point to it with `board`.
 */
export interface Idea extends Item {
  kind: 'board' | 'card' | 'group' | 'link';
  /** The board it is on. A board's is its own id. */
  board: string;
  /** The question, the idea or the group's name. Empty for a link. */
  text: string;
  /** Where it sits on the board. A card in a group follows the group, so these are left as they were. */
  x: number;
  y: number;
  /** The group a card is in. Cards keep the order they have in the list. */
  group?: string;
  votes?: number;
  /** A picture, kept with the notes' pictures. */
  image?: string;
  /** What a link joins. */
  from?: string;
  to?: string;
  created: number;
}

export const ideaList = createList<Idea>('ideas', []);

export const TEMPLATES = { blank: 'Blank board', mind: 'Mind map', pros: 'Pros and cons', whys: 'Five whys', eights: 'Crazy eights' };
export type Template = keyof typeof TEMPLATES;

/** Where the question goes, and where the rest start from. */
export const START = { x: 80, y: 270 };

/** A new board, laid out as the template says. */
export function newBoard(question: string, template: Template, now: number, newId: () => string): Idea[] {
  const board: Idea = { id: newId(), kind: 'board', board: '', text: question.trim(), ...START, created: now };
  board.board = board.id;
  const items: Idea[] = [board];
  const put = (kind: 'card' | 'group', text: string, x: number, y: number, extra: Partial<Idea> = {}) => {
    const item: Idea = { id: newId(), kind, board: board.id, text, x, y, created: now, ...extra };
    items.push(item);
    return item;
  };
  const link = (from: Idea, to: Idea) => put('card', '', 0, 0, { kind: 'link', from: from.id, to: to.id });
  if (template === 'mind') {
    for (const y of [110, 230, 350, 470]) link(board, put('card', '', 440, y));
  } else if (template === 'pros') {
    link(board, put('group', 'Pros', 440, 120));
    link(board, put('group', 'Cons', 440, 420));
  } else if (template === 'whys') {
    const whys = ['Why does it happen?', 'Why is that?', 'And why is that?', 'Why, again?', 'So the root cause is'];
    let last = board;
    whys.forEach((text, n) => {
      const card = put('card', text, 400 + (n % 3) * 300, n < 3 ? 270 : 430);
      link(last, card);
      last = card;
    });
  } else if (template === 'eights') {
    const group = put('group', 'Eight ideas in eight minutes', 440, 140);
    link(board, group);
    for (let n = 0; n < 8; n++) put('card', '', 0, 0, { group: group.id });
  }
  return items;
}

export const boardsOf = (items: Idea[]) => items.filter((i) => i.kind === 'board').sort((a, b) => b.created - a.created);
export const onBoard = (items: Idea[], board: string) => items.filter((i) => i.board === board && i.kind !== 'board');
/** The cards in a group, in their order. */
export const cardsIn = (items: Idea[], group: string) => items.filter((i) => i.kind === 'card' && i.group === group);

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "9 ideas in 3 groups" */
export function summary(items: Idea[], board: string): string {
  const here = onBoard(items, board);
  // Empty cards, as a template leaves them, are not ideas yet.
  const cards = here.filter((i) => i.kind === 'card' && (i.text.trim() || i.image)).length;
  const groups = here.filter((i) => i.kind === 'group').length;
  if (cards === 0 && groups === 0) return 'No ideas yet. Pick the note tool and click anywhere.';
  if (cards === 0) return `No ideas yet, ${count(groups, 'group', 'groups')}`;
  return groups === 0 ? count(cards, 'idea', 'ideas') : `${count(cards, 'idea', 'ideas')} in ${count(groups, 'group', 'groups')}`;
}

/** What goes with an item when it is removed: a group's cards, and every link that touches them. */
export function removal(items: Idea[], id: string): Idea[] {
  const item = items.find((i) => i.id === id);
  if (!item) return [];
  const gone = new Set([id]);
  if (item.kind === 'board') onBoard(items, id).forEach((i) => gone.add(i.id));
  if (item.kind === 'group') cardsIn(items, id).forEach((i) => gone.add(i.id));
  items.forEach((i) => i.kind === 'link' && (gone.has(i.from!) || gone.has(i.to!)) && gone.add(i.id));
  return items.filter((i) => gone.has(i.id));
}

/** Puts removed items back where they were in the list. */
export function putBack(items: Idea[], removed: { item: Idea; at: number }[]): Idea[] {
  return removed.reduce((all, { item, at }) => insertAt(all, item, at), items);
}

/**
 * Moves a card into a group, before the card at `before`, or to the end. Without a group it
 * stands by itself at x and y.
 */
export function placeCard(items: Idea[], id: string, place: { group: string; before?: string } | { x: number; y: number }): Idea[] {
  const card = items.find((i) => i.id === id);
  if (!card) return items;
  if (!('group' in place)) {
    const { group: _, ...free } = card;
    return items.map((i) => (i.id === id ? { ...free, x: Math.round(place.x), y: Math.round(place.y) } : i));
  }
  const moved = { ...card, group: place.group };
  const rest = items.filter((i) => i.id !== id);
  const before = place.before ? rest.findIndex((i) => i.id === place.before) : -1;
  if (before >= 0) return [...rest.slice(0, before), moved, ...rest.slice(before)];
  // After the last card of the group, so the group's order is kept.
  const last = rest.findLastIndex((i) => i.kind === 'card' && i.group === place.group);
  return last >= 0 ? [...rest.slice(0, last + 1), moved, ...rest.slice(last + 1)] : [...rest, moved];
}

/** Swaps a card with the one above or below it in its group, for Alt + up and down. */
export function shiftCard(items: Idea[], id: string, by: -1 | 1): Idea[] {
  const card = items.find((i) => i.id === id);
  if (!card?.group) return items;
  const group = cardsIn(items, card.group);
  const other = group[group.findIndex((i) => i.id === id) + by];
  if (!other) return items;
  const [a, b] = [items.indexOf(card), items.indexOf(other)];
  const next = [...items];
  next[a] = other;
  next[b] = card;
  return next;
}

export const hasLink = (items: Idea[], from: string, to: string) =>
  items.some((i) => i.kind === 'link' && ((i.from === from && i.to === to) || (i.from === to && i.to === from)));

/** Questions that help when the board has gone quiet. Nothing is sent anywhere to make them. */
export const PROMPTS = [
  'What would make this twice as simple?',
  'What would we do if we had only one day?',
  'Who loses out if we do nothing?',
  'What is the riskiest thing we are assuming?',
  'How would someone new see this?',
  'What could we stop doing?',
  'What would make this fun?',
  'How would this fail, and how would we notice?',
  'What is the smallest step we could try tomorrow?',
  'What would we do with ten times the time?',
  'What does a perfect result look like?',
  'Which idea here scares us most, and why?',
];

/** One that is not on the board yet, if there is one. */
export function pickPrompt(items: Idea[], board: string, random = Math.random): string {
  const used = new Set(onBoard(items, board).map((i) => i.text));
  const left = PROMPTS.filter((p) => !used.has(p));
  const from = left.length > 0 ? left : PROMPTS;
  return from[Math.floor(random() * from.length)]!;
}

/** What is asked of an assistant. It goes in the address, so it is kept short. */
export function askText(question: string, idea?: string, ideas: string[] = []): string {
  if (idea) return `I am working out: “${question}”. Help me take this idea further, with a few concrete next steps: ${idea}`;
  const listed = ideas.filter(Boolean).slice(0, 12).map((i) => `- ${i}`).join('\n');
  return `I am working out: “${question}”. ${listed ? `My ideas so far:\n${listed}\n` : ''}Suggest more ideas, and say which look strongest.`;
}

/** Where to ask, or null when none of the AI links takes a question in its address. */
export function askUrl(links: AiLink[], text: string): string | null {
  const link = askable(links);
  const url = link && siteOf(link.url)?.ask;
  return url ? fillUrl(url, text) : null;
}

/** Tasks made from cards. A task without a day is for today. */
export function tasksFrom(picked: { card: Idea; title: string }[], project: string | undefined, now: Date, newId: () => string): Task[] {
  return picked
    .filter(({ title }) => title.trim())
    .map(({ card, title }) => ({
      ...blankTask(), id: newId(), title: title.trim(), date: dayKey(now), saved: now.getTime(), idea: card.id, ...(project && { project }),
    }));
}
