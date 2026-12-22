import type { ClockSettings } from '@/lib/clock';
import { useMedia } from '@/lib/use-media';
import { useNow } from '@/lib/use-now';

/** Ticks every second only while something on screen shows seconds. */
export function useClockTime({ kind, analog, seconds, secondHand, smooth }: ClockSettings): Date {
  const stillness = useMedia('(prefers-reduced-motion: reduce)');
  // Rings fills its seconds ring step by step, as it has no hand to glide.
  const ticks = kind === 'digital' ? seconds : secondHand && (!smooth || stillness || analog === 'rings');
  return useNow(ticks ? 'second' : 'minute');
}
