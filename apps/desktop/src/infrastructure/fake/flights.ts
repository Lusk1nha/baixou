import {
  addDays,
  daysBetween,
  pickDay,
  type AddFlightInput,
  type FlightDay,
  type FlightDetail,
  type FlightFare,
  type FlightWatch,
} from '@/domain';

import { HOUR, iso } from './seed';

type Rand = () => number;

const fare = (price: number, airline: string, stops: number, departs: string, arrives: string) =>
  ({ price, airline, stops, departs, arrives }) satisfies FlightFare;

/** A check every 12 h for the last few days, drifting around today's price and ending on it. */
function history(rand: Rand, now: number, price: number, checks = 9) {
  return Array.from({ length: checks }, (_, i) => {
    const drift = i === checks - 1 ? 0 : (rand() - 0.4) * 0.08;
    return {
      at: iso(now - (checks - 1 - i) * 12 * HOUR),
      price: Math.round((price * (1 + drift)) / 100) * 100,
    };
  });
}

const days = (start: string, tripDays: number | null, fares: (FlightFare | null)[]): FlightDay[] =>
  fares.map((f, i) => {
    const departDate = addDays(start, i);
    return {
      departDate,
      returnDate: tripDays === null ? null : addDays(departDate, tripDays),
      outcome: f ? 'read' : 'not_found',
      fare: f,
      // A pricier, earlier flight too, so the page's list of flights has something to show in the demo.
      options: f ? [f, { ...f, price: f.price + 25_000, departs: '09:15', arrives: '23:50' }] : [],
    };
  });

/** The routes of spike S3, with the fares read from Google Flights on 2026-11-28. */
export function seedFlights(rand: Rand, now: number): FlightWatch[] {
  const checked = iso(now - 2 * HOUR);
  return [
    {
      id: 'calama',
      origin: 'São Paulo (GRU)',
      destination: 'Calama (CJC)',
      targetDate: '2027-02-04',
      windowStart: '2027-02-03',
      windowEnd: '2027-02-05',
      tripDays: 6,
      departAfter: '19:00',
      passengers: 1,
      health: 'healthy',
      lastCheckedAt: checked,
      verdict: 'normal',
      verdictAmount: null,
      days: days('2027-02-03', 6, [
        fare(298_400, 'LATAM', 1, '19:30', '06:39'),
        fare(321_200, 'LATAM', 1, '19:30', '06:39'),
        fare(367_900, 'LATAM', 1, '22:45', '07:09'),
      ]),
      history: history(rand, now, 321_200),
    },
    {
      id: 'roma',
      origin: 'São Paulo (GRU)',
      destination: 'Roma (FCO)',
      targetDate: null,
      windowStart: '2027-10-01',
      windowEnd: '2027-10-07',
      tripDays: 10,
      departAfter: null,
      passengers: 1,
      health: 'healthy',
      lastCheckedAt: checked,
      verdict: 'normal',
      verdictAmount: null,
      days: days('2027-10-01', 10, [
        fare(536_400, 'Iberia', 1, '14:10', '15:25'),
        fare(568_000, 'Iberia', 1, '19:30', '15:25'),
        fare(568_000, 'Iberia', 1, '19:30', '15:25'),
        fare(531_400, 'British Airways', 1, '15:30', '15:10'),
        fare(568_000, 'Iberia', 1, '14:10', '11:15'),
        fare(536_400, 'Iberia', 1, '19:30', '15:25'),
        fare(595_400, 'Royal Air Maroc', 1, '00:30', '18:45'),
      ]),
      history: history(rand, now, 536_400),
    },
    {
      id: 'salvador',
      origin: 'São Paulo (GRU)',
      destination: 'Salvador (SSA)',
      targetDate: '2027-01-27',
      windowStart: '2027-01-27',
      windowEnd: '2027-01-27',
      tripDays: null,
      departAfter: null,
      passengers: 1,
      health: 'healthy',
      lastCheckedAt: checked,
      verdict: 'low',
      verdictAmount: 11_600,
      days: days('2027-01-27', null, [fare(31_500, 'Gol', 0, '22:05', '00:25')]),
      history: history(rand, now, 31_500),
    },
  ];
}

const airlines = ['LATAM', 'Gol', 'Azul', 'Iberia', 'TAP', 'Air Europa'];

/** A new watch after its first search: one believable fare per date, some dates with nothing after the time filter. */
export function searchFlight(rand: Rand, now: number, input: AddFlightInput): FlightWatch {
  const start = addDays(input.departDate, -input.flexDays);
  const length = input.flexDays * 2 + 1;
  const tripDays =
    input.returnDate === null ? null : daysBetween(input.departDate, input.returnDate);
  const base = (tripDays === null ? 60_000 : 150_000) + Math.round(rand() * 300_000);
  const fares = Array.from({ length }, () =>
    rand() < 0.12
      ? null
      : fare(
          Math.round((base * (0.9 + rand() * 0.25)) / 100) * 100,
          airlines[Math.floor(rand() * airlines.length)] ?? 'LATAM',
          Math.floor(rand() * 2),
          input.departAfter ?? '09:40',
          '18:05',
        ),
  );
  const wanted = fares[input.flexDays] ?? null;
  return {
    id: `flight-${Math.round(now)}`,
    origin: input.origin,
    destination: input.destination,
    targetDate: input.departDate,
    windowStart: start,
    windowEnd: addDays(input.departDate, input.flexDays),
    tripDays,
    departAfter: input.departAfter,
    passengers: input.passengers,
    health: wanted ? 'healthy' : 'price_not_found',
    lastCheckedAt: iso(now),
    verdict: wanted ? 'normal' : null,
    verdictAmount: null,
    days: days(start, tripDays, fares),
    history: [{ at: iso(now), price: wanted?.price ?? null }],
  };
}

/** The flight page from the card: each history point becomes a check whose dates moved with the chosen price. */
export function flightDetail(flight: FlightWatch): FlightDetail {
  const chosen = pickDay(flight.days, flight.targetDate)?.pick.fare?.price ?? null;
  const checks = flight.history.map((point, i) => {
    const ratio = point.price === null || chosen === null ? 1 : point.price / chosen;
    const last = i === flight.history.length - 1;
    return {
      at: point.at,
      verdict: flight.verdict,
      days: last
        ? flight.days
        : flight.days.map((d, j) => ({
            ...d,
            fare: d.fare && {
              ...d.fare,
              price: Math.round((d.fare.price * ratio * (1 + ((i + j) % 3) * 0.01)) / 100) * 100,
            },
          })),
    };
  });
  const prices = flight.history.flatMap((h) => (h.price === null ? [] : [h.price]));
  const low = prices.at(-1);
  const before = Math.min(...prices.slice(0, -1));
  const alerts =
    low !== undefined && low < before * 0.99
      ? [
          {
            kind: 'new_low' as const,
            at: flight.history.at(-1)?.at ?? '',
            price: low,
            previousPrice: before,
          },
        ]
      : [];
  return { ...flight, checks, alerts };
}
