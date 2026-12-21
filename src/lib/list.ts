/** What every managed list can do. Each one returns a new list and leaves the old one alone. */
export interface Item {
  id: string;
}

export const add = <T extends Item>(items: T[], ...added: T[]): T[] => [...items, ...added];

export const replace = <T extends Item>(items: T[], item: T): T[] => items.map((i) => (i.id === item.id ? item : i));

export const remove = <T extends Item>(items: T[], ...ids: string[]): T[] => items.filter((i) => !ids.includes(i.id));

/** Puts an item back where it was, for Undo. */
export const insertAt = <T extends Item>(items: T[], item: T, index: number): T[] => {
  const rest = remove(items, item.id);
  return [...rest.slice(0, index), item, ...rest.slice(index)];
};

export const move = <T extends Item>(items: T[], id: string, to: number): T[] => {
  const item = items.find((i) => i.id === id);
  return item ? insertAt(items, item, Math.max(0, Math.min(items.length - 1, to))) : items;
};
