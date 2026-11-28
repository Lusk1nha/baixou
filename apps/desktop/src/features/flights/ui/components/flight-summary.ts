import type { FlightWatch } from '@/domain';
import { formatCalendarDay } from '@/shared/format/format';

import { flightsStrings as s } from '../../strings';

/** What the route is: trip kind, window, time filter, passengers. */
export function summary(flight: FlightWatch) {
  const single = flight.windowStart === flight.windowEnd;
  return [
    flight.tripDays === null ? s.oneWay : s.roundTrip(flight.tripDays),
    s.window(
      formatCalendarDay(flight.windowStart),
      single ? null : formatCalendarDay(flight.windowEnd),
    ),
    flight.departAfter ? s.departAfter(flight.departAfter) : null,
    s.passengers(flight.passengers),
  ]
    .filter(Boolean)
    .join(' · ');
}
