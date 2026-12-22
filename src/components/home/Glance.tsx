import { Link, type LinkProps } from '@tanstack/react-router';
import { ListChecks, type LucideIcon, Timer } from 'lucide-react';
import { groupTasks, open, taskList } from '@/lib/tasks';
import { beat, elapsed, focusLength, isRunning, leftText, type Run, timerOptions, timerStore } from '@/lib/timer';
import { useNow } from '@/lib/use-now';

/** The day in one line, under the search bar. Reviews and build status join with the developer desk. */
/** With the line turned off, a running timer still shows, as it is the only sign of one. */
export function Glance({ alone, on = true, arranging = false }: { alone: boolean; on?: boolean; arranging?: boolean }) {
  const now = useNow();
  const { items = [] } = taskList.use();
  const { focus, countdown } = timerStore.use();
  const left = on && !alone ? open(groupTasks(items, now).today).length : 0;
  const timing = isRunning(focus.run) || isRunning(countdown.run);
  // While arranging, an empty line still shows where it sits, so it can be hidden.
  const empty = arranging && on && !timing && left === 0;
  if (!timing && left === 0 && !empty) return null;
  return (
    <div className="flex flex-wrap justify-center gap-7">
      {timing && <TimeLeft />}
      {left > 0 && <Part to="/tasks" icon={ListChecks}>{left} {left === 1 ? 'task' : 'tasks'} left today</Part>}
      {empty && <p className="text-tertiary text-sm/[1.4]">Tasks left today show here</p>}
    </div>
  );
}

function Part({ to, icon: Icon, children }: { to: LinkProps['to']; icon: LucideIcon; children: React.ReactNode }) {
  return (
    <Link to={to} className="text-secondary hover:text-primary flex items-center gap-[7px] text-sm/[1.4] font-medium tabular-nums">
      <Icon size={16} />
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
