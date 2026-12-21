import { ChevronLeft, ChevronRight, ExternalLink, type LucideIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { type FocusEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { move } from '@/lib/list';
import { type Bookmark, bookmarkList, bookmarkOptions, removeWithUndo } from '@/lib/lists';
import { BookmarkDialog } from '../lists/BookmarkDialog';
import { SiteIcon } from '../ui/SiteIcon';
import { linkTarget, TILE } from './AiLinks';

export function Bookmarks() {
  const { onHome, names, newTab } = bookmarkOptions.use();
  const { items } = bookmarkList.use();
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [editing, setEditing] = useState<Bookmark | 'new' | null>(null);
  if (!onHome || !items) return null;
  const item = editing === 'new' || !editing ? undefined : editing;

  return (
    <nav aria-label="Bookmarks" className="min-w-0">
      <ul className="flex flex-wrap gap-1.5">
        {items.map((bookmark, index) => (
          <li key={bookmark.id} className={`relative ${names ? 'w-16' : ''}`}>
            <a
              href={bookmark.url}
              aria-label={bookmark.name}
              title={names ? undefined : bookmark.name}
              {...linkTarget(newTab)}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenuFor(bookmark.id);
              }}
              className="flex flex-col items-center gap-1"
            >
              <span className={`${TILE} ${menuFor === bookmark.id ? 'outline-accent outline-2' : ''}`}>
                <SiteIcon url={bookmark.url} icon={bookmark.icon} />
              </span>
              {names && <span className="text-secondary w-full truncate text-center text-xs/[1.4] font-medium">{bookmark.name}</span>}
            </a>
            {menuFor === bookmark.id && (
              <Menu
                bookmark={bookmark}
                items={items}
                index={index}
                onEdit={() => setEditing(bookmark)}
                onClose={() => setMenuFor(null)}
              />
            )}
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-label="Add bookmark"
            title="Add bookmark"
            onClick={() => setEditing('new')}
            className="rounded-tile text-secondary hover:text-primary grid size-11 cursor-pointer place-items-center"
          >
            <Plus size={20} />
          </button>
        </li>
      </ul>
      {editing && (
        <BookmarkDialog
          item={item}
          onRemove={item && (() => removeWithUndo(bookmarkList, items, item, item.name))}
          onClose={() => setEditing(null)}
        />
      )}
    </nav>
  );
}

interface MenuProps {
  bookmark: Bookmark;
  items: Bookmark[];
  index: number;
  onEdit: () => void;
  onClose: () => void;
}

function Menu({ bookmark, items, index, onEdit, onClose }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const entries = () => [...(ref.current?.querySelectorAll('button:enabled') ?? [])] as HTMLElement[];
  useEffect(() => {
    // Stay on screen when the bookmark is near the right edge.
    const over = ref.current!.getBoundingClientRect().right - innerWidth + 16;
    if (over > 0) ref.current!.style.left = `${-over}px`;
    entries()[0]?.focus();
  }, []);

  const close = () => {
    const link = ref.current?.closest('li')?.querySelector('a');
    onClose();
    link?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const all = entries();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[e.key];
    if (e.key === 'Escape' || e.key === 'Tab') close();
    else if (to !== undefined) all.at(to % all.length)?.focus();
    else return;
    e.preventDefault();
  };
  const onBlur = (e: FocusEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget)) onClose();
  };
  const moveTo = (to: number) => bookmarkList.update((all) => move(all, bookmark.id, to));

  const entry = (label: string, Icon: LucideIcon, act: () => void, { disabled = false, danger = false } = {}) => (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        close();
        act();
      }}
      className={`rounded-control hover:bg-inset flex w-full cursor-pointer items-center gap-3 px-3 py-[9px] text-sm/[1.4] font-medium disabled:cursor-default disabled:opacity-40 ${danger ? 'text-danger' : ''}`}
    >
      <Icon size={18} />
      {label}
    </button>
  );

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={bookmark.name}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      className="bg-raised border-strong rounded-card absolute bottom-full left-0 z-20 mb-2.5 flex w-[220px] flex-col gap-0.5 border p-2 shadow-xl"
    >
      {entry('Open in new tab', ExternalLink, () => open(bookmark.url, '_blank', 'noopener'))}
      {entry('Edit', Pencil, onEdit)}
      {entry('Move left', ChevronLeft, () => moveTo(index - 1), { disabled: index === 0 })}
      {entry('Move right', ChevronRight, () => moveTo(index + 1), { disabled: index === items.length - 1 })}
      {entry('Remove', Trash2, () => removeWithUndo(bookmarkList, items, bookmark, bookmark.name), { danger: true })}
    </div>
  );
}
