import { useEffect, useState } from 'react';

/**
 * The current time, updated as each new minute (or second) starts and when the tab is shown again.
 * A timer's seconds do not start with the clock's: `from` is a moment they are counted from.
 */
export function useNow(every: 'minute' | 'second' = 'minute', from = 0): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const step = every === 'second' ? 1000 : 60_000;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      setNow(new Date());
      if (document.visibilityState === 'visible') timer = setTimeout(tick, step - ((((Date.now() - from) % step) + step) % step) + 20);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [every, from]);
  return now;
}
