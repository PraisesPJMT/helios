import { useNavigate } from '@tanstack/react-router';
import { GripVertical, Plus, X } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { announce, dragProps, dropIndex, useDropZone } from '@/lib/drag';
import {
  type Column,
  COLUMNS,
  type Corner,
  CORNER_NAMES,
  type CornerWidget,
  homeStore,
  type HomeWidget,
  moveToCorner,
  movePanel,
  type Panel,
  PANELS,
  pinPanel,
  setWidget,
} from '@/lib/widgets';
import { Button } from '../ui/controls';

interface SlotProps {
  arranging: boolean;
  /** Named in the hide and move buttons: "Hide the clock". */
  name: string;
  /** Shown as `data-slot`, for tests and styles. */
  id: string;
  hide: () => void;
  /** What a drag carries, for a widget that can be moved. */
  drag?: { kind: string; id: string };
  /** Arrow keys on the move handle. Returns what to read out, or nothing when it cannot go that way. */
  onArrow?: (key: string) => string | undefined;
  className?: string;
  children: ReactNode;
}

/**
 * A widget on Home. While arranging, it is outlined, has a × that hides it and, when it can be
 * moved, a handle: drag the widget, or focus the handle and use the arrow keys.
 */
export function Slot({ arranging, name, id, hide, drag, onArrow, className = '', children }: SlotProps) {
  const [held, setHeld] = useState(false);
  if (!arranging) return className ? <div className={className}>{children}</div> : <>{children}</>;
  const onKeyDown = (e: KeyboardEvent) => {
    if (!onArrow || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const said = onArrow(e.key);
    announce(said ?? `${name} cannot move that way`);
    // The widget is drawn again in its new place, so the handle is found again there.
    if (said) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-slot="${id}"] [data-move]`)?.focus());
  };
  return (
    <div
      data-slot={id}
      {...(drag && dragProps(drag.kind, drag.id, { onStart: () => setHeld(true), onEnd: () => setHeld(false) }))}
      className={`outline-accent rounded-control animate-fade-in outline-2 outline-offset-[6px] outline-dashed transition-opacity ${drag ? 'cursor-grab active:cursor-grabbing' : ''} ${held ? 'opacity-40' : ''} ${className.includes('absolute') ? '' : 'relative'} ${className}`}
    >
      {/* While arranging, what is inside is not pressed by mistake, and the whole widget can be dragged. */}
      {drag ? <div className="pointer-events-none select-none">{children}</div> : children}
      {drag && onArrow && (
        <button
          type="button"
          data-move
          aria-label={`Move ${name}`}
          aria-describedby="arrange-help"
          title="Drag to move, or use the arrow keys"
          onKeyDown={onKeyDown}
          className="bg-surface border-primary text-primary absolute -top-4 -left-4 z-10 grid size-6 cursor-grab place-items-center rounded-full border-2"
        >
          <GripVertical size={14} strokeWidth={2.5} />
        </button>
      )}
      <button
        type="button"
        aria-label={`Hide ${name}`}
        title={`Hide ${name}`}
        onClick={hide}
        className="bg-accent text-accent-contrast absolute -top-4 -right-4 z-10 grid size-6 cursor-pointer place-items-center rounded-full transition-transform hover:scale-110"
      >
        <X size={14} strokeWidth={2.5} />
      </button>
    </div>
  );
}

/** Where an arrow key takes a corner widget. The bottom right holds the dock. */
const CORNER_ARROWS: Record<Corner, Partial<Record<string, Corner>>> = {
  'top-left': { ArrowRight: 'top-right', ArrowDown: 'bottom-left' },
  'top-right': { ArrowLeft: 'top-left', ArrowDown: 'bottom-left' },
  'bottom-left': { ArrowUp: 'top-left', ArrowRight: 'top-right' },
};
export const CORNER_WIDGET_NAMES: Record<CornerWidget, string> = { ai: 'AI links', quotes: 'the quote', bookmarks: 'bookmarks' };

/** Moves a corner widget with an arrow key, and says where it went. */
export function cornerArrow(widget: CornerWidget, key: string): string | undefined {
  const corners = homeStore.get().corners;
  const to = CORNER_ARROWS[corners[widget]][key];
  if (!to) return;
  homeStore.set({ corners: moveToCorner(corners, widget, to) });
  return `${CORNER_WIDGET_NAMES[widget]} moved to the ${CORNER_NAMES[to]} corner`;
}

/** One of the three corners. While arranging, a corner widget can be dropped on it. */
export function CornerZone({ corner, arranging, className, children }: { corner: Corner; arranging: boolean; className: string; children?: ReactNode }) {
  const drop = useDropZone('corner', (id) => {
    const widget = id as CornerWidget;
    homeStore.set({ corners: moveToCorner(homeStore.get().corners, widget, corner) });
    announce(`${CORNER_WIDGET_NAMES[widget]} moved to the ${CORNER_NAMES[corner]} corner`);
  });
  if (!arranging) return children ? <div className={className}>{children}</div> : null;
  return (
    <div
      {...drop.props}
      data-corner={corner}
      className={`${className} rounded-card transition-colors ${drop.over ? 'bg-accent/10 ring-accent ring-2' : ''} ${children ? '' : 'min-h-14 min-w-40'}`}
    >
      {children ?? <p className="text-tertiary border-strong rounded-card grid min-h-14 place-items-center border border-dashed px-4 text-xs">Drop here</p>}
    </div>
  );
}

const COLUMN_NAMES: Record<Column, string> = { left: 'left', center: 'middle', right: 'right' };

/** Moves a pinned panel with an arrow key: up and down in its column, left and right to the next one. */
export function panelArrow(panel: Panel, key: string, columns: Column[] = COLUMNS): string | undefined {
  const home = homeStore.get();
  const column = COLUMNS.find((c) => home[c].includes(panel))!;
  const at = home[column].indexOf(panel);
  const name = PANELS[panel].name;
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const to = at + (key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= home[column].length) return;
    movePanel(panel, column, to);
    return `${name} moved to place ${to + 1} of ${home[column].length}`;
  }
  const next = columns[columns.indexOf(column) + (key === 'ArrowLeft' ? -1 : 1)];
  if (!next) return;
  movePanel(panel, next, Math.min(at, home[next].length));
  return `${name} moved to the ${COLUMN_NAMES[next]} column`;
}

/** A column of pinned panels. While arranging, panels can be dropped into it, and an empty one says so. */
export function PanelColumn({ column, panels, arranging, className, render }: { column: Column; panels: Panel[]; arranging: boolean; className: string; render: (panel: Panel) => ReactNode }) {
  const drop = useDropZone('panel', (id, at) => {
    const panel = id as Panel;
    movePanel(panel, column, dropIndex(panels, panel, at));
    announce(`${PANELS[panel].name} moved to the ${COLUMN_NAMES[column]} column`);
  });
  if (!arranging && panels.length === 0) return null;
  return (
    <div {...(arranging && drop.props)} data-column={column} className={`flex flex-col gap-4 ${className} ${arranging ? 'min-h-24 rounded-card transition-colors' : ''} ${drop.over ? 'bg-accent/10' : ''}`}>
      {panels.map((panel, i) => (
        <div key={panel} data-drag-item className="relative">
          {drop.over && drop.index === i && <span aria-hidden className="bg-accent absolute inset-x-0 -top-2.5 h-0.5 rounded-full" />}
          {render(panel)}
        </div>
      ))}
      {drop.over && drop.index === panels.length && <span aria-hidden className="bg-accent h-0.5 rounded-full" />}
      {arranging && panels.length === 0 && (
        <p className="text-tertiary border-strong rounded-card grid min-h-24 place-items-center border border-dashed px-4 text-center text-xs">
          Drop a panel here
        </p>
      )}
    </div>
  );
}

export const HOME_NAMES: [HomeWidget, string][] = [
  ['clock', 'Clock'],
  ['dayArc', 'Day arc'],
  ['search', 'Search'],
  ['ai', 'AI links'],
  ['quotes', 'Quotes'],
  ['bookmarks', 'Bookmarks'],
  ['glance', 'Glance line'],
];

/** The bar that ends arranging, and brings back what was hidden or pins a panel. */
export function ArrangeBar({ hidden, panels }: { hidden: HomeWidget[]; panels: Panel[] }) {
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const done = () => navigate({ to: '/', search: {} });

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (adding) setAdding(false);
      else done();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    if (!adding) return;
    menu.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const away = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && setAdding(false);
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [adding]);

  const missing = HOME_NAMES.filter(([w]) => hidden.includes(w));
  const item = (key: string, label: string, act: () => void, detail?: string) => (
    <button
      key={key}
      type="button"
      role="menuitem"
      onClick={() => {
        act();
        setAdding(false);
        announce(`${label} added to Home`);
      }}
      className="rounded-control text-primary hover:bg-inset focus-visible:bg-inset flex cursor-pointer flex-col px-3 py-2 text-left text-sm"
    >
      {label}
      {detail && <span className="text-tertiary text-xs">{detail}</span>}
    </button>
  );
  const onMenuKey = (e: KeyboardEvent) => {
    const all = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all.at(to % all.length)?.focus();
  };
  return (
    <div
      role="toolbar"
      aria-label="Arrange Home"
      className="bg-surface border-subtle rounded-card animate-rise fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 border py-2.5 pr-2.5 pl-5 shadow-xl"
    >
      <p id="arrange-help" className="text-secondary text-sm whitespace-nowrap">
        Drag to move, select × to hide
      </p>
      <div ref={menu} className="relative" onKeyDown={onMenuKey}>
        <Button onClick={() => setAdding(!adding)} disabled={missing.length + panels.length === 0} aria-expanded={adding} aria-haspopup="menu">
          <Plus size={16} className="mr-1.5" />
          Add widget
        </Button>
        {adding && (
          <div role="menu" aria-label="Add widget" className="bg-raised border-subtle rounded-card animate-pop absolute bottom-full left-0 mb-2 flex max-h-[60dvh] min-w-60 flex-col overflow-y-auto border p-1 shadow-xl">
            {missing.map(([w, name]) => item(w, name, () => setWidget(w, true)))}
            {missing.length > 0 && panels.length > 0 && <hr className="border-subtle my-1" />}
            {panels.map((p) => item(p, PANELS[p].name, () => pinPanel(p), PANELS[p].detail))}
          </div>
        )}
      </div>
      <Button look="primary" onClick={done}>
        Done
      </Button>
    </div>
  );
}
