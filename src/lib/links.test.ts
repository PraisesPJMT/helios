import { describe, expect, it } from 'vitest';
import { BRANDS } from './brands';
import { fillUrl, nameFromUrl, shortUrl, siteOf, SITES, toUrl } from './links';
import { KNOWN_AI_LINKS, KNOWN_ENGINES, notAdded } from './lists';

describe('toUrl', () => {
  it.each([
    ['linear.app', 'https://linear.app'],
    [' https://linear.app/ ', 'https://linear.app'],
    ['linear.app/team?x=1', 'https://linear.app/team?x=1'],
    ['localhost:11434', 'http://localhost:11434'],
    ['192.168.1.4:8080/a', 'http://192.168.1.4:8080/a'],
    ['http://[::1]:3000', 'http://[::1]:3000'],
    ['search.brave.com/search?q=%s', 'https://search.brave.com/search?q=%s'],
  ])('reads %s', (typed, url) => expect(toUrl(typed)).toBe(url));

  it.each(['', 'linear', 'my notes', 'javascript:alert(1)', 'javascript://a.com/%0Aalert(1)', 'file:///etc/passwd', 'data:text/html,x', 'https://', 'a.b'])(
    'refuses %j',
    (typed) => expect(toUrl(typed)).toBeNull(),
  );
});

describe('addresses in lists', () => {
  it('shows the short form', () => {
    expect(shortUrl('https://www.google.com/search?q=%s')).toBe('google.com/search');
    expect(shortUrl('https://mail.google.com')).toBe('mail.google.com');
    expect(shortUrl('http://localhost:11434')).toBe('localhost:11434');
    expect(shortUrl(KNOWN_ENGINES.find((e) => e.code === 'w')!.url)).toBe('wikipedia.org');
  });
  it('fills in the words safely', () => {
    expect(fillUrl('https://x.com/?q=%s&again=%s', 'a & b $&')).toBe('https://x.com/?q=a%20%26%20b%20%24%26&again=a%20%26%20b%20%24%26');
  });
});

describe('known sites', () => {
  it('prefers the most exact match', () => {
    expect(siteOf('https://mail.google.com')?.brand).toBe('gmail');
    expect(siteOf('https://www.google.com')?.brand).toBe('google');
    expect(siteOf('https://en.wikipedia.org')?.brand).toBe('wikipedia');
    expect(siteOf('https://notgithub.com')).toBeUndefined();
  });
  it('guesses a name', () => {
    expect(nameFromUrl('https://github.com/me')).toBe('GitHub');
    expect(nameFromUrl('https://www.example.co.uk')).toBe('Example');
    expect(nameFromUrl('https://news.example.com')).toBe('Example');
    expect(nameFromUrl('http://localhost:11434')).toBe('localhost');
  });
  it('has an icon for every one', () => {
    for (const { brand } of Object.values(SITES)) expect(BRANDS[brand], brand).toContain('<svg');
  });
  it('offers only what is not in the list yet', () => {
    const have = KNOWN_AI_LINKS.filter((k) => !['Mistral', 'DeepSeek', 'Grok'].includes(k.name));
    expect(notAdded(KNOWN_AI_LINKS, have).map((k) => k.name)).toEqual(['Mistral', 'DeepSeek', 'Grok']);
    expect(notAdded(KNOWN_AI_LINKS, [{ url: 'https://mistral.ai/chat' }])[0]?.name).toBe('DeepSeek');
  });
});

describe('bookmarks added later', () => {
  it('knows the new sites by name and icon', async () => {
    const { nameFromUrl, siteOf } = await import('./links');
    expect(nameFromUrl('https://mail.proton.me/u/0/inbox')).toBe('Proton Mail');
    expect(nameFromUrl('https://drive.proton.me')).toBe('Proton Drive');
    expect(siteOf('https://dash.cloudflare.com')?.brand).toBe('cloudflare');
    expect(siteOf('https://app.netlify.com')?.brand).toBe('netlify');
  });

  it('adds each once, and not where that site is already kept', async () => {
    const { addNewBookmarks } = await import('./lists');
    const ids = (list: { id: string }[]) => list.map((b) => b.id);
    expect(ids(addNewBookmarks([], []))).toEqual(['netlify', 'cloudflare', 'proton-mail', 'proton-drive']);
    expect(ids(addNewBookmarks([{ id: 'x', name: 'Mine', url: 'https://www.netlify.com' }], []))).toEqual(['cloudflare', 'proton-mail', 'proton-drive']);
    expect(ids(addNewBookmarks([], ['netlify', 'cloudflare']))).toEqual(['proton-mail', 'proton-drive']);
  });
});
