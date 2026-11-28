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
import { formatDayMonth, formatMoney, formatMoneyShort } from '@/shared/format/format';
import type { Money, PricePoint } from '@/domain';

import { chartPoints, lowestPoint, periods, type Period } from '../../domain/item';
import { itemStrings as s } from '../../strings';

const config = { price: { label: s.chartPrice, color: 'var(--chart-1)' } } satisfies ChartConfig;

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
  const prices = data.flatMap((p) => (p.price === null ? [] : [p.price]));
  const goal = target === null ? null : target / 100;
  const min = Math.min(...prices, goal ?? Infinity);
  const max = Math.max(...prices, goal ?? -Infinity);
  const pad = (max - min) * 0.15 || max * 0.05;

  return (
    <section className={cn('tile p-5 sm:p-6', className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{s.chartTitle}</h2>
        <div
          className="inline-flex rounded-lg bg-muted p-0.5"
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
                'h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                period === p && 'bg-card text-foreground shadow-xs',
              )}
            >
              {s.periods[p]}
            </button>
          ))}
        </div>
      </div>
      <motion.div
        key={period}
        initial={{ clipPath: 'inset(0 100% 0 0)' }}
        animate={{ clipPath: 'inset(0 0% 0 0)' }}
        transition={{ duration: 1.1, ease }}
      >
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <AreaChart data={data} margin={{ left: 4, right: 12, top: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-price)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--color-price)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="at"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(v: number) => formatDayMonth(new Date(v).toISOString())}
              tickLine={false}
              axisLine={false}
              minTickGap={40}
              tickMargin={8}
            />
            <YAxis
              domain={[Math.floor(min - pad), Math.ceil(max + pad)]}
              tickFormatter={(v: number) => formatMoneyShort(v * 100)}
              tickLine={false}
              axisLine={false}
              width={64}
            />
            <ChartTooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={
                <ChartTooltipContent
                  indicator="line"
                  labelFormatter={(_v, payload) => {
                    const at = payload[0]?.payload?.at as number | undefined;
                    return at ? formatDayMonth(new Date(at).toISOString()) : '';
                  }}
                  formatter={(value) => (
                    <span className="font-medium tabular-nums">
                      {formatMoney(Math.round(Number(value) * 100))}
                    </span>
                  )}
                />
              }
            />
            {goal !== null ? (
              <ReferenceLine y={goal} stroke="var(--goal)" strokeDasharray="6 4" />
            ) : null}
            <Area
              dataKey="price"
              type="stepAfter"
              stroke="var(--color-price)"
              strokeWidth={2}
              fill="url(#price-fill)"
              connectNulls={false}
              isAnimationActive={false}
              activeDot={{ r: 4 }}
            />
            {lowest ? (
              <ReferenceDot
                x={lowest.at}
                y={lowest.price}
                r={4.5}
                fill="var(--price-down)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            ) : null}
          </AreaChart>
        </ChartContainer>
      </motion.div>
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
        <span>{s.chartGapHint}</span>
      </div>
    </section>
  );
}
