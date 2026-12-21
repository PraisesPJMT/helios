import { Check } from 'lucide-react';

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    // The room around it makes it easier to hit.
    <label className="-m-2 grid shrink-0 cursor-pointer p-2">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer border-strong checked:bg-accent checked:border-accent col-start-1 row-start-1 size-5 cursor-pointer appearance-none rounded-[6px] border"
      />
      <Check size={14} className="text-accent-contrast pointer-events-none col-start-1 row-start-1 hidden place-self-center peer-checked:block" />
    </label>
  );
}
