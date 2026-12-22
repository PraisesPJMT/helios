import type { ArcStyle } from '@/lib/clock';
import { type ArcMark, hourMarks, sunPath, sunPoint } from '@/lib/day-arc';

interface Props {
  style: ArcStyle;
  /** From 0 to 1, or null to draw the arc without a sun or moon on it. */
  progress: number | null;
  sunUp: boolean;
  /** The current day or night, in minutes. */
  start: number;
  length: number;
  /** Left out when the times are turned off. */
  labels?: { sunrise: string; sunset: string };
  events?: ArcMark[];
}

export function DayArc({ style, progress, sunUp, start, length, labels, events = [] }: Props) {
  const now = progress ?? 0;
  const sun = sunPoint(style, now, sunUp);
  const elapsed = progress !== null && sunPath(style, 0, now, sunUp);
  const remaining = sunPath(style, now, 1, sunUp);
  const discR = style === 'line' ? 9 : 14;
  // These two also show the half that is not happening now.
  const wholeDay = style === 'wave' || style === 'loop';

  return (
    <svg viewBox="0 0 1000 360" fill="none" strokeLinecap="round" className="w-full overflow-visible" aria-hidden="true">
      {wholeDay && <path d={sunPath(style, 0, 1, !sunUp)} strokeWidth="1.5" className="stroke-strong" />}

      {style === 'hours' ? (
        hourMarks(start, length).map((m) => (
          <path
            key={m.time}
            d={`M ${m.from.x} ${m.from.y} L ${m.to.x} ${m.to.y}`}
            strokeWidth="2.5"
            className={progress !== null && m.progress <= progress ? 'stroke-accent' : 'stroke-strong'}
          />
        ))
      ) : style === 'band' || style === 'line' ? (
        <g strokeWidth={style === 'band' ? 14 : 6}>
          <path d={remaining} className="stroke-inset" />
          {elapsed && <path d={elapsed} className="stroke-accent" />}
        </g>
      ) : (
        <>
          <path d={remaining} strokeWidth="1.5" strokeDasharray={style === 'arc' ? '2 7' : '4 7'} className="stroke-strong" />
          {elapsed && <path d={elapsed} strokeWidth="2.5" className="stroke-accent" />}
        </>
      )}

      {style === 'wave' ? (
        <path d="M 0 185 H 290 M 710 185 H 1000" className="stroke-strong" />
      ) : (
        style !== 'loop' && style !== 'line' && <path d="M 0 330 H 1000" className="stroke-strong" />
      )}

      {events.map(({ x, y, text, label }, i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="4" strokeWidth="2" className="fill-canvas stroke-secondary" />
          {label && (
            <text x={label.x} y={label.y} textAnchor={label.anchor} className="fill-secondary text-[13px] font-medium whitespace-pre">
              {text}
            </text>
          )}
        </g>
      ))}

      {progress !== null && (
        <>
          {/* A plain disc, cut out of the line by a ring of the page's colour. */}
          <circle cx={sun.x} cy={sun.y} r={discR} strokeWidth={5} className="fill-accent stroke-canvas" />
        </>
      )}

      {labels && (
        <g className="fill-tertiary font-mono text-[12px]">
          {style === 'wave' ? (
            <>
              <text x="234" y="175" textAnchor="end">{labels.sunrise}</text>
              <text x="766" y="175">{labels.sunset}</text>
            </>
          ) : style === 'loop' ? (
            <>
              <text x="98" y="189">{labels.sunrise}</text>
              <text x="902" y="189" textAnchor="end">{labels.sunset}</text>
            </>
          ) : (
            <g textAnchor="middle">
              <text x="100" y="353">{sunUp ? labels.sunrise : labels.sunset}</text>
              <text x="900" y="353">{sunUp ? labels.sunset : labels.sunrise}</text>
            </g>
          )}
        </g>
      )}
    </svg>
  );
}
