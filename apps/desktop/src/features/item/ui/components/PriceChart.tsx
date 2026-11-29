import { motion, useReducedMotion } from 'motion/react';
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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { ease } from '@/shared/ui/ease';
import {
  formatDayMonth,
  formatMoney,
  formatMoneyShort,
  formatPercent,
} from '@/shared/format/format';
import type { Money, Offer, PricePoint } from '@/domain';

import {
  chartPoints,
  lowestPoint,
  periods,
  periodStats,
  withStores,
  type Period,
} from '../../domain/item';
import { itemStrings as s } from '../../strings';
import { storeColors } from './store-colors';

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
    <div className="min-w-0 rounded-xl bg-muted/50 px-3.5 py-2.5">
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className={cn('mt-1 truncate text-lg font-semibold tabular-nums', tone)}>{children}</p>
    </div>
  );
}

type PriceChartProps = {
  history: PricePoint[];
  target: Money | null;
  offers: Offer[];
  className?: string;
};

export function PriceChart({ history, target, offers, className }: PriceChartProps) {
  const still = useReducedMotion();
  const [period, setPeriod] = useState<Period>(90);
  const [byStore, setByStore] = useState(offers.length > 1);
  const stores = offers.length > 1 && byStore ? offers : [];
  const best = chartPoints(history, period);
  const data = withStores(best, stores);
  const lowest = lowestPoint(best);
  const stats = periodStats(best);
  const lastSeen = best.findLast((p) => p.price !== null);
  // Today against the period's average: the one sentence that says whether it is a good moment.
  const gap =
    stats && lastSeen && lastSeen.price !== null && stats.avg > 0
      ? (lastSeen.price - stats.avg) / stats.avg
      : null;
  const insight =
    gap === null
      ? null
      : Math.abs(gap) < 0.005
        ? { below: false, text: s.chartInsightEven }
        : gap < 0
          ? { below: true, text: s.chartInsightBelow(formatPercent(Math.abs(gap))) }
          : { below: false, text: s.chartInsightAbove(formatPercent(gap)) };
  const config: ChartConfig = {
    price: {
      label: offers.length > 1 ? s.chartBest : s.chartPrice,
      color: 'var(--foreground)',
    },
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
  const lo = Math.floor(min - pad);
  const hi = Math.ceil(max + pad);
  const ticks = [0, 1, 2, 3].map((i) => Math.round(lo + ((hi - lo) * i) / 3));

  return (
    <section className={cn('@container tile p-5', className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{s.chartTitle}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {offers.length > 1 ? (
            <button
              type="button"
              aria-pressed={byStore}
              onClick={() => setByStore(!byStore)}
              className={cn(
                'h-9 rounded-xl border px-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                byStore && 'border-foreground/30 bg-muted text-foreground',
              )}
            >
              {s.chartStores}
            </button>
          ) : null}
          <ToggleGroup
            aria-label={s.chartPeriod}
            className="rounded-xl bg-muted p-1"
            spacing={1}
            value={[String(period)]}
            onValueChange={(next) => next[0] && setPeriod(Number(next[0]) as Period)}
          >
            {periods.map((p) => (
              <ToggleGroupItem
                key={p}
                value={String(p)}
                className="h-7 rounded-lg px-3 text-xs aria-pressed:bg-card aria-pressed:shadow-xs"
              >
                {s.periods[p]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>

      {stats ? (
        <div className="mb-4 grid grid-cols-2 gap-2 @lg:grid-cols-4">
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

      {insight ? (
        <p
          className={cn(
            'mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium',
            insight.below ? 'bg-price-down-bg text-price-down' : 'bg-muted text-muted-foreground',
          )}
        >
          {insight.text}
        </p>
      ) : null}

      {stats ? (
        <motion.div
          key={`${period}-${stores.length}`}
          initial={still ? false : { clipPath: 'inset(0 100% 0 0)' }}
          animate={{ clipPath: 'inset(0 0% 0 0)' }}
          transition={{ duration: 0.45, ease }}
        >
          <ChartContainer
            config={config}
            role="img"
            aria-label={s.chartAria(reais(stats.min), reais(stats.max))}
            className="aspect-auto h-64 w-full sm:h-72"
          >
            <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="2 4" />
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
                    formatter={(value, name) => (
                      <span className="flex w-full justify-between gap-3">
                        {stores.length ? (
                          <span className="text-muted-foreground">
                            {config[String(name)]?.label}
                          </span>
                        ) : null}
                        <span className="font-medium tabular-nums">{reais(Number(value))}</span>
                      </span>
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
              {stores.map((o, i) => (
                <Area
                  key={o.id}
                  dataKey={`s${i}`}
                  type="stepAfter"
                  stroke={`var(--color-s${i})`}
                  strokeWidth={2}
                  fill="none"
                  connectNulls={false}
                  isAnimationActive={false}
                  activeDot={{ r: 3 }}
                />
              ))}
              <Area
                dataKey="price"
                type="stepAfter"
                stroke="var(--foreground)"
                strokeWidth={2.5}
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
        {stores.map((o, i) => (
          <span key={o.id} className="inline-flex items-center gap-1.5">
            <span
              className="w-4 border-t-2"
              style={{ borderColor: storeColors[i % storeColors.length] }}
              aria-hidden
            />
            {o.store}
          </span>
        ))}
        <span className="ml-auto">{s.chartGapHint}</span>
      </div>
    </section>
  );
}
