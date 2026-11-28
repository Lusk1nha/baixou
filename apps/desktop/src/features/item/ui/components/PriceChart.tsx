import { motion } from 'motion/react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { cn } from '@/lib/utils';
import { ease } from '@/shared/ui/ease';
import {
  formatDayMonth,
  formatMoney,
  formatMoneyShort,
  formatPercent,
} from '@/shared/format/format';
import type { Money, PricePoint } from '@/domain';

import { chartPoints, lowestPoint, periods, periodStats, type Period } from '../../domain/item';
import { itemStrings as s } from '../../strings';

const config = { price: { label: s.chartPrice, color: 'var(--foreground)' } } satisfies ChartConfig;

const reais = (value: number) => formatMoney(Math.round(value * 100));

function Stat({
  label,
  children,
  tone,
}: {
  label: string;
  children: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className={cn('mt-1 truncate text-[15px] font-medium tabular-nums', tone)}>{children}</p>
    </div>
  );
}

export function PriceChart({
  history,
  target,
  className,
}: {
  history: PricePoint[];
  target: Money | null;
  className?: string;
}) {
  const [period, setPeriod] = useState<Period>(90);
  const data = chartPoints(history, period);
  const lowest = lowestPoint(data);
  const stats = periodStats(data);
  const lastSeen = data.findLast((p) => p.price !== null);
  const prices = data.flatMap((p) => (p.price === null ? [] : [p.price]));
  const goal = target === null ? null : target / 100;
  const min = Math.min(...prices, goal ?? Infinity);
  const max = Math.max(...prices, goal ?? -Infinity);
  const pad = (max - min) * 0.15 || max * 0.05;
  const lo = Math.floor(min - pad);
  const hi = Math.ceil(max + pad);
  const ticks = [0, 1, 2, 3].map((i) => Math.round(lo + ((hi - lo) * i) / 3));

  return (
    <section className={cn('@container tile p-5', className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{s.chartTitle}</h2>
        <div
          className="inline-flex rounded-lg border p-0.5"
          role="radiogroup"
          aria-label={s.chartTitle}
        >
          {periods.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={period === p}
              onClick={() => setPeriod(p)}
              className={cn(
                'h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                period === p && 'bg-foreground/10 text-foreground',
              )}
            >
              {s.periods[p]}
            </button>
          ))}
        </div>
      </div>

      {stats ? (
        <div className="mb-5 grid grid-cols-2 gap-x-4 gap-y-3 @lg:grid-cols-4">
          <Stat label={s.stats.min} tone="text-price-down">
            {reais(stats.min)}
          </Stat>
          <Stat label={s.stats.avg}>{reais(stats.avg)}</Stat>
          <Stat label={s.stats.max}>{reais(stats.max)}</Stat>
          <Stat
            label={s.stats.change}
            tone={
              stats.change < 0 ? 'text-price-down' : stats.change > 0 ? 'text-price-up' : undefined
            }
          >
            {stats.change < 0 ? '−' : stats.change > 0 ? '+' : ''}
            {formatPercent(stats.change)}
          </Stat>
        </div>
      ) : null}

      {stats ? (
        <motion.div
          key={period}
          initial={{ clipPath: 'inset(0 100% 0 0)' }}
          animate={{ clipPath: 'inset(0 0% 0 0)' }}
          transition={{ duration: 1, ease }}
        >
          <ChartContainer config={config} className="aspect-auto h-60 w-full">
            <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--foreground)" stopOpacity={0.1} />
                  <stop offset="100%" stopColor="var(--foreground)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="at"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(v: number) => formatDayMonth(new Date(v).toISOString())}
                tickLine={false}
                axisLine={false}
                minTickGap={48}
                tickMargin={10}
              />
              <YAxis
                domain={[lo, hi]}
                ticks={ticks}
                tickFormatter={(v: number) => formatMoneyShort(v * 100)}
                tickLine={false}
                axisLine={false}
                width={64}
              />
              <ChartTooltip
                cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }}
                content={
                  <ChartTooltipContent
                    indicator="line"
                    labelFormatter={(_v, payload) => {
                      const at = payload[0]?.payload?.at as number | undefined;
                      return at ? formatDayMonth(new Date(at).toISOString()) : '';
                    }}
                    formatter={(value) => (
                      <span className="font-medium tabular-nums">{reais(Number(value))}</span>
                    )}
                  />
                }
              />
              {goal !== null ? (
                <ReferenceLine
                  y={goal}
                  stroke="var(--goal)"
                  strokeDasharray="5 4"
                  label={{
                    value: s.chartGoal,
                    position: 'insideTopLeft',
                    fill: 'var(--goal)',
                    fontSize: 11,
                  }}
                />
              ) : null}
              <Area
                dataKey="price"
                type="stepAfter"
                stroke="var(--foreground)"
                strokeWidth={1.5}
                fill="url(#price-fill)"
                connectNulls={false}
                isAnimationActive={false}
                activeDot={{
                  r: 4,
                  fill: 'var(--foreground)',
                  stroke: 'var(--card)',
                  strokeWidth: 2,
                }}
              />
              {lowest ? (
                <ReferenceDot
                  x={lowest.at}
                  y={lowest.price}
                  r={5}
                  fill="var(--price-down)"
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              ) : null}
              {lastSeen && lastSeen.price !== null ? (
                <ReferenceDot
                  x={lastSeen.at}
                  y={lastSeen.price}
                  r={4}
                  fill="var(--foreground)"
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              ) : null}
            </AreaChart>
          </ChartContainer>
        </motion.div>
      ) : (
        <p className="py-16 text-center text-sm text-muted-foreground">{s.chartEmpty}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {goal !== null ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-goal" aria-hidden />
            {s.chartGoal}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-price-down" aria-hidden />
          {s.chartLowest}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-foreground" aria-hidden />
          {s.chartNow}
        </span>
        <span className="ml-auto">{s.chartGapHint}</span>
      </div>
    </section>
  );
}
