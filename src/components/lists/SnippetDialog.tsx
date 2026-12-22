import { Braces } from 'lucide-react';
import { useId, useState } from 'react';
import { type Snippet, snippetList } from '@/lib/desk';
import { add, replace } from '@/lib/list';
import { newId } from '@/lib/lists';
import { Dialog } from '../ui/Dialog';
import { Field, inputClass } from '../ui/Field';

interface Props {
  /** Leave out to add a new one. */
  item?: Snippet;
  onRemove?: () => void;
  onClose: () => void;
}

export function SnippetDialog({ item, onRemove, onClose }: Props) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [code, setCode] = useState(item?.code ?? '');
  const [error, setError] = useState<string | null>(null);
  const codeId = useId();

  return (
    <Dialog
      title={item ? 'Edit snippet' : 'Add a snippet'}
      action={item ? 'Save changes' : 'Add snippet'}
      width={560}
      icon={!item && <span className="bg-inset rounded-tile grid size-12 place-items-center"><Braces size={24} /></span>}
      remove={onRemove && { label: 'Remove snippet', onRemove }}
      onSave={() => {
        if (!code.trim()) {
          setError('Type or paste the code first.');
          return false;
        }
        const firstLine = code.trim().split('\n')[0]!.slice(0, 60);
        const saved: Snippet = { id: item?.id ?? newId(), title: title.trim() || firstLine, code: code.replace(/\s+$/, '') };
        snippetList.update((all) => (item ? replace(all, saved) : add(all, saved)));
      }}
      onClose={onClose}
    >
      <Field label="Name" help="Optional. Left empty, the first line is used" value={title} autoFocus={!item} spellCheck onChange={setTitle} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={codeId} className="text-sm/[1.4] font-medium">Code</label>
        <textarea
          id={codeId}
          rows={6}
          spellCheck={false}
          value={code}
          aria-invalid={!!error}
          placeholder="git reset --soft HEAD~1"
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
          className={`${inputClass(!!error)} h-auto py-2.5 font-mono text-[13px]/[1.6]`}
        />
        {error && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{error}</p>}
      </div>
    </Dialog>
  );
}
