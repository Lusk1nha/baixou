import { Link } from '@tanstack/react-router';
import { Archive, Loader2, Plane } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { pickDay, windowLength, type FlightWatch } from '@/domain';
import {
  formatCalendarDay,
  formatCalendarWeekday,
  formatMoney,
  formatMoneyShort,
  formatRelative,
} from '@/shared/format/format';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { PriceDelta } from '@/shared/ui/PriceDelta';
import { Sparkline } from '@/shared/ui/Sparkline';

import { flightsStrings as s } from '../../strings';
import { DayStrip } from './DayStrip';
import { DealBadge } from './Deal';
import { dealFor, dealReasons, noFareText } from './deal-read';
import { summary } from './flight-summary';

/** The same comparison as the delta beside the price (this check against the one before), so colours agree. */
function trendOf(current: number | null, before: number | null): 'down' | 'up' | 'flat' {
  if (current === null || before === null || current === before) return 'flat';
  return current < before ? 'down' : 'up';
}

export function FlightCard({ flight, onArchive }: { flight: FlightWatch; onArchive: () => void }) {
  const chosen = pickDay(flight.days, flight.targetDate);
  const fare = chosen?.pick.fare ?? null;
  const prices = flight.history.map((h) => h.price);
  const [before, current] = prices.slice(-2);
  const route = s.route(flight.origin, flight.destination);
  const deal = fare ? dealFor(flight, fare.price) : null;

  return (
    <article className="relative flex h-full flex-col gap-5 tile p-5 transition-colors hover:bg-muted/30">
      <header className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Plane className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-medium tracking-tight">
            <Link
              to="/flight/$id"
              params={{ id: flight.id }}
              className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-2xl hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {route}
            </Link>
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{summary(flight)}</p>
        </div>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={s.archive}
                onClick={onArchive}
                className="relative z-10"
              />
            }
          >
            <Archive />
          </TooltipTrigger>
          <TooltipContent>{s.archive}</TooltipContent>
        </Tooltip>
      </header>

      {flight.lastCheckedAt === null ? (
        <div role="status" className="flex items-start gap-2.5 rounded-xl bg-muted/60 p-3">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" aria-hidden />
          <div>
            <p className="text-sm font-medium">{s.searching}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {s.searchingHint(windowLength(flight.windowStart, flight.windowEnd))}
            </p>
          </div>
        </div>
      ) : fare && chosen ? (
        <div className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">{s.yourDates}</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-semibold tracking-tight tabular-nums">
                {formatMoneyShort(fare.price)}
              </span>
              <PriceDelta current={current ?? null} before={before ?? null} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {s.dates(
                formatCalendarWeekday(chosen.pick.departDate),
                chosen.pick.returnDate ? formatCalendarWeekday(chosen.pick.returnDate) : null,
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              {[fare.airline, s.stops(fare.stops), s.leaves(fare.departs)].join(' · ')}
            </p>
            {deal ? (
              <div className="mt-3 space-y-1.5">
                <DealBadge deal={deal} />
                {dealReasons(deal, flight.verdictAmount).map((line) => (
                  <p key={line} className="text-xs text-muted-foreground">
                    {line}
                  </p>
                ))}
              </div>
            ) : null}
            {flight.targetDate !== null &&
            chosen.cheapest !== chosen.pick &&
            chosen.cheapest.fare ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {s.nearby.cheaper(
                  formatCalendarDay(chosen.cheapest.departDate),
                  formatMoney(fare.price - chosen.cheapest.fare.price),
                )}
              </p>
            ) : null}
          </div>
          {prices.length > 1 ? (
            <div className="hidden w-44 shrink-0 sm:block" aria-hidden>
              <p className="mb-1 text-right text-xs text-muted-foreground">
                {s.history(prices.length)}
              </p>
              <Sparkline
                points={prices}
                trend={trendOf(current ?? null, before ?? null)}
                width={176}
                height={44}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl bg-muted/60 p-3">
          <p className="text-sm font-medium">{s.noFare}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{noFareText(flight)}</p>
        </div>
      )}

      {flight.days.length > 1 ? (
        <DayStrip
          days={flight.days}
          pick={chosen?.pick.departDate ?? null}
          cheapest={chosen?.cheapest.departDate ?? null}
        />
      ) : null}

      {flight.lastCheckedAt ? (
        <footer className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-3">
          <span className="flex items-center gap-3 text-xs text-muted-foreground">
            <HealthBadge health={flight.health} />
            {s.checked(formatRelative(flight.lastCheckedAt))}
          </span>
        </footer>
      ) : null}
    </article>
  );
}
