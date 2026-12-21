interface Props {
  progress: number;
  start: string;
  end: string;
}

// Half an ellipse, drawn left to right.
const CX = 500;
const RX = 400;
const BASE = 330;
const RY = 290;
const PATH = `M ${CX - RX} ${BASE} A ${RX} ${RY} 0 0 1 ${CX + RX} ${BASE}`;

export function DayArc({ progress, start, end }: Props) {
  const angle = Math.PI * (1 - progress);
  const x = CX + RX * Math.cos(angle);
  const y = BASE - RY * Math.sin(angle);
  return (
    <svg viewBox="0 0 1000 370" className="w-full" aria-hidden="true">
      <path d={PATH} fill="none" className="stroke-strong" strokeWidth="1.5" strokeDasharray="4 7" />
      <path
        d={`M ${CX - RX} ${BASE} A ${RX} ${RY} 0 0 1 ${x} ${y}`}
        fill="none"
        className="stroke-accent"
        strokeWidth="2.5"
      />
      <line x1="0" x2="1000" y1={BASE} y2={BASE} className="stroke-strong" />
      <circle cx={x} cy={y} r="42" className="fill-accent-soft" />
      <circle cx={x} cy={y} r="17" className="fill-accent" />
      <g className="fill-tertiary font-mono text-[13px]" textAnchor="middle">
        <text x={CX - RX} y="356">{start}</text>
        <text x={CX + RX} y="356">{end}</text>
      </g>
    </svg>
  );
}
