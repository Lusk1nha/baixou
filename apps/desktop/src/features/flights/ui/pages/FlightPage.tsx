import { Link } from '@tanstack/react-router';
import { ArrowLeft, Bell, Plane } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { pickDay } from '@/domain';
import {
  formatCalendarDay,
  formatCalendarWeekday,
  formatMoney,
  formatMoneyShort,
  formatRelative,
} from '@/shared/format/format';
import { HealthBadge } from '@/shared/ui/HealthBadge';
import { Rise, Stagger } from '@/shared/ui/motion';
import { EmptyState } from '@/shared/ui/states/EmptyState';
import { ErrorState } from '@/shared/ui/states/ErrorState';

import { FlightChart } from '../components/FlightChart';
import { FlightDates } from '../components/FlightDates';
import { DealBadge } from '../components/Deal';
import { dealFor, dealReasons, noFareText } from '../components/deal-read';
import { summary } from '../components/flight-summary';
import { useFlight } from '../../application/flight-queries';
import { flightsStrings as s } from '../../strings';

function BackLink() {
  return (
    <Link
      to="/flights"
      className="mb-5 inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {s.back}
    </Link>
  );
}

export function FlightPage({ id }: { id: string }) {
  const query = useFlight(id);

  if (query.isPending) {
    return (
      <>
        <BackLink />
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      </>
    );
  }

  if (query.isError) {
    return (
      <>
        <BackLink />
        <div className="tile">
          {query.error.message === 'item.not_found' ? (
            <EmptyState icon={Plane} title={s.notFoundTitle} description={s.notFoundBody}>
              <Button nativeButton={false} render={<Link to="/flights" />}>
                {s.backToList}
              </Button>
            </EmptyState>
          ) : (
            <ErrorState onRetry={() => void query.refetch()} />
          )}
        </div>
      </>
    );
  }

  const flight = query.data;
  const chosen = pickDay(flight.days, flight.targetDate);
  const fare = chosen?.pick.fare ?? null;
  const deal = fare ? dealFor(flight, fare.price) : null;

  return (
    <>
      <BackLink />
      <Stagger className="space-y-4 sm:space-y-6">
        <Rise>
          <header className="tile p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <Plane className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  {s.route(flight.origin, flight.destination)}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">{summary(flight)}</p>
              </div>
            </div>
            {fare && chosen ? (
              <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{s.yourDates}</p>
                  <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
                    {formatMoneyShort(fare.price)}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {s.dates(
                      formatCalendarWeekday(chosen.pick.departDate),
                      chosen.pick.returnDate ? formatCalendarWeekday(chosen.pick.returnDate) : null,
                    )}
                    {' · '}
                    {[fare.airline, s.stops(fare.stops), s.leaves(fare.departs)].join(' · ')}
                  </p>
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
                {deal ? (
                  <div className="max-w-xs space-y-1.5 sm:text-right">
                    <DealBadge deal={deal} />
                    {dealReasons(deal, flight.verdictAmount).map((line) => (
                      <p key={line} className="text-xs text-muted-foreground">
                        {line}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-5">
                <p className="text-sm font-medium">
                  {flight.lastCheckedAt === null ? s.searching : s.noFare}
                </p>
                {flight.lastCheckedAt === null ? null : (
                  <p className="mt-0.5 text-sm text-muted-foreground">{noFareText(flight)}</p>
                )}
              </div>
            )}
            <p className="mt-4 flex flex-wrap items-center gap-3 border-t pt-3 text-xs text-muted-foreground">
              <HealthBadge health={flight.health} />
              {flight.lastCheckedAt ? s.checked(formatRelative(flight.lastCheckedAt)) : null}
            </p>
          </header>
        </Rise>

        <Rise>
          <FlightChart
            checks={flight.checks}
            dates={flight.days.map((d) => d.departDate)}
            picked={chosen?.pick.departDate ?? null}
            targetDate={flight.targetDate}
          />
        </Rise>

        {flight.days.length > 0 ? (
          <Rise>
            <FlightDates
              days={flight.days}
              departAfter={flight.departAfter}
              targetDate={flight.targetDate}
            />
          </Rise>
        ) : null}

        {flight.alerts.length > 0 ? (
          <Rise>
            <section className="tile">
              <h2 className="px-5 pt-5 pb-2 font-medium">{s.alertsTitle}</h2>
              <ul className="divide-y">
                {flight.alerts.map((a) => (
                  <li key={a.at} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <Bell className="size-4 shrink-0 text-price-down" aria-hidden />
                    <span className="min-w-0 flex-1">
                      {a.kind === 'verdict_low'
                        ? s.verdictAlertLine(
                            formatMoney(a.price),
                            a.previousPrice > 0 ? formatMoney(a.previousPrice) : null,
                          )
                        : s.alertLine(formatMoney(a.price), formatMoney(a.previousPrice))}
                    </span>
                    <span className="text-xs text-muted-foreground">{formatRelative(a.at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </Rise>
        ) : null}
      </Stagger>
    </>
  );
}
