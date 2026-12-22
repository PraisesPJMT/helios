import { useState } from 'react';
import { dragProps, dropIndex, useDropZone } from '@/lib/drag';
import { aiList, aiOptions } from '@/lib/lists';
import { moveTile, tileKeys } from './Bookmarks';
import { SiteIcon } from '../ui/SiteIcon';

export const TILE = 'bg-surface border-subtle rounded-tile hover:border-strong grid size-11 shrink-0 place-items-center border transition-[border-color,translate,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0';

/** Where a link opens, for the "Open in a new tab" options. */
export const linkTarget = (newTab: boolean) => (newTab ? { target: '_blank', rel: 'noopener' } : {});

/** `above` puts the names over the tiles, for the bottom corner. */
export function AiLinks({ above = false }: { above?: boolean }) {
  const { onHome, names, newTab } = aiOptions.use();
  const { items = [] } = aiList.use();
  const [dragging, setDragging] = useState<string | null>(null);
  const ids = items.map((i) => i.id);
  const drop = useDropZone('ai-link', (id, at) => moveTile(aiList, items, id, dropIndex(ids, id, at)), 'x');
  if (!onHome || items.length === 0) return null;
  return (
    <nav aria-label="AI links">
      <ul {...drop.props} className="flex flex-wrap gap-1.5">
        {items.map(({ id, name, url }, index) => (
          <li
            key={id}
            data-drag-item
            {...dragProps('ai-link', id, { onStart: () => setDragging(id), onEnd: () => setDragging(null) })}
            className={`group relative transition-opacity ${dragging === id ? 'opacity-40' : ''} ${
              drop.over && drop.index === index && dragging !== id ? 'before:bg-accent before:absolute before:inset-y-0 before:-left-1 before:w-0.5 before:rounded-full' : ''
            }`}
          >
            <a
              href={url}
              aria-label={name}
              aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
              {...linkTarget(newTab)}
              onKeyDown={tileKeys((step) => moveTile(aiList, items, id, index + step))}
              className={TILE}
            >
              <SiteIcon url={url} />
            </a>
            {names && (
              <span
                aria-hidden
                className={`bg-raised border-subtle text-secondary rounded-chip pointer-events-none absolute left-1/2 z-10 hidden ${above ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} -translate-x-1/2 border px-2 py-0.5 text-xs/[1.4] font-medium whitespace-nowrap group-focus-within:block group-hover:block`}
              >
                {name}
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
