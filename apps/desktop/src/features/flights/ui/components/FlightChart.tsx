import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, Line, XAxis, YAxis } from 'recharts';

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { cn } from '@/lib/utils';
import type { FlightCheck } from '@/domain';
import {
  formatCalendarShort,
  formatDateTime,
  formatMoney,
  formatMoneyShort,
} from '@/shared/format/format';

import { chartRows } from '../../domain/chart';
import { flightsStrings as s } from '../../strings';

type FlightChartProps = {
  checks: FlightCheck[];
  dates: string[];
  picked: string | null;
  targetDate: string | null;
};

/** The chosen price over checks; "Ver por data" adds a thin line per departure date, the chosen one in the accent. */
export function FlightChart({ checks, dates, picked, targetDate }: FlightChartProps) {
  const [byDate, setByDate] = useState(false);
  const data = chartRows(checks, dates, targetDate);
  const shown = byDate ? dates : [];
  const config: ChartConfig = {
    best: { label: s.chartBest, color: 'var(--foreground)' },
    ...Object.fromEntries(
      dates.map((date, i) => [
        `d${i}`,
        {
          label: formatCalendarShort(date),
          color: date === picked ? 'var(--primary)' : 'var(--muted-foreground)',
        },
      ]),
    ),
  };
  const values = data.flatMap((row) =>
    Object.entries(row).flatMap(([key, v]) =>
      key !== 'at' && typeof v === 'number' && (key === 'best' || byDate) ? [v] : [],
    ),
  );
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.15 || max * 0.05;
  const lo = Math.floor(min - pad);
  const hi = Math.ceil(max + pad);

  return (
    <section className="tile p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{s.chartTitle}</h2>
        {dates.length > 1 ? (
          <button
            type="button"
            aria-pressed={byDate}
            onClick={() => setByDate(!byDate)}
            className={cn(
              'h-8 rounded-lg border px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
              byDate && 'bg-foreground/10 text-foreground',
            )}
          >
            {s.chartByDate}
          </button>
        ) : null}
      </div>
      {byDate ? (
        <p className="-mt-2 mb-3 text-xs text-muted-foreground">
          {s.chartByDateHint(picked ? formatCalendarShort(picked) : null)}
        </p>
      ) : null}
      {data.length < 2 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{s.chartEmpty}</p>
      ) : (
        <ChartContainer
          config={config}
          role="img"
          aria-label={s.chartAria}
          className="aspect-auto h-60 w-full"
        >
          <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="flight-fill" x1="0" y1="0" x2="0" y2="1">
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
              tickFormatter={(v: number) => formatDateTime(new Date(v).toISOString())}
              tickLine={false}
              axisLine={false}
              minTickGap={64}
              tickMargin={10}
            />
            <YAxis
              domain={[lo, hi]}
              tickFormatter={(v: number) => formatMoneyShort(v * 100)}
              tickLine={false}
              axisLine={false}
              width={72}
            />
            <ChartTooltip
              cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }}
              content={
                <ChartTooltipContent
                  indicator="line"
                  labelFormatter={(_v, payload) => {
                    const at = payload[0]?.payload?.at as number | undefined;
                    return at ? formatDateTime(new Date(at).toISOString()) : '';
                  }}
                  formatter={(value, name) => (
                    <span className="flex w-full justify-between gap-3">
                      <span className="text-muted-foreground">{config[String(name)]?.label}</span>
                      <span className="font-medium tabular-nums">
                        {formatMoney(Math.round(Number(value) * 100))}
                      </span>
                    </span>
                  )}
                />
              }
            />
            {shown.map((date, i) => (
              <Line
                key={date}
                dataKey={`d${dates.indexOf(date)}`}
                type="stepAfter"
                stroke={`var(--color-d${i})`}
                strokeWidth={date === picked ? 2 : 1}
                strokeDasharray={date === picked ? undefined : '4 3'}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
            <Area
              dataKey="best"
              type="stepAfter"
              stroke="var(--foreground)"
              strokeWidth={1.75}
              fill={byDate ? 'none' : 'url(#flight-fill)'}
              connectNulls={false}
              isAnimationActive={false}
              activeDot={{ r: 4, fill: 'var(--foreground)', stroke: 'var(--card)', strokeWidth: 2 }}
            />
          </AreaChart>
        </ChartContainer>
      )}
    </section>
  );
}
