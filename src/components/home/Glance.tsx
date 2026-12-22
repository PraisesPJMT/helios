import { Link, type LinkProps } from '@tanstack/react-router';
import { CircleCheck, CircleX, GitPullRequest, ListChecks, LoaderCircle, type LucideIcon, Timer } from 'lucide-react';
import { type Branch, buildWords, type Pull } from '@/lib/desk-github';
import { groupTasks, open, taskList } from '@/lib/tasks';
import { useToolsOn } from '@/lib/tools';
import { useDesk } from '@/lib/use-desk';
import { beat, elapsed, focusLength, isRunning, leftText, type Run, timerOptions, timerStore } from '@/lib/timer';
import { useNow } from '@/lib/use-now';

/**
 * The day in one line, under the search bar: tasks left, then reviews waiting and how your pull
 * requests' checks stand, once the developer desk is signed in to GitHub. With the line turned off,
 * a running timer still shows, as it is the only sign of one.
 */
export function Glance({ alone, on = true, arranging = false }: { alone: boolean; on?: boolean; arranging?: boolean }) {
  const now = useNow();
  const { items = [] } = taskList.use();
  const { focus, countdown } = timerStore.use();
  const left = on && !alone ? open(groupTasks(items, now).today).length : 0;
  const timing = isRunning(focus.run) || isRunning(countdown.run);
  const desk = useDesk();
  const { desk: deskOn } = useToolsOn();
  const pulls = on && !alone && deskOn ? desk.data : undefined;
  const reviews = pulls?.reviews.length ?? 0;
  const builds = pulls ? buildState(pulls.mine, pulls.branch) : undefined;
  // While arranging, an empty line still shows where it sits, so it can be hidden.
  const busy = timing || left > 0 || reviews > 0 || !!builds;
  const empty = arranging && on && !busy;
  if (!busy && !empty) return null;
  return (
    <div className="animate-fade-in flex flex-wrap justify-center gap-x-7 gap-y-2">
      {timing && <TimeLeft />}
      {left > 0 && <Part to="/tasks" icon={ListChecks}>{left} {left === 1 ? 'task' : 'tasks'} left today</Part>}
      {reviews > 0 && <Part to="/desk" icon={GitPullRequest}>{reviews} {reviews === 1 ? 'review' : 'reviews'} waiting</Part>}
      {builds && (
        <Part to="/desk" icon={builds.icon} tone={builds.tone}>
          {builds.text}
        </Part>
      )}
      {empty && <p className="text-tertiary text-sm/[1.4]">Tasks left today show here</p>}
    </div>
  );
}

const BUILD_LOOK = {
  failing: { icon: CircleX, tone: 'text-danger' },
  running: { icon: LoaderCircle, tone: '' },
  passing: { icon: CircleCheck, tone: 'text-success' },
} as const;

/** How the checks on your open pull requests stand, with an icon. */
function buildState(mine: Pull[], branch?: Branch) {
  const words = buildWords(mine, branch);
  return words && { text: words.text, ...BUILD_LOOK[words.state] };
}

function Part({ to, icon: Icon, tone = '', children }: { to: LinkProps['to']; icon: LucideIcon; tone?: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="text-secondary hover:text-primary flex items-center gap-[7px] text-sm/[1.4] font-medium tabular-nums">
      <Icon size={16} className={tone} aria-hidden />
      {children}
    </Link>
  );
}

/** Apart from the rest, as it changes every second. */
function TimeLeft() {
  const { focus, countdown } = timerStore.use();
  const options = timerOptions.use();
  return (
    <>
      {isRunning(focus.run) && (
        <Left run={focus.run} length={focusLength(focus, options)}> left {focus.phase === 'break' ? 'of your break' : 'to focus'}</Left>
      )}
      {isRunning(countdown.run) && (
        <Left run={countdown.run} length={countdown.length}> left{countdown.name && `, ${countdown.name}`}</Left>
      )}
    </>
  );
}

function Left({ run, length, children }: { run: Run; length: number; children: React.ReactNode }) {
  const now = useNow('second', beat(run)).getTime();
  return <Part to="/timer" icon={Timer}><span>{leftText(length - elapsed(run, now))}{children}</span></Part>;
}
