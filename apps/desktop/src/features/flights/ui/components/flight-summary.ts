import type { FlightWatch } from '@/domain';
import { daysBetween } from '@/domain';
import { formatCalendarDay } from '@/shared/format/format';

import { flightsStrings as s } from '../../strings';

/** The dates the person asked for, in words: `ida 4 de fev. · volta 10 de fev.` (older watches: the window). */
export function tripLine(flight: FlightWatch) {
  const go = flight.targetDate ?? flight.windowStart;
  const back = flight.tripDays === null ? null : addDay(go, flight.tripDays);
  return s.trip(formatCalendarDay(go), back ? formatCalendarDay(back) : null);
}

const addDay = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** What the route is: the dates, the slack, the time filter, passengers. */
export function summary(flight: FlightWatch) {
  const slack = daysBetween(flight.windowStart, flight.windowEnd);
  return [
    tripLine(flight),
    flight.targetDate !== null && slack > 0 ? s.slack(Math.ceil(slack / 2)) : null,
    flight.departAfter ? s.departAfter(flight.departAfter) : null,
    s.passengers(flight.passengers),
  ]
    .filter(Boolean)
    .join(' · ');
}
