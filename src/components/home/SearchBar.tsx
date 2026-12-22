import { useNavigate } from '@tanstack/react-router';
import { ChevronDown, ListChecks, type LucideIcon, NotebookPen, Search, MessageSquareText } from 'lucide-react';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { aiList, aiOptions, engineList, searchOptions } from '@/lib/lists';
import { findNotes, noteList } from '@/lib/notes';
import { open as openTasks, taskList } from '@/lib/tasks';
import { openPalette } from '@/lib/palette';
import { askable, queryUrl, readQuery } from '@/lib/search';
import { keysOf, keysText, shortcutStore } from '@/lib/shortcuts';
import { suggest } from '@/lib/suggest';
import { EngineDialog } from '../lists/EngineDialog';
import { Chip, KeyCap } from '../ui/controls';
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
        {paletteKeys && (
          <button
            type="button"
            title="Search and commands"
            aria-label={`Search and commands, ${paletteKeys}`}
            onClick={() => openPalette(text)}
            className="hidden shrink-0 cursor-pointer sm:block"
          >
            <KeyCap>{paletteKeys}</KeyCap>
          </button>
        )}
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
          className="bg-raised border-strong rounded-card animate-pop absolute inset-x-0 top-full z-20 mt-2.5 flex flex-col gap-0.5 border px-3 py-3.5 shadow-xl"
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
                key={row.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === selected}
                onPointerMove={() => setSelected(i)}
                onClick={row.go}
                className={`rounded-control flex h-[38px] cursor-pointer items-center gap-3 px-2.5 ${i === selected ? 'bg-inset' : ''}`}
              >
                <row.icon size={18} className={`shrink-0 ${i === selected ? 'text-primary' : 'text-secondary'}`} />
                <span className="flex-1 truncate text-sm/[1.4] font-medium">{row.text}</span>
                <span className="text-tertiary shrink-0 font-mono text-xs/[1.4]">{row.source || source}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {adding && <EngineDialog items={engines} onClose={() => setAdding(false)} />}
    </div>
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
