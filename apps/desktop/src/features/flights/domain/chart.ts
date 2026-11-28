import { pickDay, type FlightCheck } from '@/domain';

/** A chart row: the check's time, the chosen price and each departure date's price (`d0`, `d1`…), in reais. */
export type ChartRow = { at: number; best: number | null } & Record<`d${number}`, number | null>;

/** One row per check. Dates are keyed by their position in the window, so a line follows one departure date. */
export function chartRows(
  checks: FlightCheck[],
  dates: string[],
  targetDate: string | null,
): ChartRow[] {
  return checks.map((check) => {
    const row: ChartRow = { at: Date.parse(check.at), best: null };
    const chosen = pickDay(check.days, targetDate)?.pick.fare?.price;
    row.best = chosen === undefined ? null : chosen / 100;
    dates.forEach((date, i) => {
      const fare = check.days.find((d) => d.departDate === date)?.fare;
      row[`d${i}`] = fare ? fare.price / 100 : null;
    });
    return row;
  });
}
