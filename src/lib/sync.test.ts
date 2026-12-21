import { describe, expect, it } from 'vitest';
import { decrypt, encrypt, newLock, openLock, secretName } from './encrypt';
import { gitSha } from './github-api';
import { merge, same } from './merge';
import { type Note, toFile } from './notes';
import { type Base, baseOf, copyOf, difference, type Named, type OnConflict, planPull, planPush, type RemoteNote } from './remote-notes';

describe('merging lists', () => {
  const item = (id: string, over = {}) => ({ id, name: id, on: true, ...over });
  const base = [item('a'), item('b'), item('c')];
  const ids = (v: unknown) => (v as { id: string }[]).map((i) => i.id).join('');

  it('keeps what each side added, changed and removed', () => {
    const mine = [item('a', { name: 'A' }), item('b'), item('c'), item('d')];
    const theirs = [item('a', { on: false }), item('x'), item('c')];
    expect(merge(base, mine, theirs)).toEqual([item('a', { name: 'A', on: false }), item('x'), item('c'), item('d')]);
  });
  it('lets this side win when both changed the same field', () => {
    expect(merge(base, [item('a', { name: '1' })], [item('a', { name: '2' })])).toEqual([item('a', { name: '1' })]);
  });
  it('keeps an item that was changed on one side and removed on the other', () => {
    expect(ids(merge(base, [item('a'), item('c')], [item('a'), item('b', { name: 'B' }), item('c')]))).toBe('abc');
    expect(ids(merge(base, [item('a'), item('b', { name: 'B' }), item('c')], [item('a'), item('c')]))).toBe('abc');
  });
  it('follows the side that moved something', () => {
    expect(ids(merge(base, base, [item('c'), item('a'), item('b')]))).toBe('cab');
    expect(ids(merge(base, [item('b'), item('a'), item('c')], [...base, item('d')]))).toBe('bacd');
  });
  it('joins two lists that never met, and takes over a list that is not here', () => {
    expect(ids(merge(undefined, [item('a'), item('m')], [item('a'), item('t')]))).toBe('amt');
    expect(merge(undefined, undefined, base)).toBe(base);
  });
  it('merges items inside items, and leaves plain lists whole', () => {
    const task = (steps: string[], days: number[]) => [{ id: 't', steps: steps.map((s) => item(s)), days }];
    expect(merge(task(['a'], [1]), task(['a', 'b'], [1, 2]), task(['a', 'c'], [1, 3]))).toEqual(task(['a', 'b', 'c'], [1, 2]));
  });
  it('does not see a difference in the order of fields or in empty ones', () => {
    expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(same([{ a: 1, b: 2 }], [{ b: 2, a: 1 }])).toBe(true);
    expect(same([], {})).toBe(false);
    expect(same(null, {})).toBe(false);
  });
});

describe('notes on both sides', () => {
  const note = (id: string, over: Partial<Note> = {}): Note => ({ id, title: id, body: 'Text', tags: [], file: `${id}.md`, edited: 10, ...over });
  const remoteOf = (n: Note, sha = `${n.id}1`): RemoteNote => ({ file: n.file, sha, text: toFile(n) });
  const pair = (n: Note): Base => baseOf({ id: n.id, file: n.file, sha: `${n.id}1`, text: toFile(n), edited: n.edited });
  const name = (n: Note): Named => ({ id: n.id, file: n.file, edited: n.edited });
  const pull = (notes: Note[], remote: RemoteNote[], names: Named[], base: Base[], how: OnConflict = 'ask') => {
    let n = 0;
    return planPull(notes, remote, names, base, how, () => `new${++n}`, 99, 'GitHub');
  };
  const a = note('a');
  const edited = note('a', { body: 'Mine', edited: 20 });
  const theirs = note('a', { body: 'Theirs', edited: 30 });

  it('does nothing when nothing changed', () => {
    const plan = pull([a], [{ file: 'a.md', sha: 'a1' }], [name(a)], [pair(a)]);
    expect(plan).toEqual({ add: [], update: [], remove: [], adopt: [], conflicts: [], base: [pair(a)] });
    expect(planPush([a], plan.base, [name(a)], new Set())).toEqual({ write: [], drop: [], names: [name(a)] });
  });
  it('sends a new note, and takes over one from another computer with its id and time', () => {
    expect(planPush([a], [], [], new Set())).toEqual({ write: [a], drop: [], names: [name(a)] });
    const plan = pull([], [remoteOf(a)], [name(a)], []);
    expect(plan.add).toEqual([a]);
    expect(planPush(plan.add, plan.base, [name(a)], new Set()).write).toEqual([]);
  });
  it('follows the side that changed', () => {
    const plan = pull([a], [remoteOf(theirs, 'a2')], [name(theirs)], [pair(a)]);
    expect(plan.update.map((u) => u.note)).toEqual([theirs]);
    expect(planPush([theirs], plan.base, [name(theirs)], new Set()).write).toEqual([]);
    expect(planPush([edited], [pair(a)], [name(a)], new Set())).toEqual({ write: [edited], drop: [], names: [name(edited)] });
  });
  it('uses the time of the sync for a note that was changed on GitHub itself', () => {
    expect(pull([a], [remoteOf(theirs, 'a2')], [name(a)], [pair(a)]).update[0]!.note.edited).toBe(99);
  });
  it('removes a note on the other side only when it was not changed there', () => {
    expect(pull([a], [], [], [pair(a)]).remove.map((r) => r.id)).toEqual(['a']);
    const kept = pull([edited], [], [], [pair(a)]);
    expect(kept.remove).toEqual([]);
    expect(planPush([edited], kept.base, [], new Set()).write).toEqual([edited]);
    expect(planPush([], [pair(a)], [name(a)], new Set())).toEqual({ write: [], drop: ['a.md'], names: [] });
    expect(pull([], [remoteOf(theirs, 'a2')], [name(theirs)], [pair(a)]).add).toEqual([theirs]);
  });
  it('asks when both changed, and leaves both alone until then', () => {
    const plan = pull([edited], [remoteOf(theirs, 'a2')], [name(theirs)], [pair(a)]);
    expect(plan.conflicts).toEqual([{ id: 'a', file: 'a.md', sha: 'a2', text: toFile(theirs), edited: 30 }]);
    expect(plan.update).toEqual([]);
    expect(planPush([edited], plan.base, [name(theirs)], new Set(['a']))).toEqual({ write: [], drop: [], names: [name(theirs)] });
    // Keeping mine only changes what counts as the base.
    expect(planPush([edited], [baseOf(plan.conflicts[0]!)], [name(theirs)], new Set()).write).toEqual([edited]);
    expect(copyOf(plan.conflicts[0]!, ['a.md'], () => 'c', 'GitHub')).toMatchObject({ id: 'c', title: 'a (from GitHub)', file: 'a-from-github.md', body: 'Theirs' });
  });
  it('can keep the newest or both without asking', () => {
    const args = [[remoteOf(theirs, 'a2')], [name(theirs)], [pair(a)]] as const;
    expect(pull([edited], [...args[0]], [...args[1]], [...args[2]], 'newest').update[0]!.note.body).toBe('Theirs');
    const later = { ...edited, edited: 40 };
    const mine = pull([later], [...args[0]], [...args[1]], [...args[2]], 'newest');
    expect(mine.update).toEqual([]);
    expect(planPush([later], mine.base, [name(theirs)], new Set()).write).toEqual([later]);
    const both = pull([edited], [...args[0]], [...args[1]], [...args[2]], 'both');
    expect(both.add.map((n) => n.title)).toEqual(['a (from GitHub)']);
    expect(planPush([edited, ...both.add], both.base, [name(theirs)], new Set()).write).toHaveLength(2);
  });
  it('sees no conflict when both made the same change', () => {
    const plan = pull([edited], [remoteOf(edited, 'a2')], [name(edited)], [pair(a)]);
    expect(plan.conflicts).toEqual([]);
    expect(planPush([edited], plan.base, [name(edited)], new Set()).write).toEqual([]);
  });
  it('knows a note by its id when it gets a new name', () => {
    const renamed = note('a', { title: 'B', file: 'b.md', edited: 20 });
    expect(planPush([renamed], [pair(a)], [name(a)], new Set())).toEqual({ write: [renamed], drop: ['a.md'], names: [name(renamed)] });
    const plan = pull([a], [remoteOf(renamed, 'b1')], [name(renamed)], [pair(a)]);
    expect(plan.update.map((u) => u.note)).toEqual([renamed]);
    expect([plan.add, plan.remove]).toEqual([[], []]);
  });
  it('gives way when two notes have the same file name', () => {
    const other = note('z', { file: 'a.md', title: 'a', body: 'Another' });
    const plan = pull([a], [remoteOf(other)], [name(other)], []);
    expect(plan.add[0]!.file).toBe('a-2.md');
    const push = planPush([a, ...plan.add], plan.base, [name(other)], new Set());
    expect(push.write.map((n) => n.file)).toEqual(['a.md', 'a-2.md']);
    expect(push.drop).toEqual([]);
  });
  it('sees that the same note under another id is the same note', () => {
    const plan = pull([note('local', { title: 'a', file: 'a.md' })], [remoteOf(a)], [name(a)], []);
    expect(plan.adopt).toEqual([{ from: 'local', to: 'a' }]);
    expect(plan.add).toEqual([]);
  });
  it('takes in a file someone put there by hand', () => {
    const plan = pull([], [{ file: 'hand.md', sha: 'h', text: '# By hand\n\nHi' }], [], []);
    expect(plan.add).toEqual([{ id: 'new1', title: 'By hand', body: 'Hi', tags: [], file: 'hand.md', edited: 99 }]);
    expect(planPush(plan.add, plan.base, [], new Set())).toEqual({ write: [], drop: [], names: [{ id: 'new1', file: 'hand.md', edited: 99 }] });
  });
  it('shows the first line that differs', () => {
    expect(difference('# A\n\nSame\n5 minutes', '# A\nSame\n10 minutes\nMore')).toEqual(['5 minutes', '10 minutes']);
    expect(difference('One', 'One\nTwo')).toEqual(['Ends here', 'Two']);
  });
});

describe('files on GitHub', () => {
  it('works out the same fingerprint as git', async () => {
    expect(await gitSha(new TextEncoder().encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });
  it('encrypts a file with its name, and opens it only with the same passphrase', async () => {
    const { keys, lock } = await newLock('correct horse');
    const secret = await encrypt(keys, 'notes/plan.md', new TextEncoder().encode('Hello'));
    expect(atob(secret)).not.toContain('plan');
    const again = (await openLock('correct horse', JSON.parse(JSON.stringify(lock))))!;
    const { path, content } = await decrypt(again, secret);
    expect([path, new TextDecoder().decode(content)]).toEqual(['notes/plan.md', 'Hello']);
    expect(await secretName(again, 'notes/plan.md')).toBe(await secretName(keys, 'notes/plan.md'));
    expect(await openLock('wrong horse', lock)).toBeUndefined();
  });
});
