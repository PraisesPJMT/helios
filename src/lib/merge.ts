import type { Item } from './list';

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isItems = (v: unknown): v is Item[] => Array.isArray(v) && v.every((i) => isDict(i) && typeof i.id === 'string');

/** Whether two saved values are the same. The order of fields does not matter, and neither do empty ones. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isDict(a) || !isDict(b)) return false;
  return Object.keys({ ...a, ...b }).every((key) => same(a[key], b[key]));
}

/**
 * Joins two versions that both came from `base`. A change made on one side is kept, down to a single
 * field of a single item. When both sides changed the same field, `mine` wins. Something changed on
 * one side and removed on the other stays.
 */
export function merge(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base) || mine === undefined) return theirs;
  if (theirs === undefined) return mine;
  if (isItems(mine) && isItems(theirs)) return mergeItems(isItems(base) ? base : [], mine, theirs);
  if (isDict(mine) && isDict(theirs)) {
    const old = isDict(base) ? base : {};
    const joined = Object.keys({ ...theirs, ...mine }).map((key) => [key, merge(old[key], mine[key], theirs[key])]);
    return Object.fromEntries(joined.filter(([, value]) => value !== undefined));
  }
  return mine;
}

function mergeItems(base: Item[], mine: Item[], theirs: Item[]): Item[] {
  const byId = (items: Item[]) => new Map(items.map((i) => [i.id, i]));
  const [old, here, there] = [byId(base), byId(mine), byId(theirs)];
  // The order is mine if I moved something, and otherwise theirs.
  const moved = !same(base.filter((i) => here.has(i.id)).map((i) => i.id), mine.filter((i) => old.has(i.id)).map((i) => i.id));
  const [lead, other] = moved ? [mine, theirs] : [theirs, mine];

  const ids = lead.map((i) => i.id);
  const placed = new Set(ids);
  other.forEach(({ id }, n) => {
    if (placed.has(id)) return;
    // Next to the same neighbour as on its own side.
    ids.splice(n === 0 ? 0 : ids.indexOf(other[n - 1]!.id) + 1, 0, id);
    placed.add(id);
  });
  return ids.map((id) => merge(old.get(id), here.get(id), there.get(id)) as Item | undefined).filter((i) => i !== undefined);
}
