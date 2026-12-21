const TICKS = Array.from({ length: 60 }, (_, i) => i);

/** Sixty marks around a time. The lit ones, from the top, are the part that is left. */
export function Dial({ time, detail, part }: { time: string; detail: string; part: number }) {
  const lit = Math.ceil(part * 60 - 0.001);
  return (
    <div className="relative grid size-[380px] max-w-full place-items-center">
      <svg aria-hidden viewBox="0 0 380 380" className="absolute inset-0 size-full">
        {TICKS.map((i) => (
          <line
            key={i}
            x1={190}
            x2={190}
            y1={i % 5 === 0 ? 4 : 5}
            y2={i % 5 === 0 ? 24 : 19}
            transform={`rotate(${i * 6} 190 190)`}
            strokeLinecap="round"
            className={i < lit ? 'stroke-accent' : 'stroke-strong'}
            strokeWidth={i < lit ? 4 : 2.5}
          />
        ))}
      </svg>
      <div role="timer" className="relative flex flex-col items-center gap-2">
        <span className={`font-display leading-none font-light tabular-nums ${time.length > 5 ? 'text-[60px]' : 'text-[72px]'}`}>{time}</span>
        <span className="text-secondary text-[15px]/[1.45]">{detail}</span>
      </div>
    </div>
  );
}
