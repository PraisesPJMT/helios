import { activeTheme, appearanceStore, type Fade, placeStore, switchStore, themeFade } from './appearance';
import { isFocusing, timerStore } from './timer';
import { useMedia } from './use-media';
import { useNow } from './use-now';

/** The theme in use right now, following the schedule, and how far a fade into it has gone. */
export function useThemeFade() {
  const appearance = appearanceStore.use();
  const { place } = placeStore.use();
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const timer = timerStore.use();
  const switched = switchStore.use().while;
  const now = useNow();
  const theme = activeTheme(appearance, now, systemDark, place, isFocusing(timer) ? timer.focus.began : undefined, switched);
  const fade: Fade | null = themeFade(appearance, now, place, theme, switched);
  return { theme, fade };
}

/** The theme in use right now, following the schedule. */
export const useTheme = () => useThemeFade().theme;
