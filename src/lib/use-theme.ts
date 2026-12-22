import { activeTheme, appearanceStore, placeStore, switchStore } from './appearance';
import { isFocusing, timerStore } from './timer';
import { useMedia } from './use-media';
import { useNow } from './use-now';

/** The theme in use right now, following the schedule. */
export function useTheme() {
  const appearance = appearanceStore.use();
  const { place } = placeStore.use();
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const timer = timerStore.use();
  const switched = switchStore.use().while;
  return activeTheme(appearance, useNow(), systemDark, place, isFocusing(timer) ? timer.focus.began : undefined, switched);
}
