import { describe, expect, it } from 'vitest';

import type { WatchItemSummary } from '@/domain';

import {
  copiedProductLink,
  countByFilter,
  matchesFilter,
  matchesQuery,
  nextSort,
  presetIdOf,
  sortForList,
  sortItems,
  summaryOf,
} from './watchlist';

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

describe('sorting by a column', () => {
  const list = [
    item({ id: 'b', name: 'Banana', price: 3_000, weekAgoPrice: 3_000 }),
    item({ id: 'a', name: 'Água', price: 5_000, weekAgoPrice: 10_000 }),
    item({ id: 'n', name: 'Nada', price: null, weekAgoPrice: null }),
    item({ id: 'c', name: 'Caju', price: 4_000, weekAgoPrice: 2_000 }),
  ];
  const ids = (sort: Parameters<typeof sortItems>[1]) => sortItems(list, sort).map((i) => i.id);

  it('orders names the Brazilian way (accents do not push a name to the end)', () => {
    expect(ids({ key: 'name', dir: 'asc' })).toEqual(['a', 'b', 'c', 'n']);
    expect(ids({ key: 'name', dir: 'desc' })).toEqual(['n', 'c', 'b', 'a']);
  });

  it('puts an item without a price last, ascending or descending', () => {
    expect(ids({ key: 'price', dir: 'asc' })).toEqual(['b', 'c', 'a', 'n']);
    expect(ids({ key: 'price', dir: 'desc' })).toEqual(['a', 'c', 'b', 'n']);
  });

  it('orders by the change against a week ago, biggest drop first when ascending', () => {
    expect(ids({ key: 'week', dir: 'asc' })).toEqual(['a', 'b', 'c', 'n']);
    expect(ids({ key: 'week', dir: 'desc' })).toEqual(['c', 'b', 'a', 'n']);
  });

  it('no sort is the default order, and a header click cycles asc, desc, default', () => {
    expect(ids(null)).toEqual(sortForList(list).map((i) => i.id));
    const asc = nextSort(null, 'price');
    expect(asc).toEqual({ key: 'price', dir: 'asc' });
    const desc = nextSort(asc, 'price');
    expect(desc).toEqual({ key: 'price', dir: 'desc' });
    expect(nextSort(desc, 'price')).toBeNull();
    expect(nextSort(desc, 'name')).toEqual({ key: 'name', dir: 'asc' });
  });

  it('knows which phone preset a sort is', () => {
    expect(presetIdOf(null)).toBe('default');
    expect(presetIdOf({ key: 'price', dir: 'desc' })).toBe('dearest');
    expect(presetIdOf({ key: 'state', dir: 'asc' })).toBeNull();
  });
});

describe('search', () => {
  const café = item({ name: 'Cafeteira Elétrica 220V', store: 'Amazon' });

  it('ignores case and accents, and every word must match', () => {
    expect(matchesQuery(café, 'ELETRICA')).toBe(true);
    expect(matchesQuery(café, 'cafe')).toBe(true);
    expect(matchesQuery(café, '220v cafeteira')).toBe(true);
    expect(matchesQuery(café, 'cafeteira 110v')).toBe(false);
  });

  it('also looks at the store, and an empty search matches everything', () => {
    expect(matchesQuery(café, 'amazon')).toBe(true);
    expect(matchesQuery(café, 'kabum')).toBe(false);
    expect(matchesQuery(café, '   ')).toBe(true);
  });
});

describe('copiedProductLink', () => {
  it('takes one product address and names the store without www', () => {
    expect(copiedProductLink(' https://www.kabum.com.br/produto/123/ps5 ')).toEqual({
      url: 'https://www.kabum.com.br/produto/123/ps5',
      host: 'kabum.com.br',
    });
  });
  it('ignores text, home pages and other schemes', () => {
    for (const text of [
      '',
      'oi tudo bem',
      'https://a.com/x y',
      'https://www.kabum.com.br/',
      'ftp://a.com/x',
      'file:///etc/passwd',
    ])
      expect(copiedProductLink(text)).toBeNull();
  });
});
