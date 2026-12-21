import type { ReactNode } from 'react';

export function EventRow({ title, time, action }: { title: string; time: string; action?: ReactNode }) {
  return (
    <li className="py-row flex items-center gap-2.5">
      <i className="bg-accent h-8 w-[3px] shrink-0 rounded-[2px]" />
      <span className="flex min-w-0 flex-1 flex-col gap-px font-medium">
        <span className="truncate text-sm/[1.4]" title={title}>{title}</span>
        <span className="text-tertiary text-[13px]/[1.4]">{time}</span>
      </span>
      {action}
    </li>
  );
}
