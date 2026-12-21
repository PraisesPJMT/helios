import { describe, expect, it } from 'vitest';
import {
  askText, askUrl, boardsOf, cardsIn, hasLink, type Idea, newBoard, pickPrompt, placeCard, PROMPTS, putBack, removal, shiftCard, summary, tasksFrom,
} from './ideas';

let n = 0;
const id = () => `i${++n}`;
const card = (over: Partial<Idea>): Idea => ({ id: id(), kind: 'card', board: 'b', text: '', x: 0, y: 0, created: 0, ...over });

describe('newBoard', () => {
  it('puts the question in the middle of a blank board', () => {
    const [board, ...rest] = newBoard('  How might we make sync feel safe? ', 'blank', 5, id);
    expect(board).toMatchObject({ kind: 'board', text: 'How might we make sync feel safe?', created: 5 });
    expect(board!.board).toBe(board!.id);
    expect(rest).toEqual([]);
  });
  it('lays out each template, joined to the question', () => {
    const pros = newBoard('Move?', 'pros', 0, id);
    expect(pros.filter((i) => i.kind === 'group').map((i) => i.text)).toEqual(['Pros', 'Cons']);
    expect(pros.filter((i) => i.kind === 'link').every((l) => l.from === pros[0]!.id)).toBe(true);
    const whys = newBoard('Why?', 'whys', 0, id);
    const links = whys.filter((i) => i.kind === 'link');
    expect(links).toHaveLength(5);
    // A chain: each one leads to the next.
    expect(links.slice(1).every((l, k) => l.from === links[k]!.to)).toBe(true);
    const eights = newBoard('Logo', 'eights', 0, id);
    expect(cardsIn(eights, eights.find((i) => i.kind === 'group')!.id)).toHaveLength(8);
    expect(newBoard('Plan', 'mind', 0, id).filter((i) => i.kind === 'card')).toHaveLength(4);
  });
});

describe('a board', () => {
  const group = card({ kind: 'group', text: 'Storage' });
  const a = card({ group: group.id, text: 'A' });
  const b = card({ group: group.id, text: 'B' });
  const free = card({ text: 'Free' });
  const link = card({ kind: 'link', from: group.id, to: free.id });
  const items = [card({ id: 'b', kind: 'board', board: 'b', text: 'Q', created: 1 }), group, a, b, free, link];

  it('says what is on it', () => {
    expect(summary(items, 'b')).toBe('3 ideas in 1 group');
    expect(summary([items[0]!, free], 'b')).toBe('1 idea');
    expect(summary([items[0]!], 'b')).toMatch(/^No ideas yet/);
    expect(summary([items[0]!, group, card({ group: group.id })], 'b')).toBe('No ideas yet, 1 group');
  });
  it('lists boards, newest first', () => {
    const older = card({ id: 'old', kind: 'board', board: 'old', created: 0 });
    expect(boardsOf([older, ...items]).map((i) => i.id)).toEqual(['b', 'old']);
  });
  it('takes a group’s cards and links with it, and can put them back', () => {
    const gone = removal(items, group.id);
    expect(gone.map((i) => i.text || i.kind)).toEqual(['Storage', 'A', 'B', 'link']);
    const left = items.filter((i) => !gone.includes(i));
    const back = putBack(left, gone.map((item) => ({ item, at: items.indexOf(item) })));
    expect(back).toEqual(items);
    expect(removal(items, 'b')).toHaveLength(6);
  });
  it('moves cards into, inside and out of groups', () => {
    let next = placeCard(items, free.id, { group: group.id, before: b.id });
    expect(cardsIn(next, group.id).map((i) => i.text)).toEqual(['A', 'Free', 'B']);
    next = placeCard(next, a.id, { group: group.id });
    expect(cardsIn(next, group.id).map((i) => i.text)).toEqual(['Free', 'B', 'A']);
    next = placeCard(next, b.id, { x: 10.4, y: 20.6 });
    expect(next.find((i) => i.id === b.id)).toMatchObject({ x: 10, y: 21 });
    expect(next.find((i) => i.id === b.id)!.group).toBeUndefined();
  });
  it('swaps a card with its neighbour', () => {
    expect(cardsIn(shiftCard(items, b.id, -1), group.id).map((i) => i.text)).toEqual(['B', 'A']);
    expect(shiftCard(items, a.id, -1)).toBe(items);
    expect(shiftCard(items, free.id, 1)).toBe(items);
  });
  it('knows a link either way round', () => {
    expect(hasLink(items, free.id, group.id)).toBe(true);
    expect(hasLink(items, a.id, group.id)).toBe(false);
  });
  it('offers a prompt that is not on the board yet', () => {
    const used = PROMPTS.slice(1).map((text) => card({ text }));
    expect(pickPrompt([...items, ...used], 'b', () => 0.99)).toBe(PROMPTS[0]);
  });
});

describe('asking an assistant', () => {
  const links = [{ id: 'g', name: 'Gemini', url: 'https://gemini.google.com' }, { id: 'c', name: 'Claude', url: 'https://claude.ai' }];
  it('goes to the first one that takes a question', () => {
    expect(askUrl(links, 'a b')).toBe('https://claude.ai/new?q=a%20b');
    expect(askUrl([links[0]!], 'a')).toBeNull();
  });
  it('says what is being worked out', () => {
    expect(askText('Q', 'Idea')).toContain('“Q”');
    expect(askText('Q', undefined, ['One', '', 'Two'])).toContain('- One\n- Two\n');
  });
});

describe('tasksFrom', () => {
  it('makes tasks for today, linked to their idea', () => {
    const c = card({ text: 'Idea' });
    const made = tasksFrom([{ card: c, title: ' Sync notes first ' }, { card: c, title: ' ' }], 'Helios', new Date(2026, 11, 21, 9), () => 't1');
    expect(made).toEqual([expect.objectContaining({ id: 't1', title: 'Sync notes first', date: '2026-12-21', project: 'Helios', idea: c.id, priority: 'normal' })]);
    expect(tasksFrom([{ card: c, title: 'x' }], undefined, new Date(), id)[0]).not.toHaveProperty('project');
  });
});
