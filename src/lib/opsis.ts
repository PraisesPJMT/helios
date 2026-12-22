import { type Appearance, appearanceStore } from './appearance';
import { clockStore } from './clock';
import { type AiLink, aiList, type Bookmark, bookmarkList, type Engine, engineList, KNOWN_ENGINES, newId } from './lists';
import { quoteOptions } from './quotes';

/** Where Opsis kept its settings. Helios can read them only when it replaced Opsis, as the same extension. */
export const OPSIS_KEY = 'opsis_settings';

const ACCENTS: Record<string, Appearance['accent']> = {
  indigo: 'indigo', violet: 'indigo', rose: 'rose', pink: 'rose', orange: 'sun', amber: 'sun',
  emerald: 'mint', teal: 'mint', sky: 'sky', slate: 'mono',
};

export interface FromOpsis {
  appearance: Partial<Appearance>;
  clock: { kind?: 'digital' | 'analog' };
  quotesOnHome?: boolean;
  engines?: Engine[];
  aiLinks?: AiLink[];
  bookmarks?: Bookmark[];
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const web = (v: unknown) => {
  const url = text(v);
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
};
const records = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);

/** Turns what Opsis saved into Helios settings and lists. Anything it does not know is left out. */
export function fromOpsis(raw: unknown, id: () => string = newId): FromOpsis | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const out: FromOpsis = { appearance: {}, clock: {} };

  if (o.theme === 'light') Object.assign(out.appearance, { mode: 'light', light: 'daylight' });
  else if (o.theme === 'dark') Object.assign(out.appearance, { mode: 'dark', dark: 'midnight' });
  else if (o.theme === 'system') Object.assign(out.appearance, { mode: 'pair', schedule: 'system' });
  const accent = ACCENTS[text(o.accent)];
  if (accent) out.appearance.accent = accent;

  if (o.clockStyle === 'digital' || o.clockStyle === 'analog') out.clock.kind = o.clockStyle;
  if (typeof o.showQuotes === 'boolean') out.quotesOnHome = o.showQuotes;

  // Opsis put the words at the end of the address; Helios marks the place with %s.
  if (Array.isArray(o.searchEngines)) {
    // The engine Opsis searched with comes first, as Helios searches with the first one.
    const all = records(o.searchEngines);
    const chosen = all.findIndex((e) => e.id === o.searchEngineId);
    if (chosen > 0) all.unshift(...all.splice(chosen, 1));
    const used = new Set<string>();
    const engines = all.flatMap((e): Engine[] => {
      const name = text(e.name);
      const base = web(e.url);
      if (!name || !base) return [];
      const url = base.includes('%s') ? base : `${base}%s`;
      const known = KNOWN_ENGINES.find((k) => new URL(k.url).host === new URL(url).host)?.code;
      const code = [known, name[0]!.toLowerCase(), name.slice(0, 2).toLowerCase(), name.toLowerCase().replace(/\W/g, '')].find(
        (c): c is string => !!c && !used.has(c),
      );
      if (!code) return [];
      used.add(code);
      return [{ id: id(), name, url, code }];
    });
    if (engines.length > 0) out.engines = engines;
  }
  if (Array.isArray(o.aiChats)) {
    const links = records(o.aiChats)
      .filter((a) => a.enabled !== false)
      .flatMap((a): AiLink[] => (text(a.name) && web(a.url) ? [{ id: id(), name: text(a.name), url: web(a.url) }] : []));
    out.aiLinks = links;
  }
  if (Array.isArray(o.bookmarks)) {
    out.bookmarks = records(o.bookmarks).flatMap((b): Bookmark[] =>
      text(b.title) && web(b.url) ? [{ id: id(), name: text(b.title), url: web(b.url) }] : [],
    );
  }
  return out;
}

/** What Opsis left in this browser, if Helios can see it. */
export function readOpsis(): FromOpsis | null {
  try {
    return fromOpsis(JSON.parse(localStorage.getItem(OPSIS_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

export function applyOpsis(from: FromOpsis) {
  if (Object.keys(from.appearance).length > 0) appearanceStore.set(from.appearance);
  if (from.clock.kind) clockStore.set({ kind: from.clock.kind });
  if (from.quotesOnHome !== undefined) quoteOptions.set({ onHome: from.quotesOnHome });
  if (from.engines) engineList.update(() => from.engines!);
  if (from.aiLinks) aiList.update(() => from.aiLinks!);
  if (from.bookmarks) bookmarkList.update(() => from.bookmarks!);
}
