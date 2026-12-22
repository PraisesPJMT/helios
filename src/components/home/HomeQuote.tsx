import { useEffect, useState } from 'react';
import { onNextQuote } from '@/lib/commands';
import { quoteList } from '@/lib/lists';
import { BUILT_IN, quoteAt, quoteOptions, quoteStep } from '@/lib/quotes';
import { createStore } from '@/lib/store';
import { useNow } from '@/lib/use-now';

const tabs = createStore('helios:tabs', { opened: 0 });
let opened: number | undefined;
/** Counts this tab once, however often Home is shown in it. */
const countTab = () => {
  if (opened === undefined) {
    opened = tabs.get().opened;
    tabs.set({ opened: opened + 1 });
  }
  return opened;
};

/** `align` follows the corner it sits in. */
export function HomeQuote({ align = 'right' }: { align?: 'left' | 'right' }) {
  const { onHome, builtIn, shuffle, every } = quoteOptions.use();
  const { items } = quoteList.use();
  const now = useNow();
  const [tab] = useState(countTab);
  const [skipped, setSkipped] = useState(0);
  useEffect(() => onNextQuote(() => setSkipped((n) => n + 1)), []);
  if (!onHome || !items) return null;

  const quote = quoteAt(builtIn ? [...items, ...BUILT_IN] : items, quoteStep(every, now, tab) + skipped, shuffle);
  if (!quote) return null;
  const next = () => setSkipped((n) => n + 1);
  return (
    <button
      type="button"
      title="Next quote"
      onPointerEnter={(e) => e.pointerType === 'mouse' && next()}
      onClick={next}
      className={`flex cursor-pointer flex-col gap-1 ${align === 'right' ? 'items-end text-right' : 'items-start text-left'}`}
    >
      <span className="text-[17px]/[1.45] text-balance">“{quote.text}”</span>
      {quote.author && <span className="text-secondary text-[13px]/[1.4] font-medium">{quote.author}</span>}
    </button>
  );
}
