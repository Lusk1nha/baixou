import { describe, expect, it } from 'vitest';

import type { WatchItemSummary } from '@/domain';

import { countByFilter, matchesFilter, sortForList, summaryOf } from './watchlist';

const item = (over: Partial<WatchItemSummary>): WatchItemSummary => ({
  id: 'x',
  name: 'Item',
  store: 'Loja',
  host: 'loja.com',
  url: 'https://loja.com/x',
  category: 'other',
  status: 'active',
  health: 'healthy',
  price: 10_000,
  previousPrice: 10_000,
  weekAgoPrice: 10_000,
  lowestPrice: 10_000,
  target: null,
  sparkline: [10_000, 10_000],
  lastSeenAt: null,
  lastCheckedAt: null,
  offerCount: 1,
  hasImage: false,
  ...over,
});

describe('filters', () => {
  const list = [
    item({ id: 'goal', price: 8_000, weekAgoPrice: 8_000, target: 9_000 }),
    item({ id: 'drop', price: 9_500, weekAgoPrice: 10_000 }),
    item({ id: 'blocked', health: 'blocked' }),
    item({ id: 'paused', health: 'paused', status: 'paused' }),
  ];

  it('counts each filter', () => {
    expect(countByFilter(list)).toEqual({ all: 4, dropping: 1, goal: 1, attention: 1 });
  });

  it('keeps paused items out of "needs attention"', () => {
    expect(matchesFilter(list[3]!, 'attention')).toBe(false);
  });

  it('sorts on goal first and idle items last', () => {
    expect(sortForList(list).map((i) => i.id)).toEqual(['goal', 'drop', 'blocked', 'paused']);
  });

  it('does not count paused items as watching', () => {
    expect(summaryOf(list).watching).toBe(3);
  });
});
