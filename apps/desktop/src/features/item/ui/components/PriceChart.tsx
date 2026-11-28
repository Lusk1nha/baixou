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
import { formatDayMonth, formatMoney, formatMoneyShort } from '@/shared/format/format';
import type { Money, Offer, PricePoint } from '@/domain';

import { chartPoints, lowestPoint, periods, withStores, type Period } from '../../domain/item';
import { itemStrings as s } from '../../strings';

/** Store lines stay apart from the meanings around them: green and red are "down" and "up" (D14), indigo is the best
 * price and the goal. */
const storeColors = ['var(--chart-3)', 'var(--muted-foreground)', 'var(--foreground)'];

type PriceChartProps = { history: PricePoint[]; target: Money | null; offers: Offer[] };

export function PriceChart({ history, target, offers }: PriceChartProps) {
  const [period, setPeriod] = useState<Period>(90);
  const [byStore, setByStore] = useState(false);
  const stores = offers.length > 1 && byStore ? offers : [];
  const best = chartPoints(history, period);
  const data = withStores(best, stores);
  const lowest = lowestPoint(best);
  const config: ChartConfig = {
    price: { label: offers.length > 1 ? s.chartBest : s.chartPrice, color: 'var(--chart-1)' },
    ...Object.fromEntries(
      stores.map((o, i) => [
        `s${i}`,
        { label: o.store, color: storeColors[i % storeColors.length] },
      ]),
    ),
  };
  const prices = data.flatMap((row) =>
    Object.entries(row).flatMap(([key, v]) => (key !== 'at' && typeof v === 'number' ? [v] : [])),
  );
  const goal = target === null ? null : target / 100;
  const min = Math.min(...prices, goal ?? Infinity);
  const max = Math.max(...prices, goal ?? -Infinity);
  const pad = (max - min) * 0.15 || max * 0.05;

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{s.chartTitle}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {offers.length > 1 ? (
            <button
              type="button"
              aria-pressed={byStore}
              onClick={() => setByStore(!byStore)}
              className={cn(
                'h-8 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                byStore && 'bg-muted text-foreground',
              )}
            >
              {s.chartStores}
            </button>
          ) : null}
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
                  'h-7 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  period === p && 'bg-card text-foreground shadow-xs',
                )}
              >
                {s.periods[p]}
              </button>
            ))}
          </div>
        </div>
      </div>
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
            width={72}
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
                formatter={(value, name) => (
                  <span className="flex w-full justify-between gap-3">
                    {stores.length ? (
                      <span className="text-muted-foreground">{config[String(name)]?.label}</span>
                    ) : null}
                    <span className="font-medium tabular-nums">
                      {formatMoney(Math.round(Number(value) * 100))}
                    </span>
                  </span>
                )}
              />
            }
          />
          {goal !== null ? (
            <ReferenceLine y={goal} stroke="var(--goal)" strokeDasharray="6 4" />
          ) : null}
          {stores.map((o, i) => (
            <Area
              key={o.id}
              dataKey={`s${i}`}
              type="stepAfter"
              stroke={`var(--color-s${i})`}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              fill="none"
              connectNulls={false}
              isAnimationActive={false}
              activeDot={{ r: 3 }}
            />
          ))}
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
        {stores.map((o, i) => (
          <span key={o.id} className="inline-flex items-center gap-1.5">
            <span
              className="w-4 border-t-2 border-dashed"
              style={{ borderColor: storeColors[i % storeColors.length] }}
              aria-hidden
            />
            {o.store}
          </span>
        ))}
        <span>{s.chartGapHint}</span>
      </div>
    </section>
  );
}
