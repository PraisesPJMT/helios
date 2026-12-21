import type { AiLink, Engine } from './lists';
import { fillUrl, siteOf } from './links';

/** The word that sends a question to an assistant instead of a search engine. */
export const ASK_CODE = 'ai';

export interface Query {
  engine: Engine | undefined;
  /** The assistant to ask, when the text starts with "ai ". */
  ask?: AiLink;
  words: string;
}

/** The first assistant that takes a question in its address. Gemini, for one, does not. */
export const askable = (links: AiLink[]) => links.find((link) => siteOf(link.url)?.ask);

/** "gh react" is a search for "react" on GitHub. Anything else goes to the chosen engine. */
export function readQuery(text: string, engines: Engine[], chosen?: Engine, assistant?: AiLink): Query {
  const [, code, rest] = /^\s*(\S+)\s+(.*)$/s.exec(text) ?? [];
  const typed = code?.toLowerCase();
  if (assistant && typed === ASK_CODE) return { engine: chosen, ask: assistant, words: rest!.trim() };
  const engine = typed && engines.find((e) => e.code.toLowerCase() === typed);
  if (engine) return { engine, words: rest!.trim() };
  return { engine: chosen ?? engines[0], words: text.trim() };
}

/** Where a query goes, or null when there is nothing to search for. */
export function queryUrl({ engine, ask, words }: Query): string | null {
  const url = ask ? siteOf(ask.url)?.ask : engine?.url;
  return url && words ? fillUrl(url, words) : null;
}

/** What is wrong with a short code, or null. */
export function codeProblem(code: string, others: Engine[]): string | null {
  if (!code) return 'Add a short code, such as “b”.';
  if (/\s/.test(code)) return 'A short code cannot have spaces.';
  if (code.toLowerCase() === ASK_CODE) return '“ai” already asks your assistant. Try another code.';
  const taken = others.find((e) => e.code.toLowerCase() === code.toLowerCase());
  return taken ? `${taken.name} already uses “${code}”. Try another code.` : null;
}
