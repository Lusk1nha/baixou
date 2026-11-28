import { describe, expect, it } from 'vitest';

import type { CheckEntry } from '@/domain';

import { chartPoints, lowestPoint, recentFailures, withStores } from './item';

const at = (hoursAgo: number) =>
  new Date(Date.UTC(2026, 10, 27) - hoursAgo * 3_600_000).toISOString();

describe('recentFailures', () => {
  it('returns newest first, collapsing repeats and skipping reads and gaps', () => {
    const checks: CheckEntry[] = [
      { at: at(30), outcome: 'network' },
      { at: at(24), outcome: 'read' },
      { at: at(18), outcome: 'missed' },
      { at: at(12), outcome: 'blocked' },
      { at: at(6), outcome: 'blocked' },
      { at: at(0), outcome: 'out_of_stock' },
    ];
    expect(recentFailures(checks)).toEqual([
      { at: at(6), outcome: 'blocked', count: 2 },
      { at: at(30), outcome: 'network', count: 1 },
    ]);
  });
});

describe('chart data', () => {
  const now = Date.UTC(2026, 10, 27);
  const history = [
    { at: new Date(now - 40 * 86_400_000).toISOString(), price: 50_000 },
    { at: new Date(now - 5 * 86_400_000).toISOString(), price: null },
    { at: new Date(now - 1 * 86_400_000).toISOString(), price: 45_090 },
  ];

  it('keeps only the period and converts centavos to reais, keeping gaps', () => {
    expect(chartPoints(history, 30, now).map((p) => p.price)).toEqual([null, 450.9]);
    expect(chartPoints(history, 0, now)).toHaveLength(3);
  });

  it('finds the lowest seen point', () => {
    expect(lowestPoint(chartPoints(history, 0, now))?.price).toBe(450.9);
    expect(lowestPoint([{ at: 1, price: null }])).toBeNull();
  });
});

describe('withStores', () => {
  it("gives each row every store's last price at that time", () => {
    const iso = (ms: number) => new Date(ms).toISOString();
    const rows = [
      { at: 10, price: 500 },
      { at: 20, price: 450 },
      { at: 30, price: 450 },
    ];
    const kabum = {
      history: [
        { at: iso(10), price: 50_000 },
        { at: iso(30), price: 49_000 },
      ],
    };
    const amazon = {
      history: [
        { at: iso(20), price: 45_000 },
        { at: iso(25), price: null },
      ],
    };
    expect(withStores(rows, [kabum, amazon])).toEqual([
      { at: 10, price: 500, s0: 500, s1: null },
      { at: 20, price: 450, s0: 500, s1: 450 },
      { at: 30, price: 450, s0: 490, s1: null },
    ]);
  });
});
