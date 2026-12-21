import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { Item } from '@/lib/list';
import type { List } from '@/lib/list-store';
import { removeWithUndo } from '@/lib/lists';
import { Button, Card } from '../ui/controls';
import { ListManager, type Row, StorageProblem } from '../ui/ListManager';
import { SettingsPage } from './SettingsShell';

interface Props<T extends Item> {
  title: string;
  /** The button that adds one, such as "Add bookmark". */
  add: string;
  list: List<T>;
  row: (item: T, index: number) => Row;
  empty: { icon: LucideIcon; title: string; detail: string; action: string };
  dialog: (props: { item?: T; items: T[]; onRemove?: () => void; onClose: () => void }) => ReactNode;
  /** Shown above the list. */
  before?: ReactNode;
  /** Replaces plain removal, for items that own other things. */
  onRemove?: (items: T[], item: T) => void;
  /** Shown under the list. */
  note?: ReactNode;
  options: ReactNode;
}

/** A settings page for one managed list, with its options beside it. */
export function ListPage<T extends Item>({ title, add, list, row, empty, dialog, before, onRemove, note, options }: Props<T>) {
  const { items, failed } = list.use();
  const [editing, setEditing] = useState<T | 'new' | null>(null);
  const item = editing === 'new' || !editing ? undefined : editing;
  const { icon: Icon } = empty;

  return (
    <SettingsPage title={title} action={<Button look="primary" onClick={() => setEditing('new')}>{add}</Button>}>
      {failed && <StorageProblem onRetry={list.retry} />}
      {before}
      <div className="grid items-start gap-5 min-[1200px]:grid-cols-[minmax(0,1fr)_330px]">
        <div className="flex min-w-0 flex-col gap-3">
          {items?.length === 0 && (
            <div className="bg-surface border-strong rounded-card flex flex-col items-center gap-3.5 border px-10 py-[72px] text-center">
              <Icon size={34} className="text-tertiary" />
              <h2 className="font-display text-[28px]/[1.2] font-medium tracking-[-0.01em]">{empty.title}</h2>
              <p className="text-secondary text-[15px]/[1.45]">{empty.detail}</p>
              <Button look="primary" onClick={() => setEditing('new')}>{empty.action}</Button>
            </div>
          )}
          {items && items.length > 0 && <ListManager list={list} items={items} row={row} onEdit={setEditing} onRemove={onRemove} />}
          {note}
        </div>
        <Card title="Options">{options}</Card>
      </div>
      {editing &&
        items &&
        dialog({
          item,
          items,
          onRemove: item && (() => (onRemove ? onRemove(items, item) : removeWithUndo(list, items, item, row(item, 0).name))),
          onClose: () => setEditing(null),
        })}
    </SettingsPage>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-tertiary text-[15px]/[1.45]">{children}</p>;
}
