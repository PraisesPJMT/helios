import { Video } from 'lucide-react';
import type { ReactNode } from 'react';
import { meetingName } from '@/lib/alarms';
import { canJoin, type Occurrence } from '@/lib/calendar';

/**
 * One event in a list. With a meeting link it offers Join from a little before it starts until it
 * ends, and a quiet link to the meeting the rest of the time.
 */
export function EventRow({ title, time, action, event, now }: { title: string; time: string; action?: ReactNode; event?: Occurrence; now?: number }) {
  const link = event?.link;
  return (
    <li className="py-row flex items-center gap-2.5">
      <i className="bg-accent h-8 w-[3px] shrink-0 rounded-[2px]" />
      <span className="flex min-w-0 flex-1 flex-col gap-px font-medium">
        <span className="truncate text-sm/[1.4]" title={title}>{title}</span>
        <span className="text-tertiary text-[13px]/[1.4]">{time}</span>
      </span>
      {link &&
        (canJoin(event, now ?? Date.now()) ? (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-control bg-primary text-canvas hover:bg-primary/90 inline-flex h-8 shrink-0 items-center gap-1.5 px-3 text-[13px] font-semibold"
          >
            <Video size={15} aria-hidden />
            Join<span className="sr-only"> {title} on {meetingName(link)}</span>
          </a>
        ) : (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            title={`Open the ${meetingName(link)} link`}
            className="rounded-tile text-secondary hover:text-primary grid size-[34px] shrink-0 place-items-center"
          >
            <Video size={18} aria-hidden />
            <span className="sr-only">Open the {meetingName(link)} link for {title}</span>
          </a>
        ))}
      {action}
    </li>
  );
}
