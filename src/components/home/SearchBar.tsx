import { useNavigate } from '@tanstack/react-router';
import { ArrowRight, ChevronDown, CornerDownLeft, ListChecks, type LucideIcon, MessageSquareText, NotebookPen, Plus, Search, X } from 'lucide-react';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { aiList, aiOptions, engineList, searchOptions } from '@/lib/lists';
import { findNotes, noteList } from '@/lib/notes';
import { open as openTasks, taskList } from '@/lib/tasks';
import { openPalette } from '@/lib/palette';
import { askable, queryUrl, readQuery } from '@/lib/search';
import { keysOf, keysText, shortcutStore } from '@/lib/shortcuts';
import { suggest } from '@/lib/suggest';
import { EngineDialog } from '../lists/EngineDialog';
import { KeyCap } from '../ui/controls';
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
  const paletteKeys = keysText(keysOf('palette', shortcutStore.use()));

  const chosen = engines.find((e) => e.id === chosenId);
  const query = readQuery(text, engines, chosen, askOn ? askable(assistants) : undefined);
  const { engine, ask, words } = query;
  const suggestions = useSuggestions(options.suggestions && open && !ask ? engine?.url : undefined, words);
  const own = useOwn(options.mine && open && !ask ? words : '');
  if (!engine) return null;

  const web = ask ? MessageSquareText : Search;
  // Enter still searches the web, so that comes first. Your own things come before anyone else's.
  const rows: Row[] = words
    ? [
        { key: words, text: words, icon: web, source: '', go: () => go(words) },
        ...own,
        ...suggestions.map((text) => ({ key: text, text, icon: web, source: '', go: () => go(text) })),
      ]
    : [];
  const showList = open && rows.length > 0;

  function go(words: string) {
    const url = queryUrl({ ...query, words });
    if (!url) return;
    if (ask ? askInNewTab : options.newTab) window.open(url, '_blank', 'noopener');
    else location.assign(url);
    setOpen(false);
  }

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
          rows[showList ? selected : 0]?.go();
        }}
        className={`bg-surface border-subtle rounded-field shadow-float hover:border-strong flex h-[58px] items-center gap-2 border pr-2 pl-2 transition-[border-color,box-shadow] focus-within:border-accent/60 focus-within:shadow-lift focus-within:ring-4 focus-within:ring-accent-soft ${
          open ? 'border-strong' : ''
        }`}
      >
        <button
          type="button"
          aria-label={`Search with ${ask ? ask.name : engine.name}. Change engine`}
          aria-expanded={open}
          title="Change engine"
          onClick={() => {
            setOpen(!open);
            input.current?.focus();
          }}
          className="bg-inset hover:text-primary text-secondary rounded-field-inner flex h-[42px] shrink-0 cursor-pointer items-center gap-2 pr-2.5 pl-3"
        >
          {ask ? <SiteIcon url={ask.url} /> : <SiteIcon url={engine.url} />}
          <span className="hidden text-[13px] font-semibold sm:inline">{ask ? ask.name : engine.name}</span>
          <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <input
          ref={input}
          role="combobox"
          aria-label="Search"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList ? `${listId}-${selected}` : undefined}
          autoComplete="off"
          value={text}
          placeholder={ask ? `Ask ${ask.name}` : `Search ${engine.name}`}
          onChange={(e) => type(e.target.value)}
          onKeyDown={onKeyDown}
          className="placeholder:text-tertiary min-w-0 flex-1 bg-transparent px-1.5 text-[17px] outline-none"
        />
        {paletteKeys && (
          <button
            type="button"
            title="Search and commands"
            aria-label={`Search and commands, ${paletteKeys}`}
            onClick={() => openPalette(text)}
            className={`hidden shrink-0 cursor-pointer sm:block ${text ? '' : 'mr-2'}`}
          >
            <KeyCap>{paletteKeys}</KeyCap>
          </button>
        )}
        {text && (
          <>
            <button
              type="button"
              aria-label="Clear"
              title="Clear"
              onClick={() => {
                type('');
                input.current?.focus();
              }}
              className="text-tertiary hover:text-primary hover:bg-inset grid size-9 shrink-0 cursor-pointer place-items-center rounded-full"
            >
              <X size={18} />
            </button>
            <button
              type="submit"
              aria-label={ask ? `Ask ${ask.name}` : 'Search'}
              className="bg-accent text-accent-contrast rounded-field-inner animate-pop grid size-[42px] shrink-0 cursor-pointer place-items-center hover:brightness-110"
            >
              <ArrowRight size={19} />
            </button>
          </>
        )}
        {/* Enter searches even without the button, but a form needs a way to submit. */}
        {!text && <button type="submit" tabIndex={-1} aria-hidden className="sr-only" />}
      </form>

      {open && (
        <div
          // Clicks in the panel keep the cursor in the search bar.
          onMouseDown={(e) => e.preventDefault()}
          className="bg-raised border-subtle rounded-field-inner shadow-lift animate-pop absolute inset-x-0 top-full z-20 mt-2 overflow-hidden border"
        >
          {rows.length > 0 && (
            <div role="listbox" id={listId} aria-label="Suggestions" className="flex flex-col gap-0.5 p-2">
              {rows.map((row, i) => (
                <div
                  key={row.key}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === selected}
                  onPointerMove={() => setSelected(i)}
                  onClick={row.go}
                  className={`rounded-control flex h-11 cursor-pointer items-center gap-3 px-2 ${i === selected ? 'bg-inset' : ''}`}
                >
                  <span className={`rounded-tile grid size-7 shrink-0 place-items-center ${i === selected ? 'bg-surface text-primary' : 'bg-inset text-secondary'}`}>
                    <row.icon size={15} />
                  </span>
                  <span className="flex-1 truncate text-[15px]/[1.4]"><Matched text={row.text} words={words} /></span>
                  <span className="text-tertiary shrink-0 text-xs/[1.4] font-medium">{row.source || source}</span>
                  {i === selected && <CornerDownLeft size={14} aria-hidden className="text-tertiary shrink-0" />}
                </div>
              ))}
            </div>
          )}
          <div className={`bg-surface flex flex-wrap items-center gap-1.5 px-3 py-2.5 ${rows.length > 0 ? 'border-subtle border-t' : ''}`}>
            <span className="text-tertiary mr-1 text-xs font-medium">Search with</span>
            {engines.map((e) => {
              const on = !ask && e.id === engine.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  aria-pressed={on}
                  title={e.code ? `${e.name}, or type ${e.code} and a space` : e.name}
                  onClick={() => {
                    setChosenId(e.id);
                    // Drop a typed short code, or it would win over the engine just picked.
                    setText(words);
                    setSelected(0);
                  }}
                  className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-full border pr-3 pl-2 text-[13px] font-medium ${
                    on ? 'bg-primary border-primary text-canvas' : 'border-subtle text-secondary hover:text-primary hover:border-strong'
                  }`}
                >
                  <SiteIcon url={e.url} size={16} />
                  {e.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setAdding(true);
              }}
              className="text-secondary hover:text-primary hover:border-strong border-subtle flex h-8 cursor-pointer items-center gap-1 rounded-full border border-dashed px-3 text-[13px] font-medium"
            >
              <Plus size={14} />
              Add engine
            </button>
          </div>
        </div>
      )}
      {adding && <EngineDialog items={engines} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** The words typed, in their normal weight; what the suggestion adds, in bold. */
function Matched({ text, words }: { text: string; words: string }) {
  const at = words ? text.toLowerCase().indexOf(words.toLowerCase()) : -1;
  if (at !== 0 || text.length === words.length) return <span className="font-medium">{text}</span>;
  return (
    <>
      <span className="text-secondary">{text.slice(0, words.length)}</span>
      <span className="font-semibold">{text.slice(words.length)}</span>
    </>
  );
}

interface Row {
  key: string;
  text: string;
  icon: LucideIcon;
  /** Where it comes from. Empty means the engine in use. */
  source: string;
  go: () => void;
}

const MOST = 3;

/** Notes and open tasks with these words in them. */
function useOwn(words: string): Row[] {
  const { items: notes = [] } = noteList.use();
  const { items: tasks = [] } = taskList.use();
  const navigate = useNavigate();
  if (words.trim().length < 2) return [];
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  return [
    ...findNotes(notes, words).slice(0, MOST).map(({ id, title }) => ({
      key: id, text: title, icon: NotebookPen, source: 'your note', go: () => void navigate({ to: '/notes', search: { note: id } }),
    })),
    ...openTasks(tasks).filter((t) => wanted.every((w) => t.title.toLowerCase().includes(w))).slice(0, MOST).map(({ id, title }) => ({
      key: id, text: title, icon: ListChecks, source: 'your task', go: () => void navigate({ to: '/tasks', search: { task: id } }),
    })),
  ];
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
