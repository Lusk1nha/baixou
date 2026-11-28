import type { ItemHealth } from './health';
import type { Money } from './money';

/** Google Flights' own read of the price for the search: low, normal or high (spike S3). */
export type FlightVerdict = 'low' | 'normal' | 'high';

/** The cheapest flight of one departure date that respects the watch's filters (time of day). */
export type FlightFare = {
  price: Money;
  airline: string;
  stops: number;
  /** Local times, `HH:MM`; the arrival may be on the next day. */
  departs: string;
  arrives: string;
};

/** Why a date has no fare: nothing listed (`not_found`), a block, or no connection. */
export type FlightOutcome = 'read' | 'not_found' | 'blocked' | 'network';

/** One departure date of the window, as the last check saw it. */
export type FlightDay = {
  /** `YYYY-MM-DD`. */
  departDate: string;
  returnDate: string | null;
  outcome: FlightOutcome;
  /** `null` when that date had no flight passing the filters, or was not read. */
  fare: FlightFare | null;
  /** The cheapest flights the last check listed for this date, cheapest first, filtered-out ones included. */
  options: FlightFare[];
};

/** A route watched over a window of departure dates (Phase 7, docs/SOURCES.md "Flights"). */
export type FlightWatch = {
  id: string;
  /** A picked airport, `São Paulo (GRU)`; older watches keep the text typed. */
  origin: string;
  destination: string;
  /** The departure date the person wants, `YYYY-MM-DD`; `null` for watches from before exact dates. */
  targetDate: string | null;
  /** First and last departure date searched, `YYYY-MM-DD`: the wanted date and its slack. */
  windowStart: string;
  windowEnd: string;
  /** Days between going and coming back; `null` for one way. */
  tripDays: number | null;
  /** Only flights leaving at or after this time on the departure day, `HH:MM`. */
  departAfter: string | null;
  passengers: number;
  health: ItemHealth;
  lastCheckedAt: string | null;
  verdict: FlightVerdict | null;
  /** How much below normal, when Google says so (only with `low`). */
  verdictAmount: Money | null;
  days: FlightDay[];
  /** The chosen fare's price at each check, oldest first. */
  history: { at: string; price: Money | null }[];
};

/** One check of a watch: what each departure date cost then. */
export type FlightCheck = {
  at: string;
  verdict: FlightVerdict | null;
  days: FlightDay[];
};

/** An alert of the route: a new low, or Google saying the prices turned low (then `previousPrice` is how far below
 * normal it says, 0 when it does not say). */
export type FlightAlert = {
  kind: 'new_low' | 'verdict_low';
  at: string;
  price: Money;
  previousPrice: Money;
};

/** The flight page: the card plus every check and the route's alerts. */
export type FlightDetail = FlightWatch & { checks: FlightCheck[]; alerts: FlightAlert[] };

/** What the add form sends: exact dates, with some days of slack as the "plus". */
export type AddFlightInput = {
  origin: string;
  destination: string;
  /** `YYYY-MM-DD`. */
  departDate: string;
  /** `YYYY-MM-DD`; `null` for one way. */
  returnDate: string | null;
  /** Days searched either side of `departDate`, 0 to `MAX_FLEX_DAYS`. */
  flexDays: number;
  departAfter: string | null;
  passengers: number;
};

/** Each date is one search, so the slack is capped: 3 either side is 7 searches (S3). */
export const MAX_FLEX_DAYS = 3;
/** An earlier date is worth up to this much more than the window's cheapest, for watches with no wanted date. */
// ponytail: one rule for old watches; new ones keep to the date asked.
export const PREFER_EARLY_MARGIN = 0.03;
/** Spike S8: Google listed 4 Oct 2027 (310 days ahead) and nothing from 15 Nov 2027 (352). The line is not known. */
export const SALES_HORIZON_DAYS = 330;

const DAY_MS = 86_400_000;
const toDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/** Days from `start` to `end`, inclusive (`2027-10-01`..`2027-10-07` → 7). */
export const windowLength = (start: string, end: string) => toDay(end) - toDay(start) + 1;

/** `date` plus `days`, as `YYYY-MM-DD`. */
export const addDays = (date: string, days: number) =>
  new Date((toDay(date) + days) * DAY_MS).toISOString().slice(0, 10);

/** Days from `from` to `to` (`YYYY-MM-DD` both). */
export const daysBetween = (from: string, to: string) => toDay(to) - toDay(from);

/**
 * The fare to show and alert on. With a wanted date it is that date, or nothing when it has no fare (the screen says
 * so instead of quietly showing another day); without one, the earliest date costing at most `PREFER_EARLY_MARGIN`
 * more than the window's cheapest. `cheapest` is the window's cheapest day, to say what the slack could save.
 */
export function pickDay(
  days: FlightDay[],
  targetDate: string | null,
): { pick: FlightDay; cheapest: FlightDay } | null {
  const priced = days.flatMap((day) => (day.fare ? [{ day, price: day.fare.price }] : []));
  const cheapest = priced.reduce<(typeof priced)[number] | null>(
    (best, d) => (best === null || d.price < best.price ? d : best),
    null,
  );
  if (!cheapest) return null;
  if (targetDate !== null) {
    const wanted = priced.find((d) => d.day.departDate === targetDate);
    return wanted ? { pick: wanted.day, cheapest: cheapest.day } : null;
  }
  const limit = cheapest.price * (1 + PREFER_EARLY_MARGIN);
  const pick = priced.find((d) => d.price <= limit) ?? cheapest;
  return { pick: pick.day, cheapest: cheapest.day };
}

/** What a date without a fare most likely means, from what the page told us and how far away the date is. */
export type NoFareReason = 'not_open' | 'none' | 'blocked' | 'offline';

export function noFareReason(day: FlightDay, today: string): NoFareReason {
  if (day.outcome === 'blocked') return 'blocked';
  if (day.outcome === 'network') return 'offline';
  return daysBetween(today, day.departDate) > SALES_HORIZON_DAYS ? 'not_open' : 'none';
}

export type DealLevel = 'deal' | 'normal' | 'high';

/** Is this price a promotion? Google's read first, the person's own checks when Google says nothing. */
export type Deal = {
  level: DealLevel | null;
  /** How far below what Google calls normal, as a share of that normal price, when it says. */
  belowNormalPercent: number | null;
  /** This check is the cheapest of at least three, or this share above the cheapest seen. */
  lowestSeen: boolean;
  aboveLowestPercent: number | null;
};

export function dealOf(
  price: number,
  verdict: FlightVerdict | null,
  verdictAmount: number | null,
  history: (number | null)[],
): Deal {
  const earlier = history.slice(0, -1).flatMap((p) => (p === null ? [] : [p]));
  const lowestSeen = earlier.length >= 2 && price <= Math.min(...earlier);
  const low = earlier.length >= 1 ? Math.min(...earlier, price) : null;
  const aboveLowestPercent =
    low !== null && price > low ? Math.round(((price - low) / low) * 100) : null;
  const belowNormalPercent =
    verdict === 'low' && verdictAmount
      ? Math.round((verdictAmount / (price + verdictAmount)) * 100)
      : null;
  const level: DealLevel | null =
    verdict === 'low'
      ? 'deal'
      : verdict === 'high'
        ? 'high'
        : verdict === 'normal'
          ? 'normal'
          : lowestSeen
            ? 'deal'
            : null;
  return { level, belowNormalPercent, lowestSeen, aboveLowestPercent };
}

export type FlightInputError =
  | 'place_missing'
  | 'same_place'
  | 'date_missing'
  | 'date_past'
  | 'return_before'
  | 'trip_too_long'
  | 'flex'
  | 'passengers';

/** What the add form checks before asking the backend. `today` is `YYYY-MM-DD`. */
export function validateFlight(input: AddFlightInput, today: string): FlightInputError | null {
  if (!input.origin.trim() || !input.destination.trim()) return 'place_missing';
  if (input.origin.trim().toLowerCase() === input.destination.trim().toLowerCase())
    return 'same_place';
  if (!input.departDate || (input.returnDate !== null && !input.returnDate)) return 'date_missing';
  if (input.departDate < today) return 'date_past';
  if (input.returnDate !== null) {
    const trip = daysBetween(input.departDate, input.returnDate);
    if (trip < 1) return 'return_before';
    if (trip > 60) return 'trip_too_long';
  }
  if (!Number.isInteger(input.flexDays) || input.flexDays < 0 || input.flexDays > MAX_FLEX_DAYS)
    return 'flex';
  if (!(input.passengers >= 1 && input.passengers <= 9)) return 'passengers';
  return null;
}
