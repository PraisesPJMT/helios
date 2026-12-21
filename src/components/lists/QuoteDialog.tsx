import { Quote as QuoteIcon } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { add, remove, replace } from '@/lib/list';
import { newId, type Quote, quoteList } from '@/lib/lists';
import { MAX_QUOTE, parseQuotes } from '@/lib/quotes';
import { showToast } from '@/lib/toast';
import { Button } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

interface Props {
  /** Leave out to add a new one. */
  item?: Quote;
  onRemove?: () => void;
  onClose: () => void;
}

const count = (n: number) => `${n} ${n === 1 ? 'quote' : 'quotes'}`;

export function QuoteDialog({ item, onRemove, onClose }: Props) {
  const [text, setText] = useState(item?.text ?? '');
  const [author, setAuthor] = useState(item?.author ?? '');
  const [error, setError] = useState<string | null>(null);
  const [importError, setImportError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const save = () => {
    if (!text.trim()) {
      setError('Type the quote first.');
      return false;
    }
    const saved: Quote = { id: item?.id ?? newId(), text: text.trim(), author: author.trim() };
    quoteList.update((all) => (item ? replace(all, saved) : add(all, saved)));
  };

  const importFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    const { quotes, tooLong } = parseQuotes(await picked.text());
    if (quotes.length === 0) {
      setImportError(
        `No quotes of up to ${MAX_QUOTE} characters in that file. Your list has not changed. Use a text file with one quote per line, like this: Less, but better. — Dieter Rams`,
      );
      return;
    }
    quoteList.update((all) => add(all, ...quotes));
    const ids = quotes.map((q) => q.id);
    showToast(`${count(quotes.length)} added${tooLong ? `, ${count(tooLong)} too long` : ''}`, () =>
      quoteList.update((all) => remove(all, ...ids)),
    );
    onClose();
  };

  return (
    <Dialog
      title={item ? 'Edit quote' : 'Add a quote'}
      action={item ? 'Save changes' : 'Add quote'}
      width={520}
      icon={
        !item && (
          <span className="bg-inset rounded-tile grid size-12 place-items-center">
            <QuoteIcon size={24} />
          </span>
        )
      }
      extra={!item && <Button look="ghost" onClick={() => file.current?.click()}>Import a list</Button>}
      remove={onRemove && { label: 'Remove quote', onRemove }}
      onSave={save}
      onClose={onClose}
    >
      <Field
        label="Quote"
        help={`${text.length} of ${MAX_QUOTE} characters`}
        error={error}
        value={text}
        maxLength={MAX_QUOTE}
        spellCheck
        autoFocus
        onChange={(value) => {
          setText(value);
          setError(null);
        }}
      />
      <Field label="Who said it" help="Optional" value={author} onChange={setAuthor} />
      <input ref={file} type="file" accept=".txt,.md,.json,text/plain,application/json" hidden onChange={importFile} />
      {importError && <p role="alert" className="text-danger text-[13px]/[1.4] font-medium">{importError}</p>}
    </Dialog>
  );
}
