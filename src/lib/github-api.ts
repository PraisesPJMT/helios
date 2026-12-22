import { browser } from 'wxt/browser';
import { fromBase64, toBase64, toHex } from './encrypt';
import type { Item } from './list';
import { access } from './list-store';
import { type Change, type Head as SyncHead, SyncError as GitHubError } from './sync';

export { GitHubError };

/** A GitHub App Helios signs in with. Neither the client nor the name is a secret. See "GitHub sync" in the README. */
export interface App {
  client: string;
  /** The app's name in its address on GitHub. */
  name: string;
  /** Where its sign-in is kept in IndexedDB. */
  store: string;
}

/** Sync: reads and writes files, in the private repositories the person picks. */
export const SYNC_APP: App = { client: import.meta.env.WXT_GITHUB_CLIENT_ID ?? '', name: import.meta.env.WXT_GITHUB_APP ?? '', store: 'github' };
/** The developer desk: reads pull requests and checks, and can change nothing. */
export const DESK_APP: App = { client: import.meta.env.WXT_GITHUB_DESK_CLIENT_ID ?? '', name: import.meta.env.WXT_GITHUB_DESK_APP ?? '', store: 'github-desk' };

export const canUse = (app: App) => app.client !== '' && app.name !== '';
export const canUseGitHub = () => canUse(SYNC_APP);

export const API = 'https://api.github.com';
const SITE = 'https://github.com';
export const NEW_REPO = `${SITE}/new?${new URLSearchParams({ name: 'helios-data', visibility: 'private', description: 'My Helios notes, tasks and lists' })}`;
export const installUrl = (app: App) => `${SITE}/apps/${app.name}/installations/new`;
export const INSTALL = installUrl(SYNC_APP);


// ---- Signing in

/** Asks the browser to let Helios reach github.com, for signing in. Call it straight from a click. */
export async function allowGitHub(): Promise<boolean> {
  const origins = [`${SITE}/*`];
  if (import.meta.env.BROWSER === 'firefox') {
    try {
      // Firefox also wants to say what is sent. Versions before 140 do not know this.
      const request = { origins, data_collection: ['bookmarksInfo', 'personallyIdentifyingInfo'] };
      return browser.permissions.request(request);
    } catch {
      // Ask without it, below.
    }
  }
  return browser.permissions.request({ origins });
}

interface Account extends Item {
  token: string;
  /** Left out when the app's sign-ins do not run out. */
  refresh?: string;
  expires?: number;
}
const readAccount = async (app: App) => (await access<Account>(app.store))?.[0];
const saveAccount = (app: App, account?: Account) => access<Account>(app.store, () => (account ? [account] : []));
export const signOut = async (app = SYNC_APP) => void (await saveAccount(app));
export const isSignedIn = async (app: App) => (await readAccount(app)) !== undefined;

async function post(app: App, path: string, body: Record<string, string>, signal?: AbortSignal): Promise<Record<string, unknown>> {
  try {
    const response = await fetch(SITE + path, {
      method: 'POST', signal, credentials: 'omit', cache: 'no-store',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: app.client, ...body }),
    });
    return await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new GitHubError('offline');
  }
}

const accountFrom = (answer: Record<string, unknown>): Account => ({
  id: 'account',
  token: String(answer.access_token),
  ...(answer.refresh_token !== undefined && {
    refresh: String(answer.refresh_token), expires: Date.now() + Number(answer.expires_in) * 1000,
  }),
});

export interface Code {
  device: string;
  code: string;
  url: string;
  expires: number;
  /** Seconds between questions. */
  every: number;
}

export async function askCode(signal: AbortSignal, app = SYNC_APP): Promise<Code> {
  const answer = await post(app, '/login/device/code', {}, signal);
  if (!answer.device_code) throw new GitHubError('failed', String(answer.error ?? 'no code'));
  return {
    device: String(answer.device_code), code: String(answer.user_code), url: `${SITE}/login/device`,
    expires: Date.now() + Number(answer.expires_in) * 1000, every: Number(answer.interval) || 5,
  };
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });

/** Waits until the person has entered the code. False when it ran out or they said no. */
export async function waitForSignIn({ device, expires, every }: Code, signal: AbortSignal, app = SYNC_APP): Promise<boolean> {
  let seconds = every;
  while (Date.now() < expires) {
    await pause(seconds * 1000, signal);
    const answer = await post(app, '/login/oauth/access_token', { device_code: device, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }, signal)
      // A short break in the connection is no reason to start over.
      .catch((error) => {
        if (error instanceof GitHubError) return { error: 'authorization_pending' };
        throw error;
      }) as Record<string, unknown>;
    if (answer.access_token) {
      await saveAccount(app, accountFrom(answer));
      return true;
    }
    if (answer.error === 'slow_down') seconds = Number(answer.interval) || seconds + 5;
    else if (answer.error === 'expired_token' || answer.error === 'access_denied') return false;
    else if (answer.error !== 'authorization_pending') throw new GitHubError('failed', String(answer.error));
  }
  return false;
}

const SOON = 5 * 60_000;

async function token(app: App): Promise<string> {
  const account = await readAccount(app);
  if (!account) throw new GitHubError('sign-in');
  if (!account.expires || account.expires - Date.now() > SOON) return account.token;
  // A renewal can be used only once, so two tabs must not try it together.
  return navigator.locks.request(`helios-${app.store}-token`, async () => {
    const latest = await readAccount(app);
    if (!latest?.refresh) throw new GitHubError('sign-in');
    if (latest.expires! - Date.now() > SOON) return latest.token;
    if (!(await browser.permissions.contains({ origins: [`${SITE}/*`] }))) throw new GitHubError('sign-in');
    const answer = await post(app, '/login/oauth/access_token', { grant_type: 'refresh_token', refresh_token: latest.refresh });
    if (!answer.access_token) throw new GitHubError(answer.error === 'bad_refresh_token' ? 'sign-in' : 'failed', String(answer.error));
    const next = accountFrom(answer);
    await saveAccount(app, next);
    return next.token;
  });
}

// ---- Asking

export async function ask<T>(path: string, method = 'GET', body?: unknown, app = SYNC_APP): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${await token(app)}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    // GitHub lets answers be kept for a minute, which would hide what another computer just saved.
    response = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new GitHubError('offline');
  }
  if (response.ok) return response.json();
  const { message = '' } = await response.json().catch(() => ({}));
  const reason = response.status === 401 ? 'sign-in' : response.status === 404 ? 'gone' : 'failed';
  throw new GitHubError(reason, `${response.status} ${message}`, response.status);
}

export const readLogin = async (app = SYNC_APP) => (await ask<{ login: string }>('/user', 'GET', undefined, app)).login;

export interface Repo {
  name: string;
  branch: string;
}

/** The private repositories the person let Helios use. */
export async function listRepos(): Promise<{ repos: Repo[]; open: number }> {
  const { installations } = await ask<{ installations: { id: number }[] }>('/user/installations?per_page=100');
  const found: Repo[] = [];
  let open = 0;
  for (const { id } of installations) {
    for (let page = 1; ; page++) {
      const { repositories } = await ask<{ repositories: { full_name: string; private: boolean; default_branch: string; permissions?: { push: boolean } }[] }>(
        `/user/installations/${id}/repositories?per_page=100&page=${page}`,
      );
      for (const r of repositories) {
        if (r.permissions?.push === false) continue;
        if (r.private) found.push({ name: r.full_name, branch: r.default_branch });
        else open++;
      }
      if (repositories.length < 100) break;
    }
  }
  return { repos: found, open };
}

// ---- Files and commits

/** Helios keeps to this folder, so the repository can hold other things too. */
export const ROOT = 'helios/';

/** One commit. Its version is the commit's own id. */
export interface Head extends SyncHead {
  tree: string;
}

const base = ({ name }: Repo) => `/repos/${name}`;

const README = `# Helios

These files are kept up to date by the Helios browser extension. Notes are Markdown, and everything else is JSON.
You can edit a note here, and Helios follows. Every change is a commit, so you can go back to an older version.
`;

/** The latest state. Gives back `known` when nothing was saved since. */
export async function readHead(repo: Repo, known?: Head): Promise<Head> {
  const latest = () => ask<{ object: { sha: string } }>(`${base(repo)}/git/ref/heads/${encodeURI(repo.branch)}`);
  const { object } = await latest().catch(async (error: GitHubError) => {
    // A new repository has no commits, and the first can only be made this way.
    if (error.status !== 409) throw error;
    await ask(`${base(repo)}/contents/${ROOT}README.md`, 'PUT', { message: 'Start of Helios', content: toBase64(new TextEncoder().encode(README)) });
    return latest();
  });
  if (object.sha === known?.version) return known;
  const { tree } = await ask<{ tree: { sha: string } }>(`${base(repo)}/git/commits/${object.sha}`);
  const all = await ask<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>(`${base(repo)}/git/trees/${tree.sha}?recursive=1`);
  // Files that are missing from the answer would look removed.
  if (all.truncated) throw new GitHubError('failed', 'The repository has too many files');
  const files = all.tree.filter((f) => f.type === 'blob' && f.path.startsWith(ROOT)).map((f) => [f.path.slice(ROOT.length), f.sha]);
  return { version: object.sha, tree: tree.sha, files: Object.fromEntries(files) };
}

export const readBlob = async (repo: Repo, sha: string): Promise<Uint8Array<ArrayBuffer>> => fromBase64((await ask<{ content: string }>(`${base(repo)}/git/blobs/${sha}`)).content);

/** The fingerprint git gives a file. */
export async function gitSha(content: Uint8Array): Promise<string> {
  const head = new TextEncoder().encode(`blob ${content.length}\0`);
  const all = new Uint8Array(head.length + content.length);
  all.set(head);
  all.set(content, head.length);
  return toHex(await crypto.subtle.digest('SHA-1', all));
}

const AT_ONCE = 40;

/** Saves all changes as one commit, or none of them. */
export async function commit(repo: Repo, head: Head, changes: Change[], message: string, onDone: (files: number) => void): Promise<Head> {
  const files = { ...head.files };
  let tree = head.tree;
  for (let i = 0; i < changes.length; i += AT_ONCE) {
    const part = changes.slice(i, i + AT_ONCE);
    const entries = [];
    for (const { path, content } of part) {
      const entry = { path: ROOT + path, mode: '100644', type: 'blob' };
      if (content === null) {
        delete files[path];
        entries.push({ ...entry, sha: null });
        continue;
      }
      files[path] = await gitSha(typeof content === 'string' ? new TextEncoder().encode(content) : content);
      if (typeof content === 'string') entries.push({ ...entry, content });
      else entries.push({ ...entry, sha: (await ask<{ sha: string }>(`${base(repo)}/git/blobs`, 'POST', { content: toBase64(content), encoding: 'base64' })).sha });
    }
    ({ sha: tree } = await ask<{ sha: string }>(`${base(repo)}/git/trees`, 'POST', { base_tree: tree, tree: entries }));
    onDone(part.length);
  }
  const { sha } = await ask<{ sha: string }>(`${base(repo)}/git/commits`, 'POST', { message, tree, parents: [head.version] });
  await ask(`${base(repo)}/git/refs/heads/${encodeURI(repo.branch)}`, 'PATCH', { sha, force: false }).catch((error: GitHubError) => {
    throw error.status === 422 || error.status === 409 ? new GitHubError('moved') : error;
  });
  return { version: sha, tree, files };
}
