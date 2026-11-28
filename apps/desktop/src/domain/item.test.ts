import { describe, expect, it } from 'vitest';

import {
  checkTone,
  distanceToGoal,
  droppedThisWeek,
  isLowestEver,
  isOnGoal,
  trendOf,
  type WatchItemSummary,
} from './item';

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

describe('droppedThisWeek', () => {
  it('is true only when both prices are known and the price is lower', () => {
    expect(droppedThisWeek(item({ price: 900, weekAgoPrice: 1_000 }))).toBe(true);
    expect(droppedThisWeek(item({ price: 1_000, weekAgoPrice: 1_000 }))).toBe(false);
    expect(droppedThisWeek(item({ price: 1_100, weekAgoPrice: 1_000 }))).toBe(false);
    expect(droppedThisWeek(item({ price: null, weekAgoPrice: 1_000 }))).toBe(false);
    expect(droppedThisWeek(item({ price: 900, weekAgoPrice: null }))).toBe(false);
  });
});

describe('isLowestEver', () => {
  const history = [5, 5, 5, 5, 5, 5, 5, 5];
  it('needs a fresh read, the price at the lowest and more than 7 points of history', () => {
    expect(isLowestEver(item({ price: 5, lowestPrice: 5, sparkline: history }))).toBe(true);
    expect(isLowestEver(item({ price: 5, lowestPrice: 5, sparkline: history.slice(1) }))).toBe(
      false,
    );
    expect(isLowestEver(item({ price: 6, lowestPrice: 5, sparkline: history }))).toBe(false);
    expect(
      isLowestEver(item({ price: 5, lowestPrice: 5, sparkline: history, health: 'stale' })),
    ).toBe(false);
  });

  it('does not count gaps as history', () => {
    const gaps = [5, null, 5, null, 5, null, 5, null, 5, null];
    expect(isLowestEver(item({ price: 5, lowestPrice: 5, sparkline: gaps }))).toBe(false);
  });
});

describe('distanceToGoal', () => {
  it('is how far above the goal the price is, negative below it, null when unknown', () => {
    expect(distanceToGoal(10_000, 9_000)).toBe(1_000);
    expect(distanceToGoal(8_000, 9_000)).toBe(-1_000);
    expect(distanceToGoal(null, 9_000)).toBeNull();
    expect(distanceToGoal(9_000, null)).toBeNull();
  });
});

describe('checkTone', () => {
  it('separates reads, machine-off, neutral outcomes and failures', () => {
    expect(checkTone('read')).toBe('read');
    expect(checkTone('missed')).toBe('missed');
    expect(checkTone('out_of_stock')).toBe('other');
    expect(checkTone('suspicious')).toBe('other');
    expect(checkTone('blocked')).toBe('failed');
    expect(checkTone('price_not_found')).toBe('failed');
    expect(checkTone('network')).toBe('failed');
  });
});
