import { dealOf, noFareReason, type Deal, type FlightDay, type FlightWatch } from '@/domain';
import { formatMoney } from '@/shared/format/format';

import { flightsStrings as s } from '../../strings';

/** Today as `YYYY-MM-DD`, local. */
export const today = () => new Date().toLocaleDateString('sv-SE');

/** Is the price on the person's dates a promotion? Google's read first, the Baixou's own checks beside it. */
export function dealFor(flight: FlightWatch, price: number): Deal {
  return dealOf(
    price,
    flight.verdict,
    flight.verdictAmount,
    flight.history.map((h) => h.price),
  );
}

/** The why, one short line per fact. */
export function dealReasons(deal: Deal, verdictAmount: number | null): string[] {
  return [
    deal.level === 'deal' && deal.belowNormalPercent !== null
      ? verdictAmount !== null && verdictAmount > 0
        ? `${s.deal.below(deal.belowNormalPercent)} (${s.deal.belowAmount(formatMoney(verdictAmount))})`
        : s.deal.below(deal.belowNormalPercent)
      : deal.level === 'deal'
        ? null
        : deal.level === 'normal'
          ? s.deal.normal
          : deal.level === 'high'
            ? s.deal.high
            : null,
    deal.lowestSeen ? s.deal.lowestSeen : null,
    !deal.lowestSeen && deal.aboveLowestPercent !== null && deal.aboveLowestPercent >= 3
      ? s.deal.aboveLowest(deal.aboveLowestPercent)
      : null,
  ].filter((line): line is string => line !== null);
}

/** Why the person's dates have no fare, in a sentence. */
export function noFareText(flight: FlightWatch): string {
  const wanted =
    flight.days.find((d) => d.departDate === flight.targetDate) ??
    (flight.days[0] as FlightDay | undefined);
  if (!wanted) return s.noFareReason.none;
  return s.noFareReason[noFareReason(wanted, today())];
}
