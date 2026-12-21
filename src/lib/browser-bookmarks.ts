import { browser } from 'wxt/browser';
import { shortUrl } from './links';

interface TreeNode {
  title: string;
  url?: string;
  children?: TreeNode[];
}

export interface Found {
  name: string;
  url: string;
  folder: string;
}

/** Every web page in the browser's bookmarks, once each, leaving out the ones already in Helios. */
export function findPages(tree: TreeNode[], have: { url: string }[]): Found[] {
  const plain = (url: string) => url.replace(/\/$/, '');
  const seen = new Set(have.map((b) => plain(b.url)));
  const found: Found[] = [];
  const walk = (nodes: TreeNode[], folder: string) => {
    for (const { title, url, children } of nodes) {
      if (children) walk(children, title || folder);
      if (!url || !/^https?:/.test(url) || seen.has(plain(url))) continue;
      seen.add(plain(url));
      found.push({ name: title || shortUrl(url), url, folder });
    }
  };
  walk(tree, '');
  return found;
}

/** Asks for permission, then reads the browser's bookmarks. Null means the person said no. Call it straight from a click. */
export async function readBrowserBookmarks(have: { url: string }[]): Promise<Found[] | null> {
  if (!(await browser.permissions.request({ permissions: ['bookmarks'] }))) return null;
  return findPages(await browser.bookmarks.getTree(), have);
}
