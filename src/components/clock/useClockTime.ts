import type { ClockSettings } from '@/lib/clock';
import { useMedia } from '@/lib/use-media';
import { useNow } from '@/lib/use-now';

/** Ticks every second only while something on screen shows seconds. */
export function useClockTime({ kind, seconds, secondHand, smooth }: ClockSettings): Date {
  const stillness = useMedia('(prefers-reduced-motion: reduce)');
  const ticks = kind === 'digital' ? seconds : secondHand && (!smooth || stillness);
  return useNow(ticks ? 'second' : 'minute');
}
