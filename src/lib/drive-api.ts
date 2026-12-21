import { browser } from 'wxt/browser';
import type { Item } from './list';
import { access } from './list-store';
import { type Change, type Head as SyncHead, SyncError } from './sync';

/** A "Web application" client in Google Cloud. It is not a secret. See "Google Drive sync" in the README. */
const CLIENT_ID: string = import.meta.env.WXT_GOOGLE_CLIENT_ID ?? '';
export const canUseDrive = () => CLIENT_ID !== '' && !!browser?.identity;
/** Firefox wants to say what is sent before it is. Chrome asks nothing: `identity` is granted at install. */
export async function allowDrive(): Promise<boolean> {
  if (import.meta.env.BROWSER !== 'firefox') return true;
  try {
    return await browser.permissions.request({ origins: [], data_collection: ['bookmarksInfo', 'personallyIdentifyingInfo'] } as Parameters<typeof browser.permissions.request>[0]);
  } catch {
    return true; // Versions before 140 do not know this.
  }
}
/** Google has to know this address. It is different in each browser. */
export const redirectUrl = () => browser?.identity?.getRedirectURL() ?? '';

/** Only files that Helios made. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com';
const FOLDER = 'application/vnd.google-apps.folder';
/** Marks the folder Helios made, so another computer finds it and it may be moved. */
const MINE = { helios: 'root' };

// ---- Signing in

interface Account extends Item {
  token: string;
  expires: number;
  /** Who it was, so Google can sign in again without asking. */
  hint?: string;
}
const readAccount = async () => (await access<Account>('drive'))?.[0];
const saveAccount = (account?: Account) => access<Account>('drive', () => (account ? [account] : []));
export const signOut = async () => void (await saveAccount());

/** declined: the person said no, or closed the window. */
export class SignInError extends Error {
  constructor(readonly declined: boolean) {
    super(declined ? 'declined' : 'failed');
  }
}

/** Google's window. Without `ask` it must finish by itself, or it fails. */
async function askGoogle(ask: boolean, hint?: string): Promise<Account> {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: redirectUrl(), response_type: 'token', scope: SCOPE,
    ...(ask ? { prompt: 'select_account' } : { prompt: 'none' }), ...(hint && { login_hint: hint }),
  }).toString();
  let answer: string | undefined;
  try {
    answer = await browser.identity.launchWebAuthFlow({
      url: url.toString(), interactive: ask,
      // Chrome: Google may take a moment to send the page on.
      ...(!ask && { abortOnLoadForNonInteractive: false, timeoutMsForNonInteractive: 10_000 }),
    } as Parameters<typeof browser.identity.launchWebAuthFlow>[0]);
  } catch {
    // Closing the window and every other failure look the same here.
    throw new SignInError(ask);
  }
  const found = new URLSearchParams(new URL(answer ?? '').hash.slice(1));
  const token = found.get('access_token');
  if (!token) throw new SignInError(found.get('error') === 'access_denied');
  return { id: 'account', token, expires: Date.now() + Number(found.get('expires_in') ?? 3600) * 1000, hint };
}

/** Opens Google's window. Call it straight from a click. */
export async function signIn(): Promise<string> {
  const account = await askGoogle(true);
  const { user } = await ask<{ user: { emailAddress?: string; displayName?: string } }>('/drive/v3/about?fields=user', {}, account.token);
  const name = user.emailAddress ?? user.displayName ?? 'your account';
  await saveAccount({ ...account, hint: user.emailAddress });
  return name;
}

const SOON = 5 * 60_000;

async function token(): Promise<string> {
  const account = await readAccount();
  if (!account) throw new SyncError('sign-in');
  if (account.expires - Date.now() > SOON) return account.token;
  // Google's sign-in lasts an hour. A new one comes without a window while the person is signed in to Google.
  return navigator.locks.request('helios-drive-token', async () => {
    const latest = await readAccount();
    if (!latest) throw new SyncError('sign-in');
    if (latest.expires - Date.now() > SOON) return latest.token;
    if (!navigator.onLine) throw new SyncError('offline');
    const next = await askGoogle(false, latest.hint).catch(() => {
      throw new SyncError('sign-in');
    });
    await saveAccount(next);
    return next.token;
  });
}

// ---- Asking

/** `raw` gives the bytes, whatever the file is. */
async function ask<T>(path: string, init: RequestInit = {}, given?: string, raw = false): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${given ?? (await token())}`);
  let response: Response;
  try {
    response = await fetch(API + path, { ...init, headers, credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new SyncError('offline');
  }
  if (response.ok) return !raw && (response.headers.get('content-type') ?? '').includes('json') ? response.json() : (response.arrayBuffer() as Promise<T>);
  const { error } = await response.json().catch(() => ({}));
  const reason = response.status === 401 ? 'sign-in' : response.status === 404 ? 'gone' : 'failed';
  throw new SyncError(reason, `${response.status} ${error?.message ?? ''}`, response.status);
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  md5Checksum?: string;
  modifiedTime: string;
}

const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

async function list(q: string, orderBy = ''): Promise<DriveFile[]> {
  const found: DriveFile[] = [];
  let page = '';
  do {
    const params = new URLSearchParams({ q, pageSize: '1000', fields: 'nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime)', ...(orderBy && { orderBy }), ...(page && { pageToken: page }) });
    const answer = await ask<{ files: DriveFile[]; nextPageToken?: string }>(`/drive/v3/files?${params}`);
    found.push(...answer.files);
    page = answer.nextPageToken ?? '';
  } while (page);
  return found;
}

export interface Folder {
  id: string;
  name: string;
  /** When anything in it last changed, as far as Helios can tell. */
  modified: string;
}

/** Helios's own folders. Another computer finds the one that was made first. */
export async function findFolders(): Promise<Folder[]> {
  const found = await list(`appProperties has { key='helios' and value='root' } and trashed=false and mimeType=${quote(FOLDER)}`, 'createdTime');
  return found.map((f) => ({ id: f.id, name: f.name, modified: f.modifiedTime }));
}

const makeFolder = (name: string, parent?: string, mine = false) =>
  ask<{ id: string }>('/drive/v3/files?fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER, ...(parent && { parents: [parent] }), ...(mine && { appProperties: MINE }) }),
  });

export const newFolder = async (): Promise<Folder> => ({ id: (await makeFolder('Helios', undefined, true)).id, name: 'Helios', modified: '' });

// ---- Files

/** Drive has no commits, so the version is a fingerprint of every file's own. */
export interface Head extends SyncHead {
  /** The Drive id of each file and folder, by its path. Folders end in a slash. */
  ids: Record<string, string>;
}

async function fingerprint(files: Record<string, string>): Promise<string> {
  const text = JSON.stringify(Object.entries(files).sort());
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Everything in the folder and the folders inside it. */
export async function readHead(root: string, known?: Head): Promise<Head> {
  const files: Record<string, string> = {};
  const ids: Record<string, string> = { '': root };
  const newest: Record<string, string> = {};
  const folders = [''];
  for (let path = folders.shift(); path !== undefined; path = folders.shift()) {
    const inside = await list(`${quote(ids[path]!)} in parents and trashed=false`).catch((error: SyncError) => {
      // The folder itself is gone, or no longer Helios's.
      throw path === '' && error.status === 404 ? new SyncError('gone') : error;
    });
    for (const f of inside) {
      const at = path + f.name;
      if (f.mimeType === FOLDER) {
        ids[`${at}/`] = f.id;
        folders.push(`${at}/`);
      } else if (f.md5Checksum && !(at in newest && newest[at]! > f.modifiedTime)) {
        // Two computers may each have made the same file. The newer one counts.
        files[at] = f.md5Checksum;
        ids[at] = f.id;
        newest[at] = f.modifiedTime;
      }
    }
  }
  const version = await fingerprint(files);
  return version === known?.version ? known : { version, files, ids };
}

export const readFile = (head: Head, path: string) =>
  ask<ArrayBuffer>(`/drive/v3/files/${head.ids[path]}?alt=media`, {}, undefined, true).then((b) => new Uint8Array(b));

const TYPES: Record<string, string> = { md: 'text/markdown', json: 'application/json' };

/** Drive saves one file at a time. Just before, it looks again, so another computer's work is not written over. */
export async function writeFiles(root: string, head: Head, changes: Change[], onDone: (files: number) => void): Promise<Head> {
  if ((await readHead(root, head)) !== head) throw new SyncError('moved');
  const files = { ...head.files };
  const ids = { ...head.ids };
  const folderOf = async (path: string): Promise<string> => {
    const parent = path.slice(0, path.lastIndexOf('/') + 1);
    if (ids[parent]) return ids[parent]!;
    const above = await folderOf(parent.slice(0, -1));
    ids[parent] = (await makeFolder(parent.slice(0, -1).split('/').at(-1)!, above)).id;
    return ids[parent]!;
  };
  for (const { path, content } of changes) {
    if (content === null) {
      // The trash keeps it for 30 days.
      if (ids[path]) await ask(`/drive/v3/files/${ids[path]}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
      delete files[path];
      delete ids[path];
    } else {
      const type = TYPES[path.split('.').at(-1)!] ?? 'application/octet-stream';
      const body = new Blob([content as BlobPart], { type });
      let saved: { id: string; md5Checksum: string };
      if (ids[path]) {
        saved = await ask(`/upload/drive/v3/files/${ids[path]}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', headers: { 'Content-Type': type }, body });
      } else {
        const meta = { name: path.split('/').at(-1), parents: [await folderOf(path)] };
        const form = new FormData();
        form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
        form.append('file', body);
        saved = await ask('/upload/drive/v3/files?uploadType=multipart&fields=id,md5Checksum', { method: 'POST', body: form });
      }
      files[path] = saved.md5Checksum;
      ids[path] = saved.id;
    }
    onDone(1);
  }
  return { version: await fingerprint(files), files, ids };
}
