import { describe, expect, it } from 'vitest';

import { isOnGoal, trendOf, type WatchItemSummary } from './item';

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
  ...over,
});

describe('isOnGoal', () => {
  it('needs a fresh price at or below the target', () => {
    expect(isOnGoal(item({ price: 9_000, target: 9_000 }))).toBe(true);
    expect(isOnGoal(item({ price: 9_100, target: 9_000 }))).toBe(false);
  });

  it('never counts a stale or blocked price', () => {
    expect(isOnGoal(item({ price: 8_000, target: 9_000, health: 'stale' }))).toBe(false);
    expect(isOnGoal(item({ price: 8_000, target: 9_000, health: 'blocked' }))).toBe(false);
  });
});

describe('trendOf', () => {
  it('compares the first and last seen points, skipping gaps', () => {
    expect(trendOf(item({ sparkline: [null, 10_000, null, 9_000] }))).toBe('down');
    expect(trendOf(item({ sparkline: [9_000, 10_000] }))).toBe('up');
    expect(trendOf(item({ sparkline: [null] }))).toBe('flat');
  });
});
