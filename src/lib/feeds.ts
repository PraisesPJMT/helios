import { browser } from 'wxt/browser';
import { addMonths, type Calendar, calendarList, type Feed, feedList } from './calendar';
import { remove } from './list';
import { toUrl } from './links';

const HOUR = 3_600_000;
/** How old a copy may get, and how long to wait after a failure. */
const FRESH_FOR = HOUR;
const TRY_AGAIN_AFTER = HOUR / 4;

/** A calendar address from what was typed. Calendar apps like to write https as webcal. */
export const toFeedUrl = (typed: string) => toUrl(typed.trim().replace(/^webcals?:/i, 'https:'));

/** Asks the browser to let Helios read one site. Call it straight from a click. */
export async function allowSite(url: string): Promise<boolean> {
  const { protocol, hostname } = new URL(url);
  return browser.permissions.request({ origins: [`${protocol}//${hostname}/*`] });
}

/** Reads an address, keeping a year back and two years ahead. */
export async function readFeed(id: string, url: string): Promise<{ feed: Feed; name?: string }> {
  const response = await fetch(url, { credentials: 'omit', cache: 'no-cache' });
  if (!response.ok) throw new Error(`The address answered ${response.status}`);
  const { readIcs } = await import('./ics');
  const now = new Date();
  const { events, name } = readIcs(await response.text(), id, addMonths(now, -12), addMonths(now, 25));
  return { feed: { id, url, events, fetched: now.getTime(), tried: now.getTime() }, name };
}

export const saveFeed = (feed: Feed) => feedList.update((all) => [...remove(all, feed.id), feed]);

/** Whether the last try failed, so what is shown may be out of date. */
export const isStale = (feed: Feed | undefined) => !!feed && feed.tried > feed.fetched;

export const isDue = (feed: Feed | undefined, url: string, now: number) =>
  !feed || feed.url !== url || now - (isStale(feed) ? feed.tried + TRY_AGAIN_AFTER - FRESH_FOR : feed.fetched) >= FRESH_FOR;

const reading = new Set<string>();

/** Reads again every address whose copy is old. A failure keeps the last good copy. */
export async function refreshFeeds(calendars: Calendar[], feeds: Feed[]) {
  await Promise.all(
    calendars.map(async ({ id, url }) => {
      if (!url || reading.has(id)) return;
      const old = feeds.find((f) => f.id === id);
      if (!isDue(old, url, Date.now())) return;
      reading.add(id);
      try {
        const { feed } = await readFeed(id, url);
        // It may have been removed in the meantime.
        if (calendarList.get().some((c) => c.id === id)) saveFeed(feed);
      } catch {
        saveFeed(old?.url === url ? { ...old, tried: Date.now() } : { id, url, events: [], fetched: 0, tried: Date.now() });
      } finally {
        reading.delete(id);
      }
    }),
  );
}
