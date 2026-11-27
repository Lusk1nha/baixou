import type { CheckEntry, Money, PricePoint } from '@/shared/gateway/types';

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

export function lowestPoint(points: { at: number; price: number | null }[]) {
  let lowest: { at: number; price: number } | null = null;
  for (const p of points) {
    if (p.price !== null && (lowest === null || p.price < lowest.price)) {
      lowest = { at: p.at, price: p.price };
    }
  }
  return lowest;
}

export type CheckTone = 'read' | 'failed' | 'other' | 'missed';

export function checkTone(outcome: CheckEntry['outcome']): CheckTone {
  if (outcome === 'read') return 'read';
  if (outcome === 'missed') return 'missed';
  if (outcome === 'out_of_stock' || outcome === 'suspicious') return 'other';
  return 'failed';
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

export const distanceToGoal = (price: Money | null, target: Money | null) =>
  price === null || target === null ? null : price - target;
