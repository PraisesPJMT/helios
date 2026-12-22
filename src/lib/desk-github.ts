import { browser } from 'wxt/browser';
import { ask, DESK_APP } from './github-api';
import { access } from './list-store';
import { DESK_PREFIX } from './reminders';
import type { Task } from './tasks';
import { finish, open } from './tasks';

/** What a pull request's checks add up to. none: it has no checks. */
export type Checks = 'failing' | 'running' | 'passing' | 'none';

export interface Pull {
  url: string;
  title: string;
  repo: string;
  number: number;
  draft: boolean;
  /** The commit the checks ran on, so a new push is a new result. */
  sha: string;
  checks: Checks;
  failing: number;
  /** owner/name, and the repository's default branch, for how that branch stands. */
  full?: string;
  base?: string;
}

/** How the default branch stands, in the repository of your latest pull request. */
export interface Branch {
  repo: string;
  name: string;
  checks: Checks;
}

export interface Desk {
  login: string;
  reviews: Pull[];
  mine: Pull[];
  branch?: Branch;
}

/**
 * How builds stand, in a few words for the glance line: your own failing ones first, then the default
 * branch ("main is passing"), then the rest of yours. Nothing when nothing has checks.
 */
export function buildWords(mine: Pull[], branch?: Branch): { text: string; state: 'failing' | 'running' | 'passing' } | undefined {
  const count = (c: Checks) => mine.filter((p) => p.checks === c).length;
  const [failing, running, passing] = [count('failing'), count('running'), count('passing')];
  if (failing) return { text: `${failing} ${failing === 1 ? 'build' : 'builds'} failing`, state: 'failing' };
  if (branch && branch.checks !== 'none') {
    return branch.checks === 'running'
      ? { text: `Checks are running on ${branch.name}`, state: 'running' }
      : { text: `${branch.name} is ${branch.checks}`, state: branch.checks };
  }
  if (running) return { text: `${running === 1 ? 'A build is' : `${running} builds are`} running`, state: 'running' };
  if (passing) return { text: passing === 1 ? 'Your build is passing' : 'Your builds are passing', state: 'passing' };
}

export const REVIEWS = 'is:pr is:open archived:false review-requested:@me';
export const MINE = 'is:pr is:open archived:false author:@me sort:updated-desc';
const SHOWN = 20;

const QUERY = `query($reviews: String!, $mine: String!) {
  viewer { login }
  reviews: search(query: $reviews, type: ISSUE, first: ${SHOWN}) { nodes { ...pull } }
  mine: search(query: $mine, type: ISSUE, first: ${SHOWN}) { nodes { ...pull } }
}
fragment pull on PullRequest {
  url title number isDraft
  repository { name nameWithOwner defaultBranchRef { name } }
  commits(last: 1) { nodes { commit { oid statusCheckRollup { contexts(first: 100) { nodes {
    __typename ... on CheckRun { status conclusion } ... on StatusContext { state }
  } } } } } }
}`;

interface Context {
  __typename: string;
  status?: string;
  conclusion?: string | null;
  state?: string;
}

interface PullNode {
  url?: string;
  title: string;
  number: number;
  isDraft: boolean;
  repository: { name: string; nameWithOwner?: string; defaultBranchRef?: { name: string } | null };
  commits: { nodes: { commit: { oid: string; statusCheckRollup: { contexts: { nodes: Context[] } } | null } }[] };
}

const FAILED = ['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE', 'ERROR'];

/** Sums up a commit's checks: one failure is enough, then anything still going. */
export function sumChecks(contexts: Context[]): { checks: Checks; failing: number } {
  let failing = 0;
  let running = 0;
  for (const c of contexts) {
    if (c.__typename === 'CheckRun') {
      if (c.status !== 'COMPLETED') running++;
      else if (FAILED.includes(c.conclusion ?? '')) failing++;
    } else if (c.state === 'PENDING' || c.state === 'EXPECTED') running++;
    else if (FAILED.includes(c.state ?? '')) failing++;
  }
  return { checks: failing ? 'failing' : running ? 'running' : contexts.length ? 'passing' : 'none', failing };
}

export function readPulls(nodes: (PullNode | Record<string, never>)[]): Pull[] {
  return nodes.filter((n): n is PullNode => 'url' in n && !!n.url).map((n) => {
    const commit = n.commits.nodes[0]?.commit;
    return {
      url: n.url!, title: n.title, repo: n.repository.name, number: n.number, draft: n.isDraft, sha: commit?.oid ?? '',
      ...sumChecks(commit?.statusCheckRollup?.contexts.nodes ?? []),
      ...(n.repository.nameWithOwner && n.repository.defaultBranchRef && { full: n.repository.nameWithOwner, base: n.repository.defaultBranchRef.name }),
    };
  });
}

interface Answer<T> {
  data?: T;
  errors?: { message: string }[];
}

async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const answer = await ask<Answer<T>>('/graphql', 'POST', { query, variables }, DESK_APP);
  if (!answer.data) throw new Error(answer.errors?.[0]?.message ?? 'GitHub gave no answer');
  return answer.data;
}

export async function readDesk(): Promise<Desk> {
  const data = await graphql<{ viewer: { login: string }; reviews: { nodes: PullNode[] }; mine: { nodes: PullNode[] } }>(QUERY, { reviews: REVIEWS, mine: MINE });
  const mine = readPulls(data.mine.nodes);
  return { login: data.viewer.login, reviews: readPulls(data.reviews.nodes), mine, branch: await readBranch(mine[0]) };
}

/** The REST answers for a branch's checks and statuses, read the way GraphQL gives them. */
export function branchContexts(
  runs: { check_runs: { status: string; conclusion: string | null }[] },
  statuses: { statuses: { state: string }[] },
): Context[] {
  return [
    ...runs.check_runs.map((r) => ({ __typename: 'CheckRun', status: r.status.toUpperCase(), conclusion: r.conclusion?.toUpperCase() ?? null })),
    ...statuses.statuses.map((s) => ({ __typename: 'StatusContext', state: s.state.toUpperCase() })),
  ];
}

/**
 * The default branch's checks, in the repository of your latest pull request. These need only the
 * "Checks" and "Commit statuses" permissions the desk already has. Nothing when they cannot be read.
 */
async function readBranch(latest: Pull | undefined): Promise<Branch | undefined> {
  if (!latest?.full || !latest.base) return undefined;
  const at = `/repos/${latest.full}/commits/${encodeURIComponent(latest.base)}`;
  try {
    const [runs, statuses] = await Promise.all([
      ask<{ check_runs: { status: string; conclusion: string | null }[] }>(`${at}/check-runs?per_page=100`, 'GET', undefined, DESK_APP),
      ask<{ statuses: { state: string }[] }>(`${at}/status?per_page=100`, 'GET', undefined, DESK_APP),
    ]);
    return { repo: latest.repo, name: latest.base, checks: sumChecks(branchContexts(runs, statuses)).checks };
  } catch {
    return undefined;
  }
}

/** How many repositories the desk can see, or "all" when the person let it see every one. */
export async function countRepos(): Promise<number | 'all'> {
  const { installations } = await ask<{ installations: { id: number; repository_selection: string }[] }>('/user/installations?per_page=100', 'GET', undefined, DESK_APP);
  if (installations.some((i) => i.repository_selection === 'all')) return 'all';
  let total = 0;
  for (const { id } of installations) {
    total += (await ask<{ total_count: number }>(`/user/installations/${id}/repositories?per_page=1`, 'GET', undefined, DESK_APP)).total_count;
  }
  return total;
}

// ---- Alerts

const SEEN = 'desk-seen';
/** Enough to remember every failure on open pull requests. */
const KEEP = 200;

export const failureKey = (pull: Pull) => `${pull.url}@${pull.sha}`;

/**
 * The failures not yet told about. The first time, nothing is new: what was failing
 * before alerts were on is already on the desk.
 */
export function newFailures(pulls: Pull[], seen: string[] | undefined): { alert: Pull[]; seen: string[] } {
  const failing = pulls.filter((p) => p.checks === 'failing');
  const alert = seen === undefined ? [] : failing.filter((p) => !seen.includes(failureKey(p)));
  const all = [...(seen ?? []), ...failing.map(failureKey).filter((k) => !seen?.includes(k))];
  return { alert, seen: all.slice(-KEEP) };
}

/** Every open tab reads the desk, so they agree on what was said before saying it. */
export async function alertFailures(mine: Pull[]) {
  if (!(await browser.permissions.contains({ permissions: ['notifications'] }))) return;
  await navigator.locks.request('helios-desk-alerts', async () => {
    let alert: Pull[] = [];
    await access<string>(SEEN, (seen) => {
      const result = newFailures(mine, seen);
      alert = result.alert;
      return result.seen;
    });
    for (const pull of alert) {
      await browser.notifications.create(DESK_PREFIX + pull.url, {
        type: 'basic',
        title: `Checks failed on ${pull.repo} #${pull.number}`,
        message: pull.title,
        iconUrl: browser.runtime.getURL('/icon/128.png'),
      });
    }
  });
}

// ---- Tasks that wait on a pull request

/** The pull request's own address, without "/files" or anything after it. */
export const pullUrl = (url: string) => /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+/.exec(url.trim())?.[0];

/** The open tasks linked to a pull request on GitHub. */
export const waitingTasks = (tasks: Task[]) => open(tasks).filter((t) => t.link && pullUrl(t.link));

/** Asks about a few pull requests at once. */
export async function mergedPulls(urls: string[]): Promise<Set<string>> {
  const unique = [...new Set(urls.flatMap((u) => pullUrl(u) ?? []))].slice(0, 50);
  if (unique.length === 0) return new Set();
  const fields = unique.map((_, i) => `p${i}: resource(url: $u${i}) { ... on PullRequest { merged } }`).join('\n');
  const query = `query(${unique.map((_, i) => `$u${i}: URI!`).join(', ')}) {\n${fields}\n}`;
  const data = await graphql<Record<string, { merged?: boolean } | null>>(query, Object.fromEntries(unique.map((u, i) => [`u${i}`, u])));
  return new Set(unique.filter((_, i) => data[`p${i}`]?.merged));
}

/** Ticks the tasks whose pull request was merged. */
export function closeMerged(tasks: Task[], merged: Set<string>, now: Date, newId: () => string): Task[] {
  let next = tasks;
  for (const task of waitingTasks(tasks)) {
    if (merged.has(pullUrl(task.link!)!)) next = finish(next, task.id, now, newId());
  }
  return next;
}
