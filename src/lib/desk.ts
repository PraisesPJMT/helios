import { browser } from 'wxt/browser';
import type { Item } from './list';
import { createList } from './list-store';
import { createStore } from './store';

export const deskOptions = createStore('helios:desk', {
  /** Pull requests that wait for your review. */
  reviews: true,
  /** Your own pull requests, with their checks. */
  mine: true,
  /** A notification when a check fails on one of your pull requests. */
  alerts: false,
  /** False once "Not now" was pressed on the GitHub card, so it stops asking. */
  offerGitHub: true,
  ports: [3000, 5173, 5432, 6379, 8080],
  jwt: true,
  regex: true,
  snippets: true,
  convert: true,
  time: true,
  status: true,
});
export type DeskOptions = ReturnType<typeof deskOptions.get>;

// ---- Snippets

export interface Snippet extends Item {
  title: string;
  code: string;
}

export const snippetList = createList<Snippet>('snippets', [
  { id: 'reset-soft', title: 'Undo last commit, keep changes', code: 'git reset --soft HEAD~1' },
  { id: 'free-port', title: 'Free a busy port', code: 'lsof -ti:3000 | xargs kill' },
  { id: 'compose-logs', title: 'Follow container logs', code: 'docker compose logs -f api' },
]);

// ---- Local servers

/** What usually runs on a port, for when the server does not say. */
export const KNOWN_PORTS: Record<number, { name: string; web: boolean }> = {
  80: { name: 'web server', web: true },
  1313: { name: 'hugo', web: true },
  3000: { name: 'dev server', web: true },
  3001: { name: 'dev server', web: true },
  3306: { name: 'mysql', web: false },
  4000: { name: 'dev server', web: true },
  4200: { name: 'angular', web: true },
  4321: { name: 'astro', web: true },
  5000: { name: 'dev server', web: true },
  5173: { name: 'vite', web: true },
  5432: { name: 'postgres', web: false },
  6006: { name: 'storybook', web: true },
  6379: { name: 'redis', web: false },
  8000: { name: 'dev server', web: true },
  8080: { name: 'dev server', web: true },
  8888: { name: 'jupyter', web: true },
  9000: { name: 'dev server', web: true },
  9200: { name: 'elasticsearch', web: true },
  11211: { name: 'memcached', web: false },
  27017: { name: 'mongodb', web: false },
};

export const validPort = (n: number) => Number.isInteger(n) && n >= 1 && n <= 65535;

export const LOCALHOST = ['http://localhost/*', 'http://127.0.0.1/*'];

/** Reading local servers needs the person's leave. Call it straight from a click. */
export const allowLocalhost = () => browser.permissions.request({ origins: LOCALHOST });
export const mayReachLocalhost = () => browser.permissions.contains({ origins: LOCALHOST }).catch(() => false);

/**
 * running: it answered. stopped: nothing answered. unknown: not a web server, and a browser
 * can only speak to web servers, so it cannot tell.
 */
export type PortState = 'running' | 'stopped' | 'unknown';

export interface PortCheck {
  port: number;
  state: PortState;
  name: string;
}

/** Most of all, the page's own title. */
export function serverName(port: number, html: string | undefined): string {
  const title = html && /<title[^>]*>([^<]{1,80})<\/title>/i.exec(html)?.[1]?.trim();
  return title || KNOWN_PORTS[port]?.name || 'web server';
}

const ASK_FOR = 1500;

export async function checkPort(port: number): Promise<PortCheck> {
  const known = KNOWN_PORTS[port];
  try {
    const response = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(ASK_FOR), credentials: 'omit', cache: 'no-store', redirect: 'follow' });
    const type = response.headers.get('content-type') ?? '';
    const html = type.includes('html') ? (await response.text()).slice(0, 4000) : undefined;
    return { port, state: 'running', name: serverName(port, html) };
  } catch {
    return { port, state: known && !known.web ? 'unknown' : 'stopped', name: known?.name ?? '' };
  }
}

// ---- Service status

/** Status pages that follow Atlassian Statuspage, which lets any page read them. */
export const SERVICES = [
  { name: 'GitHub', url: 'https://www.githubstatus.com' },
  { name: 'npm', url: 'https://status.npmjs.org' },
  { name: 'Vercel', url: 'https://www.vercel-status.com' },
];

export type Health = 'working' | 'slow' | 'down' | 'unknown';

export interface ServiceStatus {
  name: string;
  url: string;
  health: Health;
  /** In the service's own words, when it is not simply working. */
  words: string;
}

export function readStatus(name: string, url: string, answer: unknown): ServiceStatus {
  const status = (answer as { status?: { indicator?: string; description?: string } } | null)?.status;
  const health: Health = !status?.indicator ? 'unknown' : status.indicator === 'none' ? 'working' : status.indicator === 'minor' || status.indicator === 'maintenance' ? 'slow' : 'down';
  const words = health === 'working' ? 'Working' : health === 'unknown' ? 'Not known' : (status?.description ?? '');
  return { name, url, health, words };
}

export async function fetchStatus({ name, url }: (typeof SERVICES)[number]): Promise<ServiceStatus> {
  try {
    const response = await fetch(`${url}/api/v2/status.json`, { credentials: 'omit', cache: 'no-store' });
    return readStatus(name, url, response.ok ? await response.json() : null);
  } catch {
    return readStatus(name, url, null);
  }
}
