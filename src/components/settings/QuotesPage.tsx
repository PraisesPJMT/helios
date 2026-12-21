import { Quote } from 'lucide-react';
import { quoteList } from '@/lib/lists';
import { BUILT_IN, CHANGE_EVERY, type ChangeEvery, quoteOptions } from '@/lib/quotes';
import { QuoteDialog } from '../lists/QuoteDialog';
import { Chip, SettingRow } from '../ui/controls';
import { ListPage, Note } from './ListPage';

export function QuotesPage() {
  const options = quoteOptions.use();
  const { set } = quoteOptions;
  return (
    <ListPage
      title="Quotes"
      add="Add quote"
      list={quoteList}
      row={({ text, author }) => ({ name: 'Quote', title: text, detail: author, mark: <Quote size={22} className="shrink-0" /> })}
      empty={{
        icon: Quote,
        title: 'No quotes of your own yet',
        detail: 'Add a line you like to come back to.',
        action: 'Add your first quote',
      }}
      dialog={({ items: _, ...props }) => <QuoteDialog {...props} />}
      note={
        <>
          <Note>
            {options.builtIn
              ? `${BUILT_IN.length} built-in quotes are mixed in. Turn them off to use only yours.`
              : 'Only your own quotes are shown.'}
          </Note>
          <SettingRow
            title="Built-in quotes"
            detail={`${BUILT_IN.length} on software and craft`}
            checked={options.builtIn}
            onChange={(builtIn) => set({ builtIn })}
          />
        </>
      }
      options={
        <>
          <SettingRow title="Show on Home" detail="Top right" checked={options.onHome} onChange={(onHome) => set({ onHome })} />
          <SettingRow title="Shuffle" detail="Off follows the list order" checked={options.shuffle} onChange={(shuffle) => set({ shuffle })} />
          <h3 className="text-base/[1.35] font-semibold">Change every</h3>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(CHANGE_EVERY) as ChangeEvery[]).map((every) => (
              <Chip key={every} selected={options.every === every} onClick={() => set({ every })}>{CHANGE_EVERY[every]}</Chip>
            ))}
          </div>
          <p className="text-tertiary text-[13px]/[1.4] font-medium">Hover the quote on Home for the next one.</p>
        </>
      }
    />
  );
}
