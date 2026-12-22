import type { ReactNode } from 'react';
import type { AnalogFace, ClockSettings } from '@/lib/clock';
import { useMedia } from '@/lib/use-media';
import { hourText, pad } from '@/lib/time';

interface FaceProps {
  hour: (children: ReactNode) => ReactNode;
  minute: (children: ReactNode) => ReactNode;
  /** Draws nothing when the second hand is turned off. */
  second: (children: ReactNode) => ReactNode;
  now: Date;
  hour24: boolean;
  /** For faces that show seconds without a hand. */
  showSeconds: boolean;
}

// Every face is drawn in a 220 square around its centre, with hands pointing at 12.
const C = 110;

function Line({ from, to, width, className = 'stroke-primary' }: { from: number; to: number; width: number; className?: string }) {
  return <path d={`M ${C} ${C - from} V ${C - to}`} strokeWidth={width} strokeLinecap="round" className={className} />;
}

function Ticks({ count, skip, ...line }: { count: number; skip: number; from: number; to: number; width: number; className?: string }) {
  return Array.from({ length: count }, (_, i) => i)
    .filter((i) => !skip || i % skip !== 0)
    .map((i) => (
      <g key={i} transform={`rotate(${(i * 360) / count} ${C} ${C})`}>
        <Line {...line} />
      </g>
    ));
}

const Plate = ({ ring = true }: { ring?: boolean }) => (
  <circle cx={C} cy={C} r={ring ? 109.5 : 110} className={`fill-surface ${ring ? 'stroke-strong' : ''}`} />
);
const Hub = ({ r, className = 'fill-accent' }: { r: number; className?: string }) => (
  <circle cx={C} cy={C} r={r} className={className} />
);

function Classic({ hour, minute, second }: FaceProps) {
  return (
    <>
      <Plate />
      <Ticks count={4} skip={0} from={88} to={100} width={2.5} />
      <Ticks count={12} skip={3} from={94} to={100} width={1.5} className="stroke-strong" />
      {hour(<Line from={0} to={52} width={6} />)}
      {minute(<Line from={0} to={78} width={4} />)}
      {second(<Line from={-18} to={84} width={1.5} className="stroke-accent" />)}
      <Hub r={6} />
    </>
  );
}

function Minimal({ hour, minute, second }: FaceProps) {
  return (
    <>
      <Plate ring={false} />
      {hour(<Line from={0} to={54} width={9} />)}
      {minute(<Line from={0} to={84} width={5} className="stroke-accent" />)}
      {second(<Line from={-14} to={90} width={1.5} className="stroke-secondary" />)}
      <Hub r={8} className="fill-primary" />
    </>
  );
}

function Numerals({ hour, minute, second }: FaceProps) {
  const places = [['12', C, 30], ['3', 192, C], ['6', C, 190], ['9', 28, C]] as const;
  return (
    <>
      <Plate />
      {places.map(([n, x, y]) => <Label key={n} x={x} y={y}>{n}</Label>)}
      {hour(<Line from={0} to={48} width={5} />)}
      {minute(<Line from={0} to={70} width={3.5} />)}
      {second(<Line from={-16} to={74} width={1.5} className="stroke-accent" />)}
      <Hub r={5} />
    </>
  );
}

function Station({ hour, minute, second }: FaceProps) {
  return (
    <>
      <Plate />
      <Ticks count={12} skip={0} from={80} to={102} width={6} />
      <Ticks count={60} skip={5} from={96} to={102} width={2} />
      {hour(<Line from={-14} to={56} width={9} />)}
      {minute(<Line from={-14} to={88} width={7} />)}
      {second(
        <>
          <Line from={-22} to={64} width={3} className="stroke-accent" />
          <circle cx={C} cy={C - 64} r="9" className="fill-accent" />
        </>,
      )}
    </>
  );
}

function Orbit({ hour, minute, second }: FaceProps) {
  // The wider circle in the canvas colour leaves a gap in the orbit around each planet.
  const planet = (orbit: number, r: number, className: string) => (
    <>
      <circle cx={C} cy={C - orbit} r={r + 5} className="fill-canvas" />
      <circle cx={C} cy={C - orbit} r={r} className={className} />
    </>
  );
  return (
    <>
      <circle cx={C} cy={C} r="103.25" strokeWidth="1.5" className="stroke-strong" />
      <circle cx={C} cy={C} r="65.25" strokeWidth="1.5" className="stroke-strong" />
      <Hub r={22} />
      {hour(planet(66, 13, 'fill-primary'))}
      {minute(planet(103, 8, 'fill-secondary'))}
      {/* Seconds are a small moon on the inner edge of the hub. */}
      {second(<circle cx={C} cy={C - 30} r="4" className="fill-accent" />)}
    </>
  );
}

function Rings({ now, hour24, showSeconds }: FaceProps) {
  const m = now.getMinutes();
  const ring = (r: number, part: number, className: string) => (
    <>
      <circle cx={C} cy={C} r={r} strokeWidth="14" className="stroke-subtle" />
      <circle
        cx={C}
        cy={C}
        r={r}
        strokeWidth="14"
        pathLength="1"
        strokeDasharray={`${part} 1`}
        transform={`rotate(-90 ${C} ${C})`}
        className={className}
      />
    </>
  );
  return (
    <>
      {ring(101, m / 60, 'stroke-accent')}
      {ring(79, ((now.getHours() % 12) + m / 60) / 12, 'stroke-primary')}
      {/* Seconds fill a thin ring inside the hours, and empty again each minute. */}
      {showSeconds && (
        <circle
          cx={C}
          cy={C}
          r="62"
          strokeWidth="4"
          pathLength="1"
          strokeDasharray={`${now.getSeconds() / 60} 1`}
          transform={`rotate(-90 ${C} ${C})`}
          strokeLinecap="round"
          className="stroke-secondary"
        />
      )}
      <Label x={C} y={C}>{`${hourText(now.getHours(), hour24)}:${pad(m)}`}</Label>
    </>
  );
}

function Label({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className="fill-primary font-display text-[28px] font-medium">
      {children}
    </text>
  );
}

const FACES = { classic: Classic, minimal: Minimal, numerals: Numerals, station: Station, orbit: Orbit, rings: Rings };

interface Props {
  face: AnalogFace;
  now: Date;
  settings: ClockSettings;
  className?: string;
}

export function AnalogClock({ face, now, settings, className }: Props) {
  const stillness = useMedia('(prefers-reduced-motion: reduce)');
  const smooth = settings.smooth && !stillness;
  const s = now.getSeconds() + now.getMilliseconds() / 1000;
  const m = now.getMinutes();
  const h = now.getHours() % 12;

  /**
   * A gliding hand is one long CSS turn, started part of the way round, so nothing has to
   * redraw in between. The key restarts it at the right place whenever `now` changes.
   */
  const hand = (turn: number, period: number) => (children: ReactNode) => (
    <g
      key={smooth ? `${period}-${now.getTime()}` : period}
      style={{
        transformOrigin: `${C}px ${C}px`,
        ...(smooth
          ? { animation: `turn ${period}s linear infinite`, animationDelay: `${-turn * period}s` }
          : { transform: `rotate(${turn * 360}deg)` }),
      }}
    >
      {children}
    </g>
  );

  const extra = smooth ? s : 0;
  const Face = FACES[face];
  return (
    <svg viewBox="0 0 220 220" fill="none" className={className} aria-hidden="true">
      <Face
        now={now}
        hour24={settings.hour24}
        showSeconds={settings.secondHand}
        hour={hand((h * 3600 + m * 60 + extra) / 43_200, 43_200)}
        minute={hand((m * 60 + extra) / 3600, 3600)}
        second={settings.secondHand ? hand((smooth ? s : Math.floor(s)) / 60, 60) : () => null}
      />
    </svg>
  );
}
