import { GripVertical, Pencil, Trash2 } from 'lucide-react';
import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from 'react';
import { type Item, move } from '@/lib/list';
import type { List } from '@/lib/list-store';
import { removeWithUndo } from '@/lib/lists';
import { Button } from './controls';

export interface Row {
  mark: ReactNode;
  title: string;
  detail: string;
  /** What to call it in messages: "Figma removed". */
  name: string;
}

interface Props<T extends Item> {
  list: List<T>;
  items: T[];
  row: (item: T, index: number) => Row;
  onEdit: (item: T) => void;
  /** For a list whose items own other things. Otherwise the item alone is removed. */
  onRemove?: (items: T[], item: T) => void;
}

interface Drag {
  id: string;
  from: number;
  to: number;
  /** How far the row has moved, and how far apart rows are. */
  dy: number;
  step: number;
}

const GAP = 6;
const ICON_BUTTON = 'rounded-tile text-secondary hover:text-primary grid size-[34px] shrink-0 cursor-pointer place-items-center';

/** The list every managed list uses: drag or Alt + up and down to reorder, edit, and remove with Undo. */
export function ListManager<T extends Item>({ list, items, row, onEdit, onRemove: removeItem }: Props<T>) {
  const ref = useRef<HTMLUListElement>(null);
  const start = useRef({ y: 0, scroll: 0 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState('');

  const scroller = () => ref.current?.closest('main');
  const moveTo = (item: T, name: string, to: number) => {
    list.update((all) => move(all, item.id, to));
    setSaid(`${name} is now ${to + 1} of ${items.length}`);
  };

  const onDown = (e: PointerEvent<HTMLButtonElement>, item: T, from: number) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, scroll: scroller()?.scrollTop ?? 0 };
    const step = e.currentTarget.closest('li')!.offsetHeight + GAP;
    setDrag({ id: item.id, from, to: from, dy: 0, step });
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const main = scroller();
    // Near an edge, bring more of a long list into view.
    if (main && e.clientY < 60) main.scrollBy(0, -12);
    if (main && e.clientY > innerHeight - 60) main.scrollBy(0, 12);
    const dy = e.clientY - start.current.y + (main?.scrollTop ?? 0) - start.current.scroll;
    const to = Math.max(0, Math.min(items.length - 1, drag.from + Math.round(dy / drag.step)));
    setDrag({ ...drag, dy, to });
  };
  const onDrop = (item: T, name: string) => {
    if (drag && drag.to !== drag.from) moveTo(item, name, drag.to);
    setDrag(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLLIElement>, item: T, name: string, index: number) => {
    if (e.key === 'Escape') setDrag(null);
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const to = index + (e.key === 'ArrowUp' ? -1 : 1);
    if (drag || to < 0 || to >= items.length) return;
    // Moving a row in the page can drop its focus, so give it back.
    const focused = e.target as HTMLElement;
    moveTo(item, name, to);
    requestAnimationFrame(() => focused.focus());
  };

  const onRemove = (item: T, name: string, index: number) => {
    if (removeItem) removeItem(items, item);
    else removeWithUndo(list, items, item, name);
    // Keep the keyboard's place: the next row, or the one before if this was the last.
    requestAnimationFrame(() => {
      const rows = ref.current?.querySelectorAll<HTMLElement>('[data-remove]');
      rows?.[Math.min(index, rows.length - 1)]?.focus();
    });
  };

  return (
    <div className="group flex min-w-0 flex-col gap-3">
      <ul ref={ref} className="relative flex flex-col gap-1.5">
        {drag && (
          <li
            aria-hidden
            style={{ top: drag.to * drag.step, height: drag.step - GAP }}
            className="bg-accent-soft border-accent rounded-control absolute inset-x-0 border border-dashed"
          />
        )}
        {items.map((item, index) => {
          const { mark, title, detail, name } = row(item, index);
          const held = drag?.id === item.id;
          // The other rows make room for the one being dragged.
          const shift = !drag || held ? 0 : Math.sign(drag.from - index) * Number((index - drag.from) * (index - drag.to) <= 0);
          return (
            <li
              key={item.id}
              onKeyDown={(e) => onKeyDown(e, item, name, index)}
              style={drag ? { transform: held ? `translate(12px, ${drag.dy}px)` : `translateY(${shift * drag.step}px)` } : undefined}
              className={`rounded-control relative flex items-center gap-3 px-3 py-2.5 ${
                held
                  ? 'bg-raised border-accent z-10 -m-px mr-[29px] border-2 shadow-lg'
                  : `bg-surface border-subtle border ${drag ? 'transition-transform' : ''}`
              }`}
            >
              <button
                type="button"
                aria-label={`Move ${name}`}
                title="Drag to reorder, or press Alt + up or down"
                onPointerDown={(e) => onDown(e, item, index)}
                onPointerMove={onMove}
                onPointerUp={() => onDrop(item, name)}
                onPointerCancel={() => setDrag(null)}
                className={`shrink-0 touch-none rounded-[4px] ${held ? 'text-accent cursor-grabbing' : 'text-tertiary cursor-grab'}`}
              >
                <GripVertical size={18} />
              </button>
              {mark}
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="truncate text-sm/[1.4] font-medium">{title}</span>
                <span className="text-tertiary truncate font-mono text-xs/[1.5] whitespace-pre">{detail}</span>
              </span>
              <span className="flex gap-3">
                <button type="button" aria-label={`Edit ${name}`} title="Edit" onClick={() => onEdit(item)} className={ICON_BUTTON}>
                  <Pencil size={20} />
                </button>
                <button
                  type="button"
                  data-remove
                  aria-label={`Remove ${name}`}
                  title="Remove"
                  onClick={() => onRemove(item, name, index)}
                  className={ICON_BUTTON}
                >
                  <Trash2 size={20} />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <p className={`text-tertiary items-center gap-2.5 text-[13px]/[1.4] font-medium ${drag ? 'flex' : 'hidden group-focus-within:flex'}`}>
        <kbd className="bg-inset border-subtle text-secondary rounded-chip border px-[7px] py-0.5 font-mono text-xs/[1.4]">Alt ↑ ↓</kbd>
        moves the selected row without a mouse
      </p>
      <p role="status" className="sr-only">{said}</p>
    </div>
  );
}

/** What went wrong, what is safe, and what to press. */
export function StorageProblem({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="bg-surface border-danger rounded-control flex items-center gap-4 border px-4 py-3">
      <p className="flex-1 text-sm/[1.4] font-medium">
        The browser’s storage did not answer. What you saved before is safe, but changes made now are only in this tab.
      </p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}
