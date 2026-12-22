import { type DragEvent, useState } from 'react';

/**
 * Drag and drop with the browser's own drag, for moving things between places. Each kind of thing has
 * its own type, so a task cannot be dropped where a panel goes. Every place that uses it also has a
 * way to do the same with the keyboard.
 */
const type = (kind: string) => `application/x-helios-${kind}`;

/** What makes an element draggable as one of `kind`. */
export function dragProps(kind: string, id: string, events: { onStart?: () => void; onEnd?: () => void } = {}) {
  return {
    draggable: true,
    onDragStart: (e: DragEvent) => {
      // The innermost thing dragged is the one moved, not the widget it sits in.
      e.stopPropagation();
      e.dataTransfer.setData(type(kind), id);
      e.dataTransfer.effectAllowed = 'move';
      events.onStart?.();
    },
    onDragEnd: (e: DragEvent) => {
      e.stopPropagation();
      events.onEnd?.();
    },
  };
}

export const carries = (e: DragEvent, kind: string) => e.dataTransfer.types.includes(type(kind));
/** The id a drop of `kind` carries. */
export const carried = (e: DragEvent, kind: string) => e.dataTransfer.getData(type(kind));

/**
 * How many of the items come before the pointer: where a dropped one goes. Along `x` the items may
 * wrap onto more rows, so a whole row above the pointer counts too.
 */
export function indexAt(container: Element, x: number, y: number, axis: 'x' | 'y', selector = '[data-drag-item]'): number {
  return [...container.querySelectorAll(selector)].filter((el) => {
    const r = el.getBoundingClientRect();
    if (axis === 'y') return y > r.top + r.height / 2;
    return r.bottom < y || (r.top <= y && x > r.left + r.width / 2);
  }).length;
}

/** The place to give `move` for an item dropped before the `index`th one, as it leaves its own place first. */
export function dropIndex(ids: string[], id: string, index: number): number {
  const from = ids.indexOf(id);
  return from >= 0 && from < index ? index - 1 : index;
}

/** Up and Left go back, Down and Right go on: what an arrow key does to an item's place in a list. */
export function arrowStep(key: string, axis: 'x' | 'y' | 'both' = 'both'): -1 | 1 | 0 {
  const back = axis === 'x' ? ['ArrowLeft'] : axis === 'y' ? ['ArrowUp'] : ['ArrowLeft', 'ArrowUp'];
  const on = axis === 'x' ? ['ArrowRight'] : axis === 'y' ? ['ArrowDown'] : ['ArrowRight', 'ArrowDown'];
  return back.includes(key) ? -1 : on.includes(key) ? 1 : 0;
}

let listeners: ((text: string) => void)[] = [];
/** Says a move out loud to screen readers, through the `Announcer` on the page. */
export const announce = (text: string) => listeners.forEach((l) => l(text));
export function onAnnounce(listener: (text: string) => void) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

/**
 * A place things of `kind` can be dropped. `over` is true while one is held above it, and
 * `index` says where it would go among the place's `[data-drag-item]` children.
 */
export function useDropZone(kind: string, onDrop: (id: string, index: number) => void, axis: 'x' | 'y' = 'y') {
  const [over, setOver] = useState(false);
  const [index, setIndex] = useState(0);
  const props = {
    onDragOver: (e: DragEvent) => {
      if (!carries(e, kind)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setOver(true);
      setIndex(indexAt(e.currentTarget, e.clientX, e.clientY, axis));
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (e: DragEvent) => {
      if (!carries(e, kind)) return;
      e.preventDefault();
      setOver(false);
      onDrop(e.dataTransfer.getData(type(kind)), indexAt(e.currentTarget, e.clientX, e.clientY, axis));
    },
  };
  return { over, index, props };
}

/**
 * Files dragged in from the computer, such as pictures or Markdown files. While they are held only
 * their kinds are known, so `wants` looks at those, and `accept` at each file once dropped.
 */
export function useFileDrop(onFiles: (files: File[]) => void, accept: (file: File) => boolean = () => true, wants: (mime: string) => boolean = () => true) {
  const [over, setOver] = useState(false);
  const hasFiles = (e: DragEvent) =>
    e.dataTransfer.types.includes('Files') && [...e.dataTransfer.items].some((i) => i.kind === 'file' && wants(i.type));
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        const files = [...e.dataTransfer.files].filter(accept);
        if (files.length > 0) onFiles(files);
      },
    },
  };
}
