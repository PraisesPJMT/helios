import { useNavigate } from '@tanstack/react-router';
import { ChevronDown, Coffee } from 'lucide-react';
import { useState } from 'react';
import { newId } from '@/lib/lists';
import { finish, groupTasks, open, type Task, taskList } from '@/lib/tasks';
import {
  beat, breakMinutes, elapsed, focusedText, focusLength, isRunning, leftText, logFocus, pause, readyNext, start, startBreak, startFocus, timerOptions,
  type TimerState, timerStore,
} from '@/lib/timer';
import { askOnce } from '@/lib/reminders';
import { useNow } from '@/lib/use-now';
import { Checkbox } from '../ui/Checkbox';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Dial } from './Dial';

const FIVE = 5 * 60_000;

const tickOff = (id: string) => {
  const nextId = newId();
  const at = new Date();
  taskList.update((all) => finish(all, id, at, nextId));
};

export function Focus() {
  const { focus } = timerStore.use();
  const now = useNow('second', beat(focus.run));
  const options = timerOptions.use();
  const { items: tasks = [] } = taskList.use();

  const set = (change: (focus: TimerState['focus']) => TimerState['focus']) => timerStore.set({ focus: change(timerStore.get().focus) });
  const length = focusLength(focus, options);
  const passed = elapsed(focus.run, now.getTime());
  const left = Math.max(0, length - passed);
  const running = isRunning(focus.run);
  const begun = running || passed > 0;
  const rest = breakMinutes(focus.session, options);
  const task = tasks.find((t) => t.id === focus.task);
  const { today, week, later, undated } = groupTasks(tasks, now);
  const choices = open([...today, ...week, ...later, ...undated]);
  // A finished one stays in the list while it is the one chosen.
  if (task && !choices.includes(task)) choices.unshift(task);

  const reset = () => {
    // What was done still counts.
    const minutes = Math.floor(elapsed(focus.run, Date.now()) / 60_000);
    if (minutes > 0) logFocus({ id: String(focus.began), at: Date.now(), minutes });
    set(({ session, task }) => ({ phase: 'focus', session, task, run: { done: 0 } }));
  };
  const onBreak = focus.phase === 'break';

  return (
    <>
      <Dial
        time={leftText(left)}
        detail={onBreak ? 'left of your break' : begun ? `left of ${Math.round(length / 60_000)} minutes` : `${Math.round(length / 60_000)} minutes`}
        part={left / length}
      />
      {onBreak ? (
        <div className="flex max-w-full flex-col items-center gap-3">
          <h2 className="font-display text-xl/[1.3] font-medium">Take a break</h2>
          {task && task.done === undefined && (
            <span className="flex max-w-full items-center gap-2.5 text-[15px]/[1.45]">
              <Checkbox label={`Mark ${task.title} as done`} checked={false} onChange={() => tickOff(task.id)} />
              <span className="truncate">Mark “{task.title}” as done</span>
            </span>
          )}
        </div>
      ) : (
        <label className="relative flex max-w-full items-center">
          <span className="sr-only">What are you focusing on?</span>
          <select
            value={task?.id ?? ''}
            onChange={(e) => set((f) => ({ ...f, task: e.target.value || undefined }))}
            className={`font-display bg-surface max-w-[440px] min-w-0 cursor-pointer appearance-none truncate rounded-[6px] py-1 pr-8 pl-8 text-center text-xl/[1.3] font-medium ${task ? '' : 'text-tertiary'}`}
          >
            <option value="">{choices.length > 0 ? 'Choose a task' : 'No task'}</option>
            {choices.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <ChevronDown size={18} className="text-tertiary pointer-events-none absolute right-1.5" />
        </label>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        {onBreak
          ? <Button onClick={() => set((f) => readyNext(f, options))}>Skip break</Button>
          : begun && <Button onClick={reset}>Reset</Button>}
        {running ? (
          <Button look="primary" onClick={() => set((f) => ({ ...f, run: pause(f.run, Date.now()) }))}>Pause</Button>
        ) : (
          <Button
            look="primary"
            onClick={() => {
              void askOnce();
              set((f) => (onBreak ? { ...f, run: start(f.run, Date.now()) } : startFocus(f, options, Date.now())));
            }}
          >
            {begun ? 'Resume' : 'Start'}
          </Button>
        )}
        {begun && <Button onClick={() => set((f) => ({ ...f, length: focusLength(f, options) + FIVE }))}>Add 5 minutes</Button>}
      </div>
      <p className="text-tertiary text-center text-sm/[1.4] font-medium">
        {onBreak
          ? `Session ${readyNext(focus, options).session} comes next.`
          : `Session ${focus.session}${options.longAfter > 0 ? ` of ${options.longAfter}` : ''}. Next break is ${rest} minutes.`}
      </p>
      {focus.finished && <FinishedDialog minutes={focus.finished.minutes} rest={rest} task={task} />}
    </>
  );
}

function FinishedDialog({ minutes, rest, task }: { minutes: number; rest: number; task?: Task }) {
  const options = timerOptions.use();
  const navigate = useNavigate();
  const [done, setDone] = useState(false);

  /** Closing the dialog also lands here, after a button has already decided. */
  const decide = (next: (focus: TimerState['focus']) => TimerState['focus']) => {
    const { focus } = timerStore.get();
    if (!focus.finished) return false;
    if (done && task) tickOff(task.id);
    timerStore.set({ focus: next(focus) });
    return true;
  };

  return (
    <Dialog
      title={`Take ${rest} minutes`}
      detail={focusedText(minutes, task?.title)}
      action="Start break"
      cancel="Finish for now"
      width={460}
      icon={<span className="bg-inset rounded-tile grid size-12 place-items-center"><Coffee size={24} /></span>}
      extra={
        <Button look="ghost" onClick={() => decide((f) => startFocus(readyNext(f, options), options, Date.now()))}>Skip break</Button>
      }
      onSave={() => void decide((f) => startBreak(f, options, Date.now()))}
      onClose={() => {
        if (decide((f) => readyNext(f, options))) void navigate({ to: '/' });
      }}
    >
      {task && task.done === undefined && (
        <span className="flex items-center gap-2.5 py-2 text-[15px]/[1.45]">
          <Checkbox label="Mark the task as done" checked={done} onChange={setDone} />
          <span aria-hidden>Mark the task as done</span>
        </span>
      )}
    </Dialog>
  );
}
