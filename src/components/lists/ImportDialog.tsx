import { useState } from 'react';
import type { Found } from '@/lib/browser-bookmarks';
import { add, remove } from '@/lib/list';
import { bookmarkList, newId } from '@/lib/lists';
import { shortUrl } from '@/lib/links';
import { showToast } from '@/lib/toast';
import { Chip } from '../ui/controls';
import { Dialog } from '../ui/Dialog';

/** Choose which of the browser's bookmarks to bring in. */
export function ImportDialog({ found, onClose }: { found: Found[]; onClose: () => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState(false);
  const all = picked.size === found.length;
  const label = picked.size === 1 ? '1 bookmark' : `${picked.size || ''} bookmarks`.trim();

  const pick = (next: Set<string>) => {
    setPicked(next);
    setError(false);
  };
  const toggle = (url: string) => {
    const next = new Set(picked);
    if (!next.delete(url)) next.add(url);
    pick(next);
  };
  const save = () => {
    if (picked.size === 0) {
      setError(true);
      return false;
    }
    const added = found.filter((f) => picked.has(f.url)).map(({ name, url }) => ({ id: newId(), name, url }));
    const ids = added.map((b) => b.id);
    bookmarkList.update((list) => add(list, ...added));
    showToast(`${label} added`, () => bookmarkList.update((list) => remove(list, ...ids)));
  };

  return (
    <Dialog
      title="Import from browser"
      detail="Pick the ones you open often. Your browser’s own bookmarks do not change."
      action={`Add ${label}`}
      width={520}
      onSave={save}
      onClose={onClose}
    >
      <div className="flex items-center justify-between">
        <span className="text-tertiary text-[13px]/[1.4] font-medium">{found.length} not in Helios yet</span>
        <Chip selected={all} onClick={() => pick(new Set(all ? [] : found.map((f) => f.url)))}>Select all</Chip>
      </div>
      <ul className="border-subtle rounded-control bg-surface max-h-[320px] overflow-y-auto border p-1.5">
        {found.map(({ name, url, folder }) => (
          <li key={url}>
            <label className="rounded-chip has-checked:bg-accent-soft flex cursor-pointer items-center gap-3 px-2.5 py-2">
              <input type="checkbox" checked={picked.has(url)} onChange={() => toggle(url)} className="accent-accent size-4 shrink-0" />
              <span className="flex min-w-0 flex-col gap-px">
                <span className="truncate text-sm/[1.4] font-medium">{name}</span>
                <span className="text-tertiary truncate font-mono text-xs/[1.4]">
                  {shortUrl(url)}
                  {folder && ` · ${folder}`}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">Pick at least one bookmark, or press Cancel.</p>}
    </Dialog>
  );
}
