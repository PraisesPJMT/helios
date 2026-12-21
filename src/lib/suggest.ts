import { browser } from 'wxt/browser';
import { fillUrl, siteOf } from './links';

const google = 'https://suggestqueries.google.com/complete/search?client=firefox&ie=utf-8&oe=utf-8&q=%s';

// Only engines with a suggestion service of their own, so words meant for one engine never go to another.
// Each one answers with ["the words", ["a suggestion", ...]].
const SERVICES: Record<string, string> = {
  google,
  youtube: `${google}&ds=yt`,
  duckduckgo: 'https://duckduckgo.com/ac/?type=list&q=%s',
  wikipedia: 'https://en.wikipedia.org/w/api.php?action=opensearch&format=json&origin=*&limit=6&search=%s',
};

// Wikipedia lets every page read its answers, so it needs no permission. Keep in step with wxt.config.ts.
const origins = ['https://suggestqueries.google.com/*', 'https://duckduckgo.com/*'];

/** Asks the browser for permission. Call it straight from a click. */
export async function allowSuggestions(): Promise<boolean> {
  if (import.meta.env.BROWSER === 'firefox') {
    try {
      // Firefox also wants to say that search words are sent. Versions before 140 do not know this.
      const request = { origins, data_collection: ['searchTerms'] };
      return browser.permissions.request(request);
    } catch {
      // Ask without it, below.
    }
  }
  return browser.permissions.request({ origins });
}

export const forgetSuggestions = async () => browser.permissions.remove({ origins });

/** Suggestions for what is typed so far. An engine without any, or a failed request, gives none. */
export async function suggest(engineUrl: string, words: string, signal: AbortSignal): Promise<string[]> {
  const service = SERVICES[siteOf(engineUrl)?.brand ?? ''];
  if (!service || !words) return [];
  try {
    const response = await fetch(fillUrl(service, words), { signal, credentials: 'omit' });
    return readSuggestions(await response.json(), words);
  } catch {
    return [];
  }
}

export function readSuggestions(answer: unknown, words: string): string[] {
  const found = Array.isArray(answer) && Array.isArray(answer[1]) ? answer[1] : [];
  const seen = new Set([words.toLowerCase()]);
  return found
    .filter((s): s is string => typeof s === 'string' && !seen.has(s.toLowerCase()) && !!seen.add(s.toLowerCase()))
    .slice(0, 5);
}
