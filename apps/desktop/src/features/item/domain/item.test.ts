import { describe, expect, it } from 'vitest';

import type { Candidate, CheckEntry, Offer } from '@/domain';

import {
  hostTrust,
  preTicked,
  bestOffer,
  chartPoints,
  lowestPoint,
  periodStats,
  priceVerdict,
  readRate,
  recentFailures,
  withStores,
} from './item';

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

describe('periodStats', () => {
  it('summarises the seen prices and ignores gaps', () => {
    const stats = periodStats([
      { at: 1, price: 100 },
      { at: 2, price: null },
      { at: 3, price: 80 },
      { at: 4, price: 90 },
    ]);
    expect(stats).toEqual({ min: 80, max: 100, avg: 90, change: -0.1 });
  });

  it('is null when nothing was seen', () => {
    expect(periodStats([{ at: 1, price: null }])).toBeNull();
  });
});

describe('readRate', () => {
  it('ignores missed checks', () => {
    const check = (outcome: CheckEntry['outcome'], h: number): CheckEntry => ({
      at: at(h),
      outcome,
    });
    expect(
      readRate([check('read', 3), check('read', 2), check('blocked', 1), check('missed', 0)]),
    ).toEqual({
      read: 2,
      ran: 3,
      rate: 2 / 3,
    });
  });

  it('has no rate when nothing ran', () => {
    expect(readRate([]).rate).toBeNull();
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

describe('preTicked', () => {
  const candidate = (id: string, store: string, price: number | null, match: Candidate['match']) =>
    ({
      id,
      store,
      url: '',
      title: '',
      price,
      seller: null,
      match,
      reasons: [],
      opinion: null,
      hostRecord: { accepted: 0, rejected: 0 },
    }) satisfies Candidate;

  it('ticks the cheapest same product of each store, never a probable one', () => {
    const ticked = preTicked([
      candidate('k1', 'Kabum', 236_805, 'same'),
      candidate('k2', 'Kabum', 209_990, 'same'),
      candidate('k3', 'Kabum', null, 'same'),
      candidate('a1', 'Amazon', 250_000, 'same'),
      candidate('a2', 'Amazon', 199_000, 'probable'),
    ]);
    expect([...ticked].sort()).toEqual(['a1', 'k2']);
  });
});

describe('priceVerdict', () => {
  const now = Date.UTC(2026, 10, 27);
  const series = (days: number[], prices: number[]) =>
    days.map((d, i) => ({
      at: new Date(now - d * 86_400_000).toISOString(),
      price: prices[i] ?? null,
    }));

  it('says nothing without a week and six reads', () => {
    expect(priceVerdict(series([3, 2, 1], [100, 100, 90]), now)).toBeNull();
  });
  it('flags the lowest price of the window', () => {
    const h = series([40, 30, 20, 10, 5, 0], [100, 100, 100, 100, 100, 80]);
    expect(priceVerdict(h, now)).toEqual({ kind: 'lowest', days: 40 });
  });
  it('flags a price that went up and came back as no real discount', () => {
    const h = series([60, 40, 20, 10, 5, 0], [100, 100, 100, 140, 140, 100]);
    expect(priceVerdict(h, now)).toEqual({ kind: 'inflated' });
  });
  it('flags a good and a high price against the median', () => {
    expect(
      priceVerdict(series([50, 40, 30, 20, 10, 0], [100, 100, 90, 100, 100, 94]), now),
    ).toEqual({ kind: 'good' });
    expect(
      priceVerdict(series([50, 40, 30, 20, 10, 0], [100, 100, 90, 100, 100, 112]), now),
    ).toEqual({ kind: 'high' });
  });
});

describe('bestOffer', () => {
  const offer = (
    id: string,
    price: number | null,
    shipping: number | null,
    best = false,
  ): Offer => ({
    id,
    store: id,
    host: `${id}.com.br`,
    url: `https://${id}.com.br/p`,
    status: 'active',
    health: 'healthy',
    price,
    lastSeenAt: null,
    best,
    manual: false,
    shipping,
    history: [],
  });

  it('keeps the backend pick while no shipping was typed', () => {
    const offers = [offer('a', 100_00, null), offer('b', 90_00, null, true)];
    expect(bestOffer(offers)).toEqual({ id: 'b', total: 90_00, byTotal: false });
  });
  it('ranks by price plus shipping once one was typed', () => {
    const offers = [offer('a', 100_00, 0), offer('b', 90_00, 29_90, true)];
    expect(bestOffer(offers)).toEqual({ id: 'a', total: 100_00, byTotal: true });
  });
  it('marks nobody when there is a single store', () => {
    expect(bestOffer([offer('a', 100_00, 0)]).id).toBeNull();
  });
});

describe("learning from the person's decisions", () => {
  it('trusts a store once they accepted nearly all of at least 5, and distrusts one they nearly always discarded', () => {
    expect(hostTrust({ accepted: 4, rejected: 0 })).toBeNull();
    expect(hostTrust({ accepted: 9, rejected: 1 })).toBe('trusted');
    expect(hostTrust({ accepted: 8, rejected: 2 })).toBeNull();
    expect(hostTrust({ accepted: 1, rejected: 5 })).toBe('distrusted');
    expect(hostTrust({ accepted: 2, rejected: 3 })).toBeNull();
  });

  it('ticks a probable result from a trusted store, unless the judge says it is another version', () => {
    const probable = (id: string, store: string, opinion: Candidate['opinion']): Candidate => ({
      id,
      store,
      url: '',
      title: '',
      price: 100,
      seller: null,
      match: 'probable',
      reasons: [],
      opinion,
      hostRecord: store === 'Kabum' ? { accepted: 10, rejected: 0 } : { accepted: 0, rejected: 8 },
    });
    const ticked = preTicked([
      probable('k1', 'Kabum', null),
      probable('a1', 'Amazon', null),
      probable('k2', 'Kabum', { verdict: 'variant', reason: 'outra versão' }),
    ]);
    expect([...ticked]).toEqual(['k1']);
  });
});
