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

/** One departure date of the window, as the last check saw it. */
export type FlightDay = {
  /** `YYYY-MM-DD`. */
  departDate: string;
  returnDate: string | null;
  /** `null` when that date had no flight passing the filters, or was not read. */
  fare: FlightFare | null;
  /** The cheapest flights the last check listed for this date, cheapest first, filtered-out ones included. */
  options: FlightFare[];
};

/** A route watched over a window of departure dates (Phase 7, docs/SOURCES.md "Flights"). */
export type FlightWatch = {
  id: string;
  /** As the user typed it: a city or an airport code. Google understands city names best (S3). */
  origin: string;
  destination: string;
  /** First and last departure date, `YYYY-MM-DD`, at most `MAX_WINDOW_DAYS` apart. */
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

export type AddFlightInput = Pick<
  FlightWatch,
  'origin' | 'destination' | 'windowStart' | 'windowEnd' | 'tripDays' | 'departAfter' | 'passengers'
>;

/** Each departure date is one search, so the window is capped (S3: one request per date). */
export const MAX_WINDOW_DAYS = 7;
/** An earlier date is worth up to this much more than the window's cheapest (S3: Rome, 1 Oct vs 4 Oct). */
// ponytail: one rule for everyone; a per-flight preference if someone wants the cheapest day regardless.
export const PREFER_EARLY_MARGIN = 0.03;

const DAY_MS = 86_400_000;
const toDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/** Days from `start` to `end`, inclusive (`2027-10-01`..`2027-10-07` → 7). */
export const windowLength = (start: string, end: string) => toDay(end) - toDay(start) + 1;

/** `date` plus `days`, as `YYYY-MM-DD`. */
export const addDays = (date: string, days: number) =>
  new Date((toDay(date) + days) * DAY_MS).toISOString().slice(0, 10);

/**
 * The fare to show and alert on: the earliest date costing at most `PREFER_EARLY_MARGIN` more than the window's
 * cheapest. `cheapest` is that cheapest day, so the screen can say what the earlier date costs.
 */
export function pickDay(days: FlightDay[]): { pick: FlightDay; cheapest: FlightDay } | null {
  const priced = days.flatMap((day) => (day.fare ? [{ day, price: day.fare.price }] : []));
  const cheapest = priced.reduce<(typeof priced)[number] | null>(
    (best, d) => (best === null || d.price < best.price ? d : best),
    null,
  );
  if (!cheapest) return null;
  const limit = cheapest.price * (1 + PREFER_EARLY_MARGIN);
  const pick = priced.find((d) => d.price <= limit) ?? cheapest;
  return { pick: pick.day, cheapest: cheapest.day };
}

export type FlightInputError =
  | 'place_missing'
  | 'same_place'
  | 'date_missing'
  | 'date_past'
  | 'window_reversed'
  | 'window_too_long'
  | 'trip_days'
  | 'passengers';

/** What the add form checks before asking the backend. `today` is `YYYY-MM-DD`. */
export function validateFlight(input: AddFlightInput, today: string): FlightInputError | null {
  if (!input.origin.trim() || !input.destination.trim()) return 'place_missing';
  if (input.origin.trim().toLowerCase() === input.destination.trim().toLowerCase())
    return 'same_place';
  if (!input.windowStart || !input.windowEnd) return 'date_missing';
  if (input.windowStart < today) return 'date_past';
  const length = windowLength(input.windowStart, input.windowEnd);
  if (length < 1) return 'window_reversed';
  if (length > MAX_WINDOW_DAYS) return 'window_too_long';
  if (input.tripDays !== null && !(input.tripDays >= 1 && input.tripDays <= 60)) return 'trip_days';
  if (!(input.passengers >= 1 && input.passengers <= 9)) return 'passengers';
  return null;
}
