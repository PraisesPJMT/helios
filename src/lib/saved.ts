/** Who saved it. A second copy, such as the folder, does not need to hear about its own work. */
export type SavedBy = 'person' | 'folder' | 'github' | 'drive';

const listeners = new Set<(key: string, by: SavedBy) => void>();

/** Tells whoever keeps a second copy that something was saved in this tab. */
export const saved = (key: string, by: SavedBy = 'person') => listeners.forEach((l) => l(key, by));

export function onSaved(listener: (key: string, by: SavedBy) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
