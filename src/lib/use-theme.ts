import { activeTheme, appearanceStore, placeStore } from './appearance';
import { useMedia } from './use-media';
import { useNow } from './use-now';

/** The theme in use right now, following the schedule. */
export function useTheme() {
  const appearance = appearanceStore.use();
  const { place } = placeStore.use();
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  return activeTheme(appearance, useNow(), systemDark, place);
}
