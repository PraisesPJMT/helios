import { beat, countText, elapsed, isRunning, pause, start, timerStore } from '@/lib/timer';
import { useNow } from '@/lib/use-now';
import { Button } from '../ui/controls';
import { Dial } from './Dial';

export function Stopwatch() {
  const { run } = timerStore.use().stopwatch;
  const now = useNow('second', beat(run));
  const passed = elapsed(run, now.getTime());
  const running = isRunning(run);
  const begun = running || passed > 0;
  return (
    <>
      <Dial time={countText(passed)} detail={running ? 'and counting' : begun ? 'paused' : 'ready'} part={(Math.floor(passed / 1000) % 60) / 60} />
      <div className="flex flex-wrap justify-center gap-3">
        {begun && <Button onClick={() => timerStore.set({ stopwatch: { run: { done: 0 } } })}>Reset</Button>}
        <Button look="primary" onClick={() => timerStore.set({ stopwatch: { run: running ? pause(run, Date.now()) : start(run, Date.now()) } })}>
          {running ? 'Pause' : begun ? 'Resume' : 'Start'}
        </Button>
      </div>
      <p className="text-tertiary text-center text-sm/[1.4] font-medium">Keeps counting when you close this tab.</p>
    </>
  );
}
