import { checkTone, type CheckEntry, type PricePoint } from '@/domain';

export const periods = [7, 30, 90, 0] as const;
export type Period = (typeof periods)[number];

const DAY = 86_400_000;

/** Points inside the period (0 = all), as the chart wants them: time in ms and price in reais. */
export function chartPoints(history: PricePoint[], period: Period, now = Date.now()) {
  const from = period === 0 ? 0 : now - period * DAY;
  return history
    .filter((p) => new Date(p.at).getTime() >= from)
    .map((p) => ({ at: new Date(p.at).getTime(), price: p.price === null ? null : p.price / 100 }));
}

/** Adds one series per store (`s0`, `s1`, …) to the chart rows: the store's last price at each row's time, so the
 * stepped lines read "what each store charged then". `null` before a store's first read or while it was unseen. */
export function withStores(
  rows: { at: number; price: number | null }[],
  stores: { history: PricePoint[] }[],
): ({ at: number; price: number | null } & Record<string, number | null>)[] {
  const series = stores.map((store) =>
    store.history.map((p) => ({ at: new Date(p.at).getTime(), price: p.price })),
  );
  const next = series.map(() => 0);
  return rows.map((row) => {
    const extra: Record<string, number | null> = {};
    series.forEach((points, i) => {
      let k = next[i] ?? 0;
      while (k < points.length && (points[k]?.at ?? Infinity) <= row.at) k += 1;
      next[i] = k;
      const price = points[k - 1]?.price ?? null;
      extra[`s${i}`] = price === null ? null : price / 100;
    });
    return { ...row, ...extra };
  });
}

export function lowestPoint(points: { at: number; price: number | null }[]) {
  let lowest: { at: number; price: number } | null = null;
  for (const p of points) {
    if (p.price !== null && (lowest === null || p.price < lowest.price)) {
      lowest = { at: p.at, price: p.price };
    }
  }
  return lowest;
}

/** The last failures, newest first, with repeats of the same outcome collapsed. */
export function recentFailures(checks: CheckEntry[], limit = 3) {
  const failures: { at: string; outcome: CheckEntry['outcome']; count: number }[] = [];
  for (const check of checks.toReversed()) {
    if (checkTone(check.outcome) !== 'failed') continue;
    const last = failures.at(-1);
    if (last && last.outcome === check.outcome) last.count += 1;
    else failures.push({ ...check, count: 1 });
  }
  return failures.slice(0, limit);
}
