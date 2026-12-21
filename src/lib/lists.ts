import { insertAt, type Item, remove } from './list';
import { createList, type List } from './list-store';
import { siteOf } from './links';
import { createStore } from './store';
import { showToast } from './toast';

export interface Bookmark extends Item {
  name: string;
  url: string;
  /** The person's own picture, as a data address. Otherwise the site's icon is used. */
  icon?: string;
}

export interface Engine extends Item {
  name: string;
  /** Has %s where the search words go. */
  url: string;
  code: string;
}

export interface AiLink extends Item {
  name: string;
  url: string;
}

export interface Quote extends Item {
  text: string;
  author: string;
}

const withIds = <T extends { name: string }>(items: T[]) =>
  items.map((item) => ({ id: item.name.toLowerCase().replaceAll(' ', '-'), ...item }));

export const newId = () => crypto.randomUUID();

export const bookmarkList = createList<Bookmark>('bookmarks', withIds([
  { name: 'Gmail', url: 'https://mail.google.com' },
  { name: 'Google Drive', url: 'https://drive.google.com' },
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'GitLab', url: 'https://gitlab.com' },
  { name: 'Figma', url: 'https://www.figma.com' },
  { name: 'MDN', url: 'https://developer.mozilla.org' },
  { name: 'Stack Overflow', url: 'https://stackoverflow.com' },
  { name: 'npm', url: 'https://www.npmjs.com' },
  { name: 'Vercel', url: 'https://vercel.com' },
]));

const ENGINES = withIds([
  { name: 'Google', code: 'g', url: 'https://www.google.com/search?q=%s' },
  { name: 'DuckDuckGo', code: 'd', url: 'https://duckduckgo.com/?q=%s' },
  { name: 'GitHub', code: 'gh', url: 'https://github.com/search?q=%s' },
  { name: 'npm', code: 'npm', url: 'https://www.npmjs.com/search?q=%s' },
  { name: 'YouTube', code: 'yt', url: 'https://www.youtube.com/results?search_query=%s' },
  { name: 'Wikipedia', code: 'w', url: 'https://www.wikipedia.org/search-redirect.php?family=wikipedia&language=en&search=%s' },
]);
/** Offered when adding one. Defaults that were removed are offered again. */
export const KNOWN_ENGINES = [
  ...withIds([
    { name: 'Bing', code: 'b', url: 'https://www.bing.com/search?q=%s' },
    { name: 'Kagi', code: 'k', url: 'https://kagi.com/search?q=%s' },
    { name: 'Stack Overflow', code: 'so', url: 'https://stackoverflow.com/search?q=%s' },
    { name: 'MDN', code: 'mdn', url: 'https://developer.mozilla.org/en-US/search?q=%s' },
  ]),
  ...ENGINES,
];
export const engineList = createList<Engine>('engines', ENGINES);

const AI_LINKS = withIds([
  { name: 'Claude', url: 'https://claude.ai' },
  { name: 'ChatGPT', url: 'https://chatgpt.com' },
  { name: 'Gemini', url: 'https://gemini.google.com' },
  { name: 'Copilot', url: 'https://copilot.microsoft.com' },
  { name: 'Perplexity', url: 'https://www.perplexity.ai' },
]);
export const KNOWN_AI_LINKS = [
  ...withIds([
    { name: 'Mistral', url: 'https://chat.mistral.ai' },
    { name: 'DeepSeek', url: 'https://chat.deepseek.com' },
    { name: 'Grok', url: 'https://grok.com' },
  ]),
  ...AI_LINKS,
];
export const aiList = createList<AiLink>('ai-links', AI_LINKS);

export const quoteList = createList<Quote>('quotes', [
  { id: 'make-it-work', text: 'Make it work, make it right, make it fast.', author: 'Kent Beck' },
  { id: 'first-solve', text: 'First, solve the problem. Then, write the code.', author: 'John Johnson' },
  { id: 'simplicity', text: 'Simplicity is the soul of efficiency.', author: 'Austin Freeman' },
  { id: 'invent-it', text: 'The best way to predict the future is to invent it.', author: 'Alan Kay' },
]);

export const bookmarkOptions = createStore('helios:bookmarks', { onHome: true, names: false, newTab: false });
/** Suggestions start off: they need the browser's permission, and send what is typed to the engine. */
export const searchOptions = createStore('helios:search', { mine: true, suggestions: false, newTab: false });
export const aiOptions = createStore('helios:ai-links', { onHome: true, names: true, ask: true, newTab: true });

/** The known ones that are not in the list yet, compared by site. */
export const notAdded = <T extends { url: string }>(known: T[], items: { url: string }[]) =>
  known.filter((k) => !items.some((i) => i.url === k.url || (siteOf(i.url) && siteOf(i.url) === siteOf(k.url))));

/** Removes an item at once and offers to put it back. */
export function removeWithUndo<T extends Item>(list: List<T>, items: T[], item: T, name: string) {
  const index = items.findIndex((i) => i.id === item.id);
  list.update((all) => remove(all, item.id));
  showToast(`${name} removed`, () => list.update((all) => insertAt(all, item, index)));
}
