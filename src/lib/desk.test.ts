import { describe, expect, it } from 'vitest';
import { readStatus, serverName } from './desk';
import { closeMerged, newFailures, type Pull, pullUrl, readPulls, sumChecks } from './desk-github';
import type { Task } from './tasks';

describe('service status', () => {
  it('reads Statuspage', () => {
    expect(readStatus('npm', 'u', { status: { indicator: 'none', description: 'All Systems Operational' } })).toMatchObject({ health: 'working', words: 'Working' });
    expect(readStatus('Vercel', 'u', { status: { indicator: 'minor', description: 'Slow builds' } })).toMatchObject({ health: 'slow', words: 'Slow builds' });
    expect(readStatus('GitHub', 'u', { status: { indicator: 'major', description: 'Partial outage' } })).toMatchObject({ health: 'down' });
    expect(readStatus('GitHub', 'u', null)).toMatchObject({ health: 'unknown', words: 'Not known' });
  });
});

describe('local servers', () => {
  it('names a server by its page, then its port', () => {
    expect(serverName(5173, '<html><title> helios </title>')).toBe('helios');
    expect(serverName(5173, undefined)).toBe('vite');
    expect(serverName(1234, '<p>hi</p>')).toBe('web server');
  });
});

const run = (status: string, conclusion: string | null = null) => ({ __typename: 'CheckRun', status, conclusion });

describe('checks', () => {
  it('adds them up', () => {
    expect(sumChecks([run('COMPLETED', 'SUCCESS'), run('COMPLETED', 'FAILURE'), run('COMPLETED', 'TIMED_OUT'), run('IN_PROGRESS')])).toEqual({ checks: 'failing', failing: 2 });
    expect(sumChecks([run('COMPLETED', 'SUCCESS'), { __typename: 'StatusContext', state: 'PENDING' }])).toEqual({ checks: 'running', failing: 0 });
    expect(sumChecks([run('COMPLETED', 'SKIPPED'), { __typename: 'StatusContext', state: 'SUCCESS' }])).toEqual({ checks: 'passing', failing: 0 });
    expect(sumChecks([])).toEqual({ checks: 'none', failing: 0 });
  });
  it('reads pull requests and skips what is not one', () => {
    const node = {
      url: 'https://github.com/acme/api/pull/479', title: 'Move sessions to Redis', number: 479, isDraft: false, repository: { name: 'api' },
      commits: { nodes: [{ commit: { oid: 'abc', statusCheckRollup: { contexts: { nodes: [run('COMPLETED', 'FAILURE')] } } } }] },
    };
    expect(readPulls([node, {}])).toEqual([{ url: node.url, title: node.title, repo: 'api', number: 479, draft: false, sha: 'abc', checks: 'failing', failing: 1 }]);
  });
});

const pull = (n: number, checks: Pull['checks'], sha = 'a'): Pull => ({ url: `https://github.com/a/b/pull/${n}`, title: `#${n}`, repo: 'b', number: n, draft: false, sha, checks, failing: 1 });

describe('alerts', () => {
  it('tells once about each failure, and not about the ones already there', () => {
    const first = newFailures([pull(1, 'failing'), pull(2, 'passing')], undefined);
    expect(first).toEqual({ alert: [], seen: ['https://github.com/a/b/pull/1@a'] });
    const second = newFailures([pull(1, 'failing'), pull(2, 'failing'), pull(3, 'running')], first.seen);
    expect(second.alert.map((p) => p.number)).toEqual([2]);
    expect(newFailures([pull(1, 'failing'), pull(2, 'failing')], second.seen).alert).toEqual([]);
    // A new push that fails again is a new failure.
    expect(newFailures([pull(1, 'failing', 'b')], second.seen).alert.map((p) => p.sha)).toEqual(['b']);
  });
});

describe('tasks linked to a pull request', () => {
  const task = (id: string, link?: string, extra: Partial<Task> = {}): Task => ({ id, title: id, priority: 'normal', details: '', steps: [], saved: 0, link, ...extra });
  it('knows the address', () => {
    expect(pullUrl('https://github.com/acme/api/pull/12/files?x=1')).toBe('https://github.com/acme/api/pull/12');
    expect(pullUrl('https://gitlab.com/acme/api/-/merge_requests/3')).toBeUndefined();
  });
  it('ticks the ones that merged', () => {
    const tasks = [task('a', 'https://github.com/acme/api/pull/12/files'), task('b', 'https://github.com/acme/api/pull/13'), task('c')];
    const now = new Date(2026, 11, 21);
    const after = closeMerged(tasks, new Set(['https://github.com/acme/api/pull/12']), now, () => 'n');
    expect(after.map((t) => t.done)).toEqual([now.getTime(), undefined, undefined]);
  });
});
