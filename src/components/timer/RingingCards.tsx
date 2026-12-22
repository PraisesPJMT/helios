import { useMatchRoute } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { meetingName, type Ringing, ringingList } from '@/lib/alarms';
import { clockStore } from '@/lib/clock';
import { remove, replace } from '@/lib/list';
import { formatMinutes } from '@/lib/time';
import { timerOptions } from '@/lib/timer';
import { Button } from '../ui/controls';

/** Stops the sound and takes the browser's own message away. Neither is there without the extension. */
const hush = async (id: string) => {
  await browser.runtime.sendMessage({ type: 'quiet' }).catch(() => {});
  await browser.notifications?.clear(id);
};

/** Meeting links already copied in this tab, so each is copied once. */
const copiedLinks = new Set<string>();

/**
 * A ringing meeting puts its link on the clipboard, ready to paste. The browser only allows that
 * while the page is in front; otherwise the card just offers Join.
 */
function useCopiedLink(items: Ringing[]) {
  const [copied, setCopied] = useState<Set<string>>(new Set());
  useEffect(() => {
    for (const item of items) {
      if (!item.link || item.until !== undefined || copiedLinks.has(item.id + item.at)) continue;
      copiedLinks.add(item.id + item.at);
      void navigator.clipboard
        ?.writeText(item.link)
        .then(() => setCopied((was) => new Set(was).add(item.id)))
        .catch(() => {});
    }
  }, [items]);
  return copied;
}

/** What is ringing now, or snoozed. */
export function RingingCards() {
  const { items = [] } = ringingList.use();
  const copied = useCopiedLink(items);
  const { snooze } = timerOptions.use();
  const { hour24 } = clockStore.use();

  const stop = (item: Ringing) => {
    void hush(item.id).catch(() => {});
    ringingList.update((all) => remove(all, item.id));
  };
  const later = (item: Ringing) => {
    void hush(item.id).catch(() => {});
    ringingList.update((all) => replace(all, { ...item, until: Date.now() + snooze * 60_000 }));
  };

  return items.map((item) => {
    const until = item.until === undefined ? undefined : new Date(item.until);
    return (
      <section
        key={item.id}
        role="alert"
        className={`bg-raised rounded-card p-card animate-pop flex flex-col gap-2.5 border ${until ? 'border-subtle' : 'border-accent shadow-xl'}`}
      >
        <div className="flex items-center gap-3">
          <Bell size={24} className={`shrink-0 ${until ? 'text-secondary' : 'text-accent'}`} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-base/[1.35] font-semibold">{item.title}</span>
            <span className="text-secondary text-[13px]/[1.4] font-medium">
              {until
                ? `Snoozed until ${formatMinutes(until.getHours() * 60 + until.getMinutes(), hour24)}`
                : item.link && copied.has(item.id)
                  ? `${meetingName(item.link)} link copied to clipboard`
                  : item.message}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {until ? (
            <Button onClick={() => stop(item)}>Turn off</Button>
          ) : (
            item.link ? (
              <>
                <Button
                  look="primary"
                  onClick={() => {
                    open(item.link, '_blank', 'noopener');
                    stop(item);
                  }}
                >
                  Join
                </Button>
                <Button onClick={() => later(item)}>Snooze {snooze} min</Button>
                <Button look="ghost" onClick={() => stop(item)}>Dismiss</Button>
              </>
            ) : (
              <>
                <Button look="primary" onClick={() => stop(item)}>Dismiss</Button>
                <Button onClick={() => later(item)}>Snooze {snooze} min</Button>
              </>
            )
          )}
        </div>
      </section>
    );
  });
}

/** The same cards on top of any other page, only while something rings. */
export function RingingOverlay() {
  const { items = [] } = ringingList.use();
  const onTimer = useMatchRoute()({ to: '/timer' });
  if (onTimer || !items.some((i) => i.until === undefined)) return null;
  return (
    <div className="fixed top-6 right-6 z-30 flex w-[420px] max-w-[calc(100vw-48px)] flex-col gap-3">
      <RingingCards />
    </div>
  );
}
