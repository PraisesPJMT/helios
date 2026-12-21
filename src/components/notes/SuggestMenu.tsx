import type { Editor, Range } from '@tiptap/core';
import type { SuggestionProps } from '@tiptap/suggestion';
import type { LucideIcon } from 'lucide-react';
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';

export interface MenuItem {
  label: string;
  icon: LucideIcon;
  /** The Markdown that does the same. */
  hint?: string;
  run: (editor: Editor, range: Range) => void;
}

interface Props {
  menu: SuggestionProps<MenuItem, MenuItem>;
  title: string;
  ref: Ref<{ onKey: (event: KeyboardEvent) => boolean }>;
}

/** The menu under the cursor. The editor keeps the keyboard and passes the keys on. */
export function SuggestMenu({ menu, title, ref }: Props) {
  const { items, command, clientRect, query } = menu;
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({ left: 0, top: 0 });
  useEffect(() => setActive(0), [query]);

  useLayoutEffect(() => {
    const at = clientRect?.();
    if (!at || !box.current) return;
    const { offsetHeight: height, offsetWidth: width } = box.current;
    const below = at.bottom + 8;
    setPlace({
      left: Math.max(8, Math.min(at.left, innerWidth - width - 8)),
      top: below + height > innerHeight - 8 ? Math.max(8, at.top - height - 8) : below,
    });
  }, [clientRect, items]);

  useImperativeHandle(ref, () => ({
    onKey: (event) => {
      if (items.length === 0) return false;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        setActive((active + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
        return true;
      }
      if (event.key !== 'Enter' && event.key !== 'Tab') return false;
      const item = items[Math.min(active, items.length - 1)];
      if (item) command(item);
      return true;
    },
  }));

  if (items.length === 0) return null;
  return (
    <div
      ref={box}
      role="listbox"
      aria-label={title}
      style={place}
      // A press must not take the cursor out of the note.
      onMouseDown={(e) => e.preventDefault()}
      className="bg-raised border-strong rounded-card fixed z-30 flex max-h-[340px] w-[300px] flex-col gap-0.5 overflow-y-auto border p-2 shadow-xl"
    >
      <span className="text-tertiary px-3 py-1.5 text-[13px]/[1.4] font-medium">{title}</span>
      {items.map((item, i) => (
        <div
          key={item.label}
          role="option"
          aria-selected={i === active}
          onPointerMove={() => setActive(i)}
          onClick={() => command(item)}
          className={`rounded-control flex shrink-0 cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? 'bg-accent-soft' : ''}`}
        >
          <item.icon size={18} className={`shrink-0 ${i === active ? 'text-accent' : 'text-secondary'}`} />
          <span className="flex-1 truncate text-sm/[1.4] font-medium">{item.label}</span>
          {item.hint && <span className="text-tertiary font-mono text-xs/[1.5]">{item.hint}</span>}
        </div>
      ))}
    </div>
  );
}
