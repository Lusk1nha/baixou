import { healthView } from '@/shared/domain/item-health-view';
import type { WatchItemSummary } from '@/shared/gateway/types';

export const filters = ['all', 'dropping', 'goal', 'attention'] as const;
export type Filter = (typeof filters)[number];

export const isOnGoal = (item: WatchItemSummary) =>
  item.health === 'healthy' &&
  item.price !== null &&
  item.target !== null &&
  item.price <= item.target;

export const droppedThisWeek = (item: WatchItemSummary) =>
  item.price !== null && item.weekAgoPrice !== null && item.price < item.weekAgoPrice;

export const isLowestEver = (item: WatchItemSummary) =>
  item.health === 'healthy' &&
  item.price !== null &&
  item.price === item.lowestPrice &&
  item.sparkline.filter((p) => p !== null).length > 7;

export const needsAttention = (item: WatchItemSummary) => healthView(item.health).needsAttention;

export function matchesFilter(item: WatchItemSummary, filter: Filter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'dropping':
      return droppedThisWeek(item);
    case 'goal':
      return isOnGoal(item);
    case 'attention':
      return needsAttention(item);
  }
}

export function countByFilter(items: WatchItemSummary[]): Record<Filter, number> {
  return Object.fromEntries(
    filters.map((f) => [f, items.filter((i) => matchesFilter(i, f)).length]),
  ) as Record<Filter, number>;
}

/** Trend of the last 30 days, for the sparkline colour. */
export function trendOf(item: WatchItemSummary): 'down' | 'up' | 'flat' {
  const seen = item.sparkline.filter((p) => p !== null);
  const first = seen[0];
  const last = seen.at(-1);
  if (first === undefined || last === undefined || first === last) return 'flat';
  return last < first ? 'down' : 'up';
}

/** On goal first, then the biggest weekly drops; items that need attention or are idle go last. */
export function sortForList(items: WatchItemSummary[]): WatchItemSummary[] {
  const rank = (item: WatchItemSummary) => {
    if (isOnGoal(item)) return 0;
    if (item.health === 'healthy') return 1;
    if (needsAttention(item)) return 2;
    return 3;
  };
  const weekRatio = (item: WatchItemSummary) =>
    item.price !== null && item.weekAgoPrice ? item.price / item.weekAgoPrice : 1;
  return items.toSorted((a, b) => rank(a) - rank(b) || weekRatio(a) - weekRatio(b));
}

export function summaryOf(items: WatchItemSummary[]) {
  const active = items.filter((i) => i.status !== 'paused');
  return {
    watching: active.length,
    droppedThisWeek: items.filter(droppedThisWeek).length,
    onGoal: items.filter(isOnGoal).length,
  };
}

/** Goal suggestions offered when adding an item: a percentage below today's price. */
export const goalOptions = [5, 10, 15] as const;
