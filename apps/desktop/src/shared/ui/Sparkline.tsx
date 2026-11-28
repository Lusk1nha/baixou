import type { Money } from '@/domain';

type SparklineProps = {
  points: (Money | null)[];
  trend: 'down' | 'up' | 'flat';
  width?: number;
  height?: number;
  /** Fill the parent's width and keep the aspect ratio. */
  fluid?: boolean;
};

const strokeByTrend = {
  down: 'stroke-price-down',
  up: 'stroke-price-up',
  flat: 'stroke-muted-foreground',
} as const;

const fillByTrend = {
  down: 'fill-price-down',
  up: 'fill-price-up',
  flat: 'fill-muted-foreground',
} as const;

/** 30-day price line. Days without a reading break the line instead of being interpolated. */
export function Sparkline({
  points,
  trend,
  fluid,
  width = fluid ? 280 : 112,
  height = fluid ? 64 : 36,
}: SparklineProps) {
  const values = points.filter((p): p is Money => p !== null);
  if (values.length < 2) return <div style={fluid ? { height } : { width, height }} aria-hidden />;

  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const pad = 4;
  const x = (i: number) => pad + (i * (width - pad * 2)) / Math.max(points.length - 1, 1);
  const y = (v: Money) => height - pad - ((v - min) / range) * (height - pad * 2);

  let d = '';
  let drawing = false;
  points.forEach((p, i) => {
    if (p === null) {
      drawing = false;
      return;
    }
    d += `${drawing ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`;
    drawing = true;
  });

  const lastIndex = points.findLastIndex((p) => p !== null);
  const last = points[lastIndex];

  return (
    <svg
      {...(fluid ? { className: 'h-auto w-full' } : { width, height })}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
    >
      <path
        d={d}
        fill="none"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={strokeByTrend[trend]}
      />
      {last != null ? (
        <circle
          cx={x(lastIndex)}
          cy={y(last)}
          r={3}
          strokeWidth={2}
          className={`${fillByTrend[trend]} stroke-card`}
        />
      ) : null}
    </svg>
  );
}
