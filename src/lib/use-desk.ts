import { QueryClient, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { deskOptions } from './desk';
import { alertFailures, closeMerged, mergedPulls, readDesk, waitingTasks } from './desk-github';
import { canUse, DESK_APP, isSignedIn } from './github-api';
import { newId } from './lists';
import { SyncError } from './sync';
import { taskList } from './tasks';

export const queryClient = new QueryClient({
  defaultOptions: {
    // Only what the desk itself reads, which can wait for the next look.
    queries: { retry: 1, refetchOnWindowFocus: true },
  },
});

const MINUTE = 60_000;

export const useDeskSignedIn = () =>
  useQuery({ queryKey: ['desk', 'signed-in'], queryFn: () => isSignedIn(DESK_APP), enabled: canUse(DESK_APP), staleTime: Infinity }).data ?? false;

/** Pull requests for the desk. Read every two minutes while a tab is in front. */
export function useDesk() {
  const signedIn = useDeskSignedIn();
  const { reviews, mine, alerts } = deskOptions.use();
  return useQuery({
    queryKey: ['desk', 'pulls'],
    queryFn: readDesk,
    enabled: signedIn && (reviews || mine || alerts),
    refetchInterval: 2 * MINUTE,
    staleTime: MINUTE,
  });
}

/** The words for a problem reading GitHub: what happened, what is safe, what to press. */
export function deskProblem(error: unknown): string {
  const reason = error instanceof SyncError ? error.reason : 'failed';
  if (reason === 'offline') return 'GitHub did not answer. Nothing has changed. Check your connection, and the desk looks again by itself.';
  if (reason === 'sign-in') return 'GitHub no longer accepts this sign-in. Nothing has changed. Connect GitHub again in Settings.';
  return 'GitHub would not show your pull requests. Nothing has changed. Check the app may read pull requests and checks, then press Try again.';
}

/**
 * Runs in every tab, for what works without the desk open: alerts for failed checks,
 * and ticking tasks whose pull request was merged.
 */
export function useDeskWatch() {
  const signedIn = useDeskSignedIn();
  const { alerts } = deskOptions.use();
  const { items: tasks } = taskList.use();
  const pulls = useDesk();
  const urls = waitingTasks(tasks ?? []).map((t) => t.link!).sort();

  useEffect(() => {
    if (alerts && pulls.data) void alertFailures(pulls.data.mine).catch(console.error);
  }, [alerts, pulls.data]);

  const merged = useQuery({
    queryKey: ['desk', 'merged', urls],
    queryFn: () => mergedPulls(urls),
    enabled: signedIn && urls.length > 0,
    refetchInterval: 5 * MINUTE,
    staleTime: 5 * MINUTE,
  });
  useEffect(() => {
    if (merged.data?.size) taskList.update((all) => closeMerged(all, merged.data, new Date(), newId));
  }, [merged.data]);
}
