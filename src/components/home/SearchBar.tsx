import { ChevronDown, Search, Sparkles } from 'lucide-react';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { aiList, aiOptions, engineList, searchOptions } from '@/lib/lists';
import { askable, queryUrl, readQuery } from '@/lib/search';
import { suggest } from '@/lib/suggest';
import { EngineDialog } from '../lists/EngineDialog';
import { Chip } from '../ui/controls';
import { SiteIcon } from '../ui/SiteIcon';

export function SearchBar() {
  const { items: engines = [] } = engineList.use();
  const { items: assistants = [] } = aiList.use();
  const { ask: askOn, newTab: askInNewTab } = aiOptions.use();
  const options = searchOptions.use();

  const [text, setText] = useState('');
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const chosen = engines.find((e) => e.id === chosenId);
  const query = readQuery(text, engines, chosen, askOn ? askable(assistants) : undefined);
  const { engine, ask, words } = query;
  const suggestions = useSuggestions(options.suggestions && open && !ask ? engine?.url : undefined, words);
  if (!engine) return null;

  const rows = words ? [words, ...suggestions] : [];
  const showList = open && rows.length > 0;

  const go = (row: string) => {
    const url = queryUrl({ ...query, words: row });
    if (!url) return;
    if (ask ? askInNewTab : options.newTab) window.open(url, '_blank', 'noopener');
    else location.assign(url);
    setOpen(false);
  };

  const type = (value: string) => {
    setText(value);
    setSelected(0);
    setOpen(true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (showList) setSelected((selected + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
      setOpen(true);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const source = ask ? `Ask ${ask.name}` : engine.name;
  return (
    <div
      className="relative mx-auto w-full max-w-[680px]"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(rows[showList ? selected : 0] ?? '');
        }}
        className="bg-surface border-strong rounded-card focus-within:border-accent focus-within:inset-ring-accent flex h-[60px] items-center gap-3 border pr-2.5 pl-[18px] focus-within:inset-ring"
      >
        <button
          type="button"
          aria-label={`Search with ${engine.name}. Change engine`}
          aria-expanded={open}
          title="Change engine"
          onClick={() => {
            setOpen(!open);
            input.current?.focus();
          }}
          className="text-secondary rounded-chip flex shrink-0 cursor-pointer items-center gap-1.5"
        >
          {ask ? <SiteIcon url={ask.url} /> : <SiteIcon url={engine.url} />}
          <ChevronDown size={16} />
        </button>
        <span aria-hidden className="bg-subtle h-6 w-px shrink-0" />
        <input
          ref={input}
          role="combobox"
          aria-label="Search"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList ? `${listId}-${selected}` : undefined}
          autoComplete="off"
          value={text}
          placeholder={`Search with ${engine.name}`}
          onChange={(e) => type(e.target.value)}
          onKeyDown={onKeyDown}
          className="placeholder:text-tertiary min-w-0 flex-1 bg-transparent text-[17px] outline-none"
        />
        <button
          type="submit"
          aria-label="Search"
          className="bg-accent text-accent-contrast rounded-control grid size-10 shrink-0 cursor-pointer place-items-center"
        >
          <Search size={18} />
        </button>
      </form>

      {open && (
        <div
          // Clicks in the panel keep the cursor in the search bar.
          onMouseDown={(e) => e.preventDefault()}
          className="bg-raised border-strong rounded-card absolute inset-x-0 top-full z-20 mt-2.5 flex flex-col gap-0.5 border px-3 py-3.5 shadow-xl"
        >
          <div className="flex flex-wrap gap-2 px-1.5 pb-2">
            {engines.map((e) => (
              <Chip
                key={e.id}
                selected={!ask && e.id === engine.id}
                onClick={() => {
                  setChosenId(e.id);
                  // Drop a typed short code, or it would win over the engine just picked.
                  setText(words);
                  setSelected(0);
                }}
              >
                {e.name}
              </Chip>
            ))}
            <Chip selected={false} aria-pressed={undefined} onClick={() => { setOpen(false); setAdding(true); }}>Add engine</Chip>
          </div>
          <div role="listbox" id={listId} aria-label="Suggestions">
            {rows.map((row, i) => (
              <div
                key={row}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === selected}
                onPointerMove={() => setSelected(i)}
                onClick={() => go(row)}
                className={`rounded-control flex h-[38px] cursor-pointer items-center gap-3 px-2.5 ${i === selected ? 'bg-accent-soft' : ''}`}
              >
                {ask
                  ? <Sparkles size={18} className="text-accent shrink-0" />
                  : <Search size={18} className={`shrink-0 ${i === selected ? 'text-accent' : 'text-secondary'}`} />}
                <span className="flex-1 truncate text-sm/[1.4] font-medium">{row}</span>
                <span className="text-tertiary shrink-0 font-mono text-xs/[1.4]">{source}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {adding && <EngineDialog items={engines} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** Asks shortly after typing stops, and drops answers to older words. */
function useSuggestions(engineUrl: string | undefined, words: string): string[] {
  const [answer, setAnswer] = useState<{ key: string; found: string[] }>({ key: '', found: [] });
  const key = `${engineUrl} ${words}`;
  useEffect(() => {
    if (!engineUrl || !words) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      const found = await suggest(engineUrl, words, request.signal);
      if (!request.signal.aborted) setAnswer({ key: `${engineUrl} ${words}`, found });
    }, 120);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [engineUrl, words]);
  return answer.key === key ? answer.found : [];
}
