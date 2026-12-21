import { useEffect, useState } from 'react';
import { applyAppearance, arcProgress, isWithin, loadAppearance, minutes } from '@/lib/appearance';
import { useNow } from '@/lib/use-now';
import { DayArc } from './DayArc';

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export function Home() {
  const now = useNow();
  const [appearance] = useState(loadAppearance);

  useEffect(() => {
    applyAppearance(appearance, now);
    const media = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyAppearance(appearance);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [appearance, now]);

  const { dayStart, nightStart } = appearance;
  const sunUp = isWithin(now.getHours() * 60 + now.getMinutes(), minutes(dayStart), minutes(nightStart));

  return (
    <main className="grid min-h-dvh place-items-center p-lg">
      <div className="relative w-full max-w-[1000px]">
        <DayArc
          progress={arcProgress(appearance, now)}
          start={sunUp ? dayStart : nightStart}
          end={sunUp ? nightStart : dayStart}
        />
        <div className="absolute inset-x-0 bottom-[16%] text-center">
          <h1 className="font-display text-[clamp(56px,14.8vw,148px)] leading-none font-light tracking-[-0.04em] tabular-nums">
            <time dateTime={now.toISOString()}>{time.format(now)}</time>
          </h1>
          <p className="font-display text-secondary mt-sm text-xl">{date.format(now)}</p>
        </div>
      </div>
    </main>
  );
}
