import { describe, expect, it } from 'vitest';
import { createMatcher, keysProblem, keysText, SHORTCUT_IDS, SHORTCUTS, type ShortcutId, stepOf } from './shortcuts';

const press = (key: string, code: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) =>
  ({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });

describe('stepOf', () => {
  it('names a press the same on every computer', () => {
    expect(stepOf(press('k', 'KeyK', { metaKey: true }), true)).toBe('Mod+K');
    expect(stepOf(press('k', 'KeyK', { ctrlKey: true }), false)).toBe('Mod+K');
    expect(stepOf(press('D', 'KeyD', { shiftKey: true }), false)).toBe('Shift+D');
    expect(stepOf(press('?', 'Slash', { shiftKey: true }), false)).toBe('?');
    expect(stepOf(press(' ', 'Space'), false)).toBe('Space');
    expect(stepOf(press(',', 'Comma', { metaKey: true }), true)).toBe('Mod+,');
    // Alt on a Mac types "∂", but the key is still D.
    expect(stepOf(press('∂', 'KeyD', { altKey: true }), true)).toBe('Alt+D');
    expect(stepOf(press('Shift', 'ShiftLeft', { shiftKey: true }), false)).toBeUndefined();
  });
});

describe('keysText', () => {
  it('writes key caps', () => {
    expect(keysText('Mod+K', true)).toBe('⌘ K');
    expect(keysText('Mod+K', false)).toBe('Ctrl K');
    expect(keysText('G H', false)).toBe('G H');
    expect(keysText('', false)).toBe('');
  });
});

describe('keysProblem', () => {
  it('finds keys that clash', () => {
    expect(keysProblem('newTask', 'Shift+T', {}, false)).toBeNull();
    expect(keysProblem('newTask', 'N', {}, false)).toMatch(/New note uses N/);
    expect(keysProblem('newTask', 'G', {}, false)).toMatch(/Home uses G H/);
    expect(keysProblem('home', 'G', {}, false)).toMatch(/uses G C/);
    expect(keysProblem('newTask', 'Mod+T', {}, false)).toMatch(/browser keeps Ctrl T/);
    expect(keysProblem('newTask', 'N', { newNote: '' }, false)).toBeNull();
    expect(keysProblem('newTask', '', {}, false)).toBeNull();
  });
  it('starts with none', () => {
    for (const id of SHORTCUT_IDS) expect(keysProblem(id, SHORTCUTS[id].keys, {}, false)).toBeNull();
  });
});

describe('createMatcher', () => {
  const all = () => Object.fromEntries(SHORTCUT_IDS.map((id) => [id, SHORTCUTS[id].keys])) as Record<ShortcutId, string>;
  it('follows one and two step shortcuts', () => {
    const match = createMatcher(all);
    expect(match('Mod+K', 0)).toBe('palette');
    expect(match('G', 0)).toBe('waiting');
    expect(match('N', 500)).toBe('notes');
    expect(match('N', 600)).toBe('newNote');
    expect(match('G', 1000)).toBe('waiting');
    // Too late for the second key: N is New note again.
    expect(match('N', 3000)).toBe('newNote');
    expect(match('X', 3100)).toBeUndefined();
  });
});
