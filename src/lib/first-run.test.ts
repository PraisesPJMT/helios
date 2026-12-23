import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstRunStore, greeting, noticeNewInstall } from './first-run';
import { fromOpsis } from './opsis';
import { shortcutOn, toolOfPath, type ToolsOn } from './tools';

const at = (hour: number) => new Date(2026, 11, 22, hour, 30);

function fakeStorage(keys: string[]) {
  const data = new Map(keys.map((k) => [k, '{}']));
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('first run', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('greets by the time of day', () => {
    expect(greeting(at(9))).toBe('Good morning');
    expect(greeting(at(14))).toBe('Good afternoon');
    expect(greeting(at(20))).toBe('Good evening');
    expect(greeting(at(2))).toBe('Good evening');
  });

  it('starts only where Helios has kept nothing', () => {
    vi.stubGlobal('localStorage', fakeStorage(['helios:clock', 'other']));
    noticeNewInstall();
    expect(firstRunStore.get().done).toBe(true);

    const fresh = fakeStorage(['opsis_settings', 'helios:bookmarks-added']);
    vi.stubGlobal('localStorage', fresh);
    noticeNewInstall();
    expect(firstRunStore.get().done).toBe(false);
    expect(fresh.getItem('helios:first-run')).toBe('{"done":false}');
  });
});

describe('tools that are off', () => {
  const on: ToolsOn = { calendar: true, notes: false, ideas: true, tasks: true, timer: false, desk: true };

  it('knows the tool of a page', () => {
    expect(toolOfPath('/notes')).toBe('notes');
    expect(toolOfPath('/desk?tool=JSON')).toBe('desk');
    expect(toolOfPath('/settings/notes')).toBeUndefined();
    expect(toolOfPath('/')).toBeUndefined();
  });

  it('leaves their shortcuts alone', () => {
    expect(shortcutOn('newNote', on)).toBe(false);
    expect(shortcutOn('focus', on)).toBe(false);
    expect(shortcutOn('tasks', on)).toBe(true);
    expect(shortcutOn('palette', on)).toBe(true);
  });
});

describe('fromOpsis', () => {
  let n = 0;
  const id = () => `id${++n}`;

  it('brings over the theme, clock, lists and quotes', () => {
    const from = fromOpsis(
      {
        theme: 'dark',
        accent: 'emerald',
        clockStyle: 'analog',
        showQuotes: false,
        searchEngineId: 'ddg',
        searchEngines: [
          { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=' },
          { id: 'ddg', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
          { id: 'bad', name: 'Broken', url: 'javascript:alert(1)' },
        ],
        aiChats: [
          { name: 'Claude', url: 'https://claude.ai', enabled: true },
          { name: 'Grok', url: 'https://x.ai', enabled: false },
        ],
        bookmarks: [{ title: 'Gmail', url: 'https://mail.google.com', favicon: 'logos:google-gmail' }, { title: '', url: 'https://x' }],
      },
      id,
    )!;
    expect(from.appearance).toEqual({ mode: 'dark', dark: 'midnight', accent: 'mint' });
    expect(from.clock).toEqual({ kind: 'analog' });
    expect(from.quotesOnHome).toBe(false);
    expect(from.engines!.map((e) => [e.name, e.code, e.url])).toEqual([
      ['DuckDuckGo', 'd', 'https://duckduckgo.com/?q=%s'],
      ['Google', 'g', 'https://www.google.com/search?q=%s'],
    ]);
    expect(from.aiLinks!.map((a) => a.name)).toEqual(['Claude']);
    expect(from.bookmarks).toEqual([{ id: expect.any(String), name: 'Gmail', url: 'https://mail.google.com' }]);
  });

  it('follows the computer for the system theme, and ignores what is not settings', () => {
    expect(fromOpsis({ theme: 'system' })!.appearance).toEqual({ mode: 'pair', schedule: 'system' });
    expect(fromOpsis({})).toEqual({ appearance: {}, clock: {} });
    expect(fromOpsis('nonsense')).toBeNull();
    expect(fromOpsis(null)).toBeNull();
  });
});
