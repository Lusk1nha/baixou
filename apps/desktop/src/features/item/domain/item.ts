import { checkTone, type Candidate, type CheckEntry, type PricePoint } from '@/domain';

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

/** Lowest, average, highest and first-to-last change of the seen prices in a chart period (reais). */
export function periodStats(points: { at: number; price: number | null }[]) {
  const seen = points.flatMap((p) => (p.price === null ? [] : [p.price]));
  const first = seen[0];
  const last = seen.at(-1);
  if (first === undefined || last === undefined) return null;
  return {
    min: Math.min(...seen),
    max: Math.max(...seen),
    avg: seen.reduce((sum, v) => sum + v, 0) / seen.length,
    change: first === 0 ? 0 : (last - first) / first,
  };
}

/** How many of the checks that actually ran read the price. Missed checks (computer off) do not count against it. */
export function readRate(checks: CheckEntry[]) {
  const ran = checks.filter((c) => checkTone(c.outcome) !== 'missed');
  const read = ran.filter((c) => checkTone(c.outcome) === 'read').length;
  return { read, ran: ran.length, rate: ran.length === 0 ? null : read / ran.length };
}

/**
 * Which results the review card ticks before the user does: the same product (proven, or the AI judge says so),
 * but only the cheapest per store. One store often lists the same product several times (other sellers, colours);
 * watching it once is the point (journey of 2026-11-28: three Kabum soundbars all came ticked).
 */
export function preTicked(candidates: Candidate[]): Set<string> {
  const best = new Map<string, Candidate>();
  for (const c of candidates) {
    if (c.match !== 'same' && c.opinion?.verdict !== 'same') continue;
    const kept = best.get(c.store);
    const cheaper =
      c.price !== null && (kept?.price === null || kept === undefined || c.price < kept.price);
    if (!kept || cheaper) best.set(c.store, c);
  }
  return new Set([...best.values()].map((c) => c.id));
}
