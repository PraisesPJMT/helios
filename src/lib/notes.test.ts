import { describe, expect, it } from 'vitest';
import { type DiskFile, hash, planNotes, type Synced } from './note-sync';
import { cleanTag, editedText, fileFor, findNotes, fromFile, imagesIn, type Note, previewText, renameLinks, tagsOf, toFile, whenText } from './notes';
import { zip } from './zip';

const note = (over: Partial<Note> = {}): Note => ({ id: 'n', title: 'Plan', body: 'Text', tags: [], file: 'plan.md', edited: 1, ...over });

describe('files', () => {
  it('writes and reads back the same note', () => {
    const full = note({ title: 'Webhook retry', body: '## Rules\n\n- [x] One\n- [ ] Two', tags: ['work', 'api'] });
    expect(toFile(full)).toBe('---\ntags: [work, api]\n---\n\n# Webhook retry\n\n## Rules\n\n- [x] One\n- [ ] Two\n');
    expect(fromFile(toFile(full), 'x.md')).toEqual({ title: full.title, body: full.body, tags: full.tags });
    expect(fromFile(toFile(note({ body: '' })), 'x.md')).toEqual({ title: 'Plan', body: '', tags: [] });
  });
  it('reads files from other apps and keeps what it does not use', () => {
    const text = '---\r\naliases: [a]\r\ntags:\r\n  - Work\r\n  - "side project"\r\ncreated: 2026-01-01\r\n---\r\nNo heading here\r\n';
    const read = fromFile(text, 'My file.md');
    expect(read).toEqual({ title: 'My file', body: 'No heading here', tags: ['work', 'side-project'], front: 'aliases: [a]', created: new Date(2026, 0, 1).getTime() });
    expect(toFile(read)).toContain('created: 2026-01-01\naliases: [a]\n');
  });
  it('does not take a line across the page for the top of a file', () => {
    expect(fromFile('# A\n\n---\n\nB\n\n---\n', 'a.md').body).toBe('---\n\nB\n\n---');
  });
  it('gives every note its own name', () => {
    expect(fileFor('Ada’s “big” plan!', [])).toBe('adas-big-plan.md');
    expect(fileFor('Plan', ['Plan.md', 'plan-2.md'])).toBe('plan-3.md');
    expect(fileFor('日本語', [])).toBe('日本語.md');
    expect(fileFor('../..', [])).toBe('untitled.md');
  });
  it('cleans tags and finds pictures', () => {
    expect(cleanTag(' #Side Project] ')).toBe('side-project');
    expect(imagesIn('![a](images/x.png) ![b](https://a.b/c.png)')).toEqual(['x.png']);
  });
});

describe('lists', () => {
  it('shows the first words without the signs', () => {
    expect(previewText('\n- [ ] Cap **backoff** at [5](x) \\* [[Plan]]')).toBe('Cap backoff at 5 * Plan');
    expect(previewText('![a](images/b.png)\n\nAfter')).toBe('After');
  });
  it('finds every word, titles first', () => {
    const notes = [note({ id: 'a', title: 'Other', body: 'postgres index', edited: 9 }), note({ id: 'b', title: 'Postgres index', edited: 1 })];
    expect(findNotes(notes, 'index POSTGRES').map((n) => n.id)).toEqual(['b', 'a']);
    expect(findNotes(notes, 'mysql')).toEqual([]);
  });
  it('orders tags by use and dates by distance', () => {
    expect(tagsOf([note({ tags: ['a', 'b'] }), note({ tags: ['b'] })])).toEqual(['b', 'a']);
    const now = new Date(2026, 11, 21, 12);
    const text = (...d: [number, number, number, number]) => editedText(new Date(...d, 31).getTime(), now, true);
    expect([text(2026, 11, 21, 10), text(2026, 11, 20, 9), text(2026, 11, 18, 9), text(2026, 11, 14, 9), text(2025, 11, 14, 9)]).toEqual([
      '10:31', 'Yesterday', 'Fri', '14 Dec', '14 Dec 2025',
    ]);
  });
  it('follows a renamed note', () => {
    expect(renameLinks([note({ body: 'See [[Old]].' })], 'Old', 'New')[0]!.body).toBe('See [[New]].');
  });
});

describe('when a note was made', () => {
  const at = (...d: [number, number, number, number, number]) => new Date(...d).getTime();

  it('is kept in the file, to the minute', () => {
    const made = note({ created: at(2026, 11, 21, 9, 5) });
    expect(toFile(made)).toContain('created: 2026-12-21T09:05\n');
    expect(fromFile(toFile(made), 'x.md').created).toBe(made.created);
  });

  it('reads what other apps write, and leaves alone what it cannot read', () => {
    const read = (line: string) => fromFile(`---\n${line}\n---\n# A\n`, 'a.md');
    expect(read('created: 2026-12-21T09:05:30').created).toBe(at(2026, 11, 21, 9, 5) + 30_000);
    expect(read('created: "2026-12-21 09:05"').created).toBe(at(2026, 11, 21, 9, 5));
    expect(read('created: 2026-12-21T09:05:00Z').created).toBe(Date.UTC(2026, 11, 21, 9, 5));
    expect(read('created: last spring')).toEqual({ title: 'A', body: '', tags: [], front: 'created: last spring' });
    expect(read('created: 2026-99-99').front).toBe('created: 2026-99-99');
  });

  it('is said with the time', () => {
    const now = new Date(2026, 11, 21, 12, 0);
    expect(whenText(at(2026, 11, 21, 9, 5), now, true)).toBe('09:05');
    expect(whenText(at(2026, 11, 20, 9, 5), now, true)).toBe('Yesterday, 09:05');
    expect(whenText(at(2026, 10, 14, 16, 20), now, true)).toBe('14 Nov, 16:20');
    expect(whenText(at(2026, 10, 14, 0, 0), now, true)).toBe('14 Nov');
    expect(whenText(at(2026, 11, 21, 0, 0), now, true)).toBe('Today');
  });

  it('outlives a file that lost the line', () => {
    const made = note({ created: at(2026, 11, 21, 9, 5) });
    const old = hash(toFile(made));
    const plan = planNotes([made], [{ file: made.file, modified: 9, text: '# Plan\n\nNew\n' }], [{ id: made.id, file: made.file, modified: 5, fileHash: old, noteHash: old }], () => 'new');
    expect(plan.update[0]!.note).toMatchObject({ body: 'New', created: made.created });
  });
});

describe('planNotes', () => {
  const file = (over: Partial<DiskFile> = {}): DiskFile => ({ file: 'plan.md', modified: 5, text: toFile(note()), ...over });
  const pair = (over: Partial<Synced> = {}): Synced => ({ id: 'n', file: 'plan.md', modified: 5, fileHash: hash(toFile(note())), noteHash: hash(toFile(note())), ...over });
  let next = 0;
  const plan = (notes: Note[], disk: DiskFile[], index: Synced[]) => planNotes(notes, disk, index, () => `new${++next}`);
  const quiet = { add: [], update: [], write: [], remove: [] };

  it('does nothing when both agree', () => {
    expect(plan([note()], [file({ text: undefined })], [pair()])).toMatchObject({ ...quiet, keep: [{ id: 'n' }] });
    // Only touched, not changed.
    expect(plan([note()], [file({ modified: 9 })], [pair()])).toMatchObject({ ...quiet, keep: [{ modified: 9 }] });
  });
  it('writes a note that was edited', () => {
    expect(plan([note({ body: 'New' })], [file({ text: undefined })], [pair()])).toMatchObject({ ...quiet, write: [{ note: { body: 'New' } }] });
  });
  it('reads a file that was edited', () => {
    const { update, ...rest } = plan([note()], [file({ modified: 9, text: '# Plan\n\nFrom disk\n' })], [pair()]);
    expect(rest).toEqual({ add: [], write: [], remove: [], keep: [] });
    expect(update[0]).toMatchObject({ note: { id: 'n', body: 'From disk', edited: 9 }, synced: { modified: 9 } });
  });
  it('keeps both when both were edited', () => {
    const result = plan([note({ body: 'Mine' })], [file({ modified: 9, text: '# Plan\n\nTheirs\n' })], [pair()]);
    expect(result.write).toMatchObject([{ note: { id: 'n', body: 'Mine', file: 'plan.md' } }]);
    expect(result.add).toMatchObject([{ note: { title: 'Plan (from the folder)', body: 'Theirs', file: 'plan-from-the-folder.md' } }]);
    expect(result.add[0]!.synced).toBeUndefined();
  });
  it('writes a file again when it is gone, and never drops the note', () => {
    expect(plan([note()], [], [pair()])).toMatchObject({ ...quiet, write: [{ note: { id: 'n' } }] });
  });
  it('removes the file of a removed note, unless it was changed since', () => {
    expect(plan([], [file({ text: undefined })], [pair()])).toMatchObject({ ...quiet, remove: ['plan.md'] });
    const changed = plan([], [file({ modified: 9, text: '# Plan\n\nKeep me\n' })], [pair()]);
    expect(changed).toMatchObject({ remove: [], add: [{ note: { body: 'Keep me' } }] });
  });
  it('moves the file when the name changes', () => {
    expect(plan([note({ title: 'Goals', file: 'goals.md' })], [file({ text: undefined })], [pair()]).write).toMatchObject([{ note: { file: 'goals.md' }, old: 'plan.md' }]);
  });
  it('does not write over a file it does not know', () => {
    const fresh = plan([note({ body: 'Mine' })], [file({ text: '# Plan\n\nOlder\n' })], []);
    expect(fresh.write).toMatchObject([{ note: { file: 'plan-2.md' } }]);
    expect(fresh.add).toMatchObject([{ note: { file: 'plan.md', body: 'Older' }, synced: { file: 'plan.md' } }]);
    const renamed = plan([note({ title: 'Goals', file: 'goals.md' })], [file({ text: undefined }), file({ file: 'goals.md', text: 'Other' })], [pair()]);
    expect(renamed.write).toMatchObject([{ note: { file: 'goals-2.md' }, old: 'plan.md' }]);
    expect(renamed.add).toMatchObject([{ note: { file: 'goals.md' } }]);
  });
  it('recognises its own files when the same folder is chosen again', () => {
    expect(plan([note()], [file()], [])).toMatchObject({ ...quiet, keep: [{ id: 'n' }] });
  });
});

describe('zip', () => {
  it('holds the files', async () => {
    const bytes = new Uint8Array(await zip([{ path: 'a.md', data: 'hello' }], new Date(2026, 0, 1)).arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(14, true)).toBe(0x3610a686); // The known CRC-32 of "hello".
    expect(new TextDecoder().decode(bytes.slice(34, 39))).toBe('hello');
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
  });
});
