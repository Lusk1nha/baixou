import {
  checkTone,
  type Candidate,
  type CheckEntry,
  type Money,
  type Offer,
  type PricePoint,
} from '@/domain';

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

/** What the person's own past decisions say about a store's probable results (the only ones they judge by hand): with
 * at least 5 decisions, almost always accepted is `trusted` and almost always discarded is `distrusted`. */
export function hostTrust(record: {
  accepted: number;
  rejected: number;
}): 'trusted' | 'distrusted' | null {
  const total = record.accepted + record.rejected;
  if (total < 5) return null;
  if (record.accepted * 10 >= total * 9) return 'trusted';
  if (record.accepted * 5 <= total) return 'distrusted';
  return null;
}

/**
 * Which results the review card ticks before the user does: the same product (proven, or the AI judge says so),
 * but only the cheapest per store; and, once the person has nearly always accepted a store's probable results (at
 * least 5 decisions), that store's probable results too, unless the judge says otherwise. One store often lists the same product several times (other sellers, colours);
 * watching it once is the point (journey of 2026-11-28: three Kabum soundbars all came ticked).
 */
export function preTicked(candidates: Candidate[]): Set<string> {
  const best = new Map<string, Candidate>();
  for (const c of candidates) {
    const proven = c.match === 'same' || c.opinion?.verdict === 'same';
    // A probable result from a store whose probable results the person nearly always accepted starts ticked too.
    const trusted =
      c.match === 'probable' &&
      c.opinion?.verdict !== 'variant' &&
      c.opinion?.verdict !== 'different' &&
      hostTrust(c.hostRecord) === 'trusted';
    if (!proven && !trusted) continue;
    const kept = best.get(c.store);
    const cheaper =
      c.price !== null && (kept?.price === null || kept === undefined || c.price < kept.price);
    if (!kept || cheaper) best.set(c.store, c);
  }
  return new Set([...best.values()].map((c) => c.id));
}

export type PriceVerdict =
  { kind: 'lowest'; days: number } | { kind: 'inflated' } | { kind: 'good' } | { kind: 'high' };

/** What the current price means against the last 90 days of seen prices. Needs a week of history and 6 reads,
 * otherwise there is nothing honest to say. `inflated`: the price jumped 15% over its median in the last 3 weeks and is
 * back near it, so a "discount" on the store's page is just the old price returning. */
export function priceVerdict(history: PricePoint[], now = Date.now()): PriceVerdict | null {
  const from = now - 90 * DAY;
  const seen = history
    .map((p) => ({ at: new Date(p.at).getTime(), price: p.price }))
    .filter((p): p is { at: number; price: number } => p.price !== null && p.at >= from);
  const first = seen[0];
  const last = seen.at(-1);
  if (!first || !last || seen.length < 6 || last.at - first.at < 7 * DAY) return null;
  const sorted = seen.map((p) => p.price).toSorted((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? last.price;
  const earlier = seen.slice(0, -1).map((p) => p.price);
  if (last.price < Math.min(...earlier) && last.price < median) {
    return { kind: 'lowest', days: Math.round((last.at - first.at) / DAY) };
  }
  const spiked = seen.some((p) => p.at >= now - 21 * DAY && p.price >= median * 1.15);
  if (spiked && last.price <= median * 1.03) return { kind: 'inflated' };
  if (last.price <= median * 0.95) return { kind: 'good' };
  if (last.price >= median * 1.08) return { kind: 'high' };
  return null;
}

/** What the person pays at a store: the price plus the shipping they typed (none typed counts as 0). */
export const totalPrice = (offer: Offer): Money | null =>
  offer.price === null ? null : offer.price + (offer.shipping ?? 0);

/** The best store to buy from. Once any store has a shipping typed, by price plus shipping; otherwise the backend's
 * pick (the lowest price). Only among stores that read fresh, and only when there is more than one store. */
export function bestOffer(offers: Offer[]): {
  id: string | null;
  total: Money | null;
  byTotal: boolean;
} {
  const fresh = offers.filter((o) => o.health === 'healthy' && o.price !== null);
  const byTotal = fresh.some((o) => o.shipping !== null);
  if (!byTotal) {
    const prices = fresh.map((o) => o.price ?? 0);
    return {
      id: offers.find((o) => o.best)?.id ?? null,
      total: prices.length ? Math.min(...prices) : null,
      byTotal,
    };
  }
  const ranked = fresh
    .map((o) => ({ id: o.id, total: totalPrice(o) ?? 0, price: o.price ?? 0 }))
    .toSorted((a, b) => a.total - b.total || a.price - b.price);
  const top = ranked[0];
  return { id: offers.length > 1 ? (top?.id ?? null) : null, total: top?.total ?? null, byTotal };
}
