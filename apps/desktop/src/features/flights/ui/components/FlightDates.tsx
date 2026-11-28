import { cn } from '@/lib/utils';
import { pickDay, type FlightDay } from '@/domain';
import { formatCalendarWeekday, formatMoney } from '@/shared/format/format';

import { flightsStrings as s } from '../../strings';

/** The last check, one row per departure date: the fare that passed the filters, the chosen and cheapest marked. */
export function FlightDates({
  days,
  departAfter,
  targetDate,
}: {
  days: FlightDay[];
  departAfter: string | null;
  targetDate: string | null;
}) {
  const chosen = pickDay(days, targetDate);
  return (
    <section className="tile">
      <h2 className="px-5 pt-5 pb-2 font-medium">
        {targetDate === null ? s.lastCheck : s.nearby.title}
      </h2>
      <ul className="divide-y">
        {days.map((d) => {
          const picked = d.departDate === chosen?.pick.departDate;
          const cheapest = d.departDate === chosen?.cheapest.departDate && !picked;
          return (
            <li
              key={d.departDate}
              className={cn('flex items-center gap-4 px-5 py-3', picked && 'bg-accent/40')}
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
                  {s.dates(
                    formatCalendarWeekday(d.departDate),
                    d.returnDate ? formatCalendarWeekday(d.returnDate) : null,
                  )}
                  {picked && days.length > 1 ? (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
                      {s.pickedDay}
                    </span>
                  ) : null}
                  {cheapest ? (
                    <span className="rounded-full bg-price-down/12 px-2 py-0.5 text-[11px] font-medium text-price-down">
                      {s.cheapestDay}
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {d.fare
                    ? [
                        d.fare.airline,
                        s.stops(d.fare.stops),
                        `${d.fare.departs} → ${d.fare.arrives}`,
                      ].join(' · ')
                    : s.noFlightThatDay}
                </p>
                {d.options.length > 1 ? (
                  <details className="group mt-1.5">
                    <summary className="w-fit cursor-pointer text-xs text-primary underline-offset-2 hover:underline focus-visible:underline">
                      {s.flightsOfDay(d.options.length)}
                    </summary>
                    <ul className="mt-2 divide-y rounded-lg border">
                      {d.options.map((o, i) => {
                        const outside = departAfter !== null && o.departs < departAfter;
                        return (
                          <li
                            key={`${o.airline}-${o.departs}-${o.price}-${i}`}
                            className={cn(
                              'flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-xs',
                              outside && 'text-muted-foreground',
                            )}
                          >
                            <span className="min-w-0 flex-1">
                              {[o.airline, s.stops(o.stops), `${o.departs} → ${o.arrives}`].join(
                                ' · ',
                              )}
                              {outside && departAfter ? (
                                <span className="ml-2 italic">{s.outsideFilter(departAfter)}</span>
                              ) : null}
                            </span>
                            <span className="font-semibold tabular-nums">
                              {formatMoney(o.price)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ) : null}
              </div>
              <span
                className={cn(
                  'text-sm font-semibold tabular-nums',
                  !d.fare && 'font-normal text-muted-foreground',
                )}
              >
                {d.fare ? formatMoney(d.fare.price) : '—'}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
