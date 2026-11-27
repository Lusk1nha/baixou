import {
  droppedThisWeek,
  isOnGoal,
  needsAttention as healthNeedsAttention,
  type WatchItemSummary,
} from '@/domain';

export const filters = ['all', 'dropping', 'goal', 'attention'] as const;
export type Filter = (typeof filters)[number];

const needsAttention = (item: WatchItemSummary) => healthNeedsAttention(item.health);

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
