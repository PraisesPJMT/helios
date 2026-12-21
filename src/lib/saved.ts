const listeners = new Set<(key: string) => void>();

/** Tells whoever keeps a second copy, such as the folder, that something was saved in this tab. */
export const saved = (key: string) => listeners.forEach((l) => l(key));

export function onSaved(listener: (key: string) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
