/** Web addresses: checking them, showing them, and knowing which site they belong to. */

/** A full address from what someone typed or pasted, or null if it is not a web address. */
export function toUrl(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  const local = /^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[\da-f:]+\])(?=[:/]|$)/i;
  const full = /^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `${local.test(text) ? 'http' : 'https'}://${text}`;
  try {
    const url = new URL(full);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!local.test(url.hostname) && !/[^.]\.[^.]{2,}$/.test(url.hostname)) return null;
    return url.pathname === '/' && !url.search && !url.hash ? url.href.replace(/\/$/, '') : url.href;
  } catch {
    return null;
  }
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** The address as a list shows it: no https, no www, no query. */
export function shortUrl(url: string): string {
  try {
    const { host, pathname } = new URL(url);
    return (host.replace(/^www\./, '') + pathname).replace(/\/([^/]*\.php)?$/, '');
  } catch {
    return url;
  }
}

/** Fills the search words, or the question, into an address that has %s in it. */
export const fillUrl = (url: string, words: string) => url.split('%s').join(encodeURIComponent(words));

interface Site {
  name: string;
  /** File name in src/assets/brands. */
  brand: string;
  /** Where to send a question, for assistants that take one in the address. */
  ask?: string;
}

export const SITES: Record<string, Site> = {
  'mail.google.com': { name: 'Gmail', brand: 'gmail' },
  'drive.google.com': { name: 'Google Drive', brand: 'drive' },
  'gemini.google.com': { name: 'Gemini', brand: 'gemini' },
  'google.com': { name: 'Google', brand: 'google' },
  'github.com': { name: 'GitHub', brand: 'github' },
  'gitlab.com': { name: 'GitLab', brand: 'gitlab' },
  'figma.com': { name: 'Figma', brand: 'figma' },
  'linear.app': { name: 'Linear', brand: 'linear' },
  'developer.mozilla.org': { name: 'MDN', brand: 'mdn' },
  'stackoverflow.com': { name: 'Stack Overflow', brand: 'stackoverflow' },
  'npmjs.com': { name: 'npm', brand: 'npm' },
  'vercel.com': { name: 'Vercel', brand: 'vercel' },
  'netlify.com': { name: 'Netlify', brand: 'netlify' },
  'cloudflare.com': { name: 'Cloudflare', brand: 'cloudflare' },
  'mail.proton.me': { name: 'Proton Mail', brand: 'protonmail' },
  'drive.proton.me': { name: 'Proton Drive', brand: 'protondrive' },
  'youtube.com': { name: 'YouTube', brand: 'youtube' },
  'wikipedia.org': { name: 'Wikipedia', brand: 'wikipedia' },
  'duckduckgo.com': { name: 'DuckDuckGo', brand: 'duckduckgo' },
  'bing.com': { name: 'Bing', brand: 'bing' },
  'brave.com': { name: 'Brave', brand: 'brave' },
  'claude.ai': { name: 'Claude', brand: 'claude', ask: 'https://claude.ai/new?q=%s' },
  'chatgpt.com': { name: 'ChatGPT', brand: 'chatgpt', ask: 'https://chatgpt.com/?q=%s' },
  'copilot.microsoft.com': { name: 'Copilot', brand: 'copilot', ask: 'https://copilot.microsoft.com/?q=%s' },
  'perplexity.ai': { name: 'Perplexity', brand: 'perplexity', ask: 'https://www.perplexity.ai/search?q=%s' },
  'mistral.ai': { name: 'Mistral', brand: 'mistral', ask: 'https://chat.mistral.ai/chat?q=%s' },
  'deepseek.com': { name: 'DeepSeek', brand: 'deepseek' },
  'grok.com': { name: 'Grok', brand: 'grok', ask: 'https://grok.com/?q=%s' },
};

/** The known site an address belongs to. The most exact match wins, so Gmail is not Google. */
export function siteOf(url: string): Site | undefined {
  const parts = hostOf(url).split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const site = SITES[parts.slice(i).join('.')];
    if (site) return site;
  }
}

/** A first guess at a name: "Linear" for https://linear.app. */
export function nameFromUrl(url: string): string {
  const known = siteOf(url);
  if (known) return known.name;
  const host = hostOf(url);
  if (/^[\d.]+$|^\[|^localhost$/.test(host)) return host;
  const parts = host.split('.');
  // example.co.uk: the name is one step further left.
  const last = parts.length > 2 && /^(co|com|org|net|ac|gov|edu)$/.test(parts.at(-2)!) ? -3 : -2;
  const word = parts.at(last) ?? '';
  return word.charAt(0).toUpperCase() + word.slice(1);
}
