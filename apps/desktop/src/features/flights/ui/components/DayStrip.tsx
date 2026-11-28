import { cn } from '@/lib/utils';
import type { FlightDay } from '@/domain';
import {
  formatCalendarDay,
  formatCalendarShort,
  formatMoney,
  formatReais,
} from '@/shared/format/format';

import { flightsStrings as s } from '../../strings';

type DayStripProps = { days: FlightDay[]; pick: string | null; cheapest: string | null };

/** One bar per departure date, taller when dearer: the chosen date in the accent, the cheapest one labelled. */
export function DayStrip({ days, pick, cheapest }: DayStripProps) {
  const prices = days.flatMap((d) => (d.fare ? [d.fare.price] : []));
  const min = Math.min(...prices);
  const range = Math.max(...prices) - min || 1;

  return (
    <section aria-label={s.daysTitle}>
      <h3 className="text-xs font-medium text-muted-foreground">{s.daysTitle}</h3>
      <ol className="mt-2 grid auto-cols-fr grid-flow-col gap-1.5">
        {days.map((d) => {
          const date = formatCalendarDay(d.departDate);
          const short = formatCalendarShort(d.departDate);
          const picked = d.departDate === pick;
          const isCheapest = d.departDate === cheapest && cheapest !== pick;
          const height = d.fare ? 35 + ((d.fare.price - min) / range) * 65 : 0;
          return (
            <li
              key={d.departDate}
              aria-label={s.dayLabel(date, d.fare ? formatMoney(d.fare.price) : null)}
              className="flex min-w-0 flex-col items-center gap-1"
            >
              <span
                className={cn(
                  'text-[11px] font-medium whitespace-nowrap tabular-nums',
                  picked ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {d.fare ? formatReais(d.fare.price) : '—'}
              </span>
              <div className="flex h-16 w-full items-end">
                {d.fare ? (
                  <div
                    className={cn(
                      'w-full rounded-md transition-[height]',
                      picked ? 'bg-primary' : isCheapest ? 'bg-price-down/60' : 'bg-foreground/15',
                    )}
                    style={{ height: `${height}%` }}
                  />
                ) : (
                  <div className="h-1/4 w-full rounded-md border border-dashed border-foreground/20" />
                )}
              </div>
              <span
                className={cn(
                  'w-full truncate text-center text-[11px]',
                  picked ? 'font-medium text-foreground' : 'text-muted-foreground',
                )}
              >
                {short}
              </span>
              <span
                className={cn(
                  'h-3.5 text-[10px] leading-none font-medium whitespace-nowrap',
                  picked ? 'text-foreground' : 'text-price-down',
                )}
              >
                {picked && days.length > 1 ? s.pickedDay : isCheapest ? s.cheapestDay : null}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
