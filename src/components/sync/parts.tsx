import { CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { BRANDS } from '@/lib/brands';

export const GitHubMark = ({ size }: { size: number }) => (
  <span aria-hidden className="block shrink-0 [&>svg]:size-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: BRANDS.github! }} />
);

/** The square with an icon at the top of a dialog. */
export const IconTile = ({ children }: { children: ReactNode }) => (
  <span className="bg-inset rounded-tile grid size-12 shrink-0 place-items-center">{children}</span>
);

export function Problem({ children }: { children: ReactNode }) {
  return <p role="alert" className="bg-surface border-danger rounded-control border px-4 py-3 text-sm/[1.4] font-medium">{children}</p>;
}

interface ChoiceProps {
  name: string;
  icon: ReactNode;
  title: string;
  detail: string;
  checked: boolean;
  onChoose: () => void;
}

/** One of a few large options, of which one is chosen. */
export function Choice({ name, icon, title, detail, checked, onChoose }: ChoiceProps) {
  return (
    <label className={`rounded-control has-focus-visible:outline-accent flex cursor-pointer items-center gap-3.5 border px-4 py-3.5 font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${checked ? 'bg-accent-soft border-accent' : 'bg-surface border-strong'}`}>
      <input type="radio" name={name} checked={checked} onChange={onChoose} className="sr-only" />
      <span className={checked ? 'text-accent' : 'text-secondary'}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm/[1.4]">{title}</span>
        <span className="text-secondary text-[13px]/[1.4]">{detail}</span>
      </span>
      {checked && <CircleCheck size={18} className="text-accent shrink-0" />}
    </label>
  );
}
