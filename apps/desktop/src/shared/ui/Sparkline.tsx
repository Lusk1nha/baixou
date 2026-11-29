import { motion } from 'motion/react';
import { useId } from 'react';

import type { Money } from '@/domain';

import { ease } from './ease';

type SparklineProps = {
  points: (Money | null)[];
  trend: 'down' | 'up' | 'flat';
  width?: number;
  height?: number;
  /** Fill the parent's width and keep the aspect ratio. */
  fluid?: boolean;
};

const textByTrend = {
  down: 'text-price-down',
  up: 'text-price-up',
  flat: 'text-muted-foreground',
} as const;

type Pt = { x: number; y: number };

/** 30-day price line. Days without a reading break the line instead of being interpolated. */
export function Sparkline({
  points,
  trend,
  fluid,
  width = fluid ? 280 : 112,
  height = fluid ? 64 : 36,
}: SparklineProps) {
  const gradient = useId();
  const values = points.filter((p): p is Money => p !== null);
  if (values.length < 2) return <div style={fluid ? { height } : { width, height }} aria-hidden />;

  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const pad = 4;
  const x = (i: number) => pad + (i * (width - pad * 2)) / Math.max(points.length - 1, 1);
  const y = (v: Money) => height - pad - ((v - min) / range) * (height - pad * 2);

  const segments: Pt[][] = [];
  let open = false;
  points.forEach((p, i) => {
    if (p === null) {
      open = false;
      return;
    }
    if (!open) segments.push([]);
    segments[segments.length - 1]?.push({ x: x(i), y: y(p) });
    open = true;
  });

  const line = (seg: Pt[]) =>
    seg.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  const area = (seg: Pt[]) => {
    const first = seg[0];
    const last = seg[seg.length - 1];
    return first && last
      ? `${line(seg)}L${last.x.toFixed(1)} ${height}L${first.x.toFixed(1)} ${height}Z`
      : '';
  };

  const lastIndex = points.findLastIndex((p) => p !== null);
  const last = points[lastIndex];

  return (
    <svg
      {...(fluid
        ? { className: `h-auto w-full ${textByTrend[trend]}` }
        : { width, height, className: textByTrend[trend] })}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.14} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      {segments.map((seg, i) =>
        seg.length > 1 ? (
          <g key={i}>
            <motion.path
              d={area(seg)}
              fill={`url(#${gradient})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, delay: 0.1 }}
            />
            <motion.path
              d={line(seg)}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.45, ease }}
            />
          </g>
        ) : null,
      )}
      {last != null ? (
        <motion.circle
          cx={x(lastIndex)}
          cy={y(last)}
          r={3}
          strokeWidth={2}
          fill="currentColor"
          className="stroke-card"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.9, type: 'spring', stiffness: 400, damping: 18 }}
        />
      ) : null}
    </svg>
  );
}
