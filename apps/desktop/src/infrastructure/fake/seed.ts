import type {
  Alert,
  AlertRule,
  Candidate,
  Category,
  CheckEntry,
  CheckOutcome,
  ItemHealth,
  ItemStatus,
  Money,
  Offer,
  PricePoint,
  WatchItemDetail,
  WatchItemSummary,
} from '@/domain';

import { storeName } from './store-names';

export const DAY = 86_400_000;
export const HOUR = 3_600_000;
const CHECK_EVERY = 6 * HOUR;

/** Deterministic PRNG (mulberry32), so the demo looks the same on every load. */
export function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Rounds to a store-looking price: R$ 3.379,90. */
export const storePrice = (reais: number): Money => Math.max(1, Math.round(reais / 10)) * 1000 - 10;

export const iso = (ms: number) => new Date(ms).toISOString();

type Spec = {
  id: string;
  name: string;
  store: string;
  host: string;
  category: Category;
  days: number;
  start: number;
  end: number;
  noise: number;
  /** [daysAgo, length, depth in reais] */
  dips?: [number, number, number][];
  /** [fromDaysAgo, toDaysAgo] where the computer was off. */
  gaps?: [number, number][];
  target: number | null;
  status?: ItemStatus;
  health?: ItemHealth;
  /** Days without a good read at the end (stale, blocked, out of stock, …). */
  unseenDays?: number;
  /** Other stores of the same product: [host, price difference in reais]. */
  others?: [string, number][];
};

const specs: Spec[] = [
  {
    id: 'ps5',
    name: 'PlayStation 5 Slim Digital 1TB',
    store: 'Kabum',
    host: 'kabum.com.br',
    category: 'console',
    days: 120,
    start: 3899,
    end: 3379,
    noise: 40,
    dips: [[52, 4, 260]],
    gaps: [[23, 21]],
    target: 3400,
  },
  {
    id: 'macbook',
    name: 'MacBook Air 13" M3 8GB 256GB',
    store: 'Kabum',
    host: 'kabum.com.br',
    category: 'laptop',
    days: 90,
    start: 8999,
    end: 7649,
    noise: 90,
    dips: [[40, 3, 500]],
    target: 7200,
    others: [
      ['amazon.com.br', -150],
      ['magazineluiza.com.br', 210],
    ],
  },
  {
    id: 'iphone',
    name: 'iPhone 15 128GB Preto',
    store: 'Amazon',
    host: 'amazon.com.br',
    category: 'phone',
    days: 75,
    start: 4699,
    end: 4399,
    noise: 70,
    target: 3999,
    health: 'stale',
    unseenDays: 2,
  },
  {
    id: 'galaxy',
    name: 'Samsung Galaxy S24 256GB',
    store: 'Mercado Livre',
    host: 'mercadolivre.com.br',
    category: 'phone',
    days: 60,
    start: 4199,
    end: 3449,
    noise: 60,
    target: 3300,
    status: 'broken',
    health: 'blocked',
    unseenDays: 1,
  },
  {
    id: 'tv',
    name: 'Smart TV LG OLED 55" C4',
    store: 'Magazine Luiza',
    host: 'magazineluiza.com.br',
    category: 'tv',
    days: 100,
    start: 5799,
    end: 6099,
    noise: 110,
    dips: [[70, 5, 600]],
    target: 5200,
  },
  {
    id: 'sony',
    name: 'Fone Sony WH-1000XM5',
    store: 'Amazon',
    host: 'amazon.com.br',
    category: 'headphones',
    days: 80,
    start: 2199,
    end: 1799,
    noise: 50,
    target: 1500,
    status: 'broken',
    health: 'price_not_found',
    unseenDays: 1,
  },
  {
    id: 'switch',
    name: 'Nintendo Switch OLED',
    store: 'Amazon',
    host: 'amazon.com.br',
    category: 'console',
    days: 90,
    start: 2399,
    end: 2199,
    noise: 40,
    target: 1999,
    health: 'out_of_stock',
    unseenDays: 4,
  },
  {
    id: 'kindle',
    name: 'Kindle Paperwhite 16GB',
    store: 'Amazon',
    host: 'amazon.com.br',
    category: 'reader',
    days: 50,
    start: 999,
    end: 949,
    noise: 20,
    target: 850,
    status: 'paused',
    health: 'paused',
    unseenDays: 6,
  },
];

function buildHistory(spec: Spec, now: number, rand: () => number): PricePoint[] {
  const points: PricePoint[] = [];
  let shelf = spec.start;
  for (let daysAgo = spec.days; daysAgo >= 0; daysAgo--) {
    const at = now - daysAgo * DAY - 3 * HOUR;
    const off = spec.gaps?.some(([from, to]) => daysAgo <= from && daysAgo >= to) ?? false;
    const unseen = daysAgo < (spec.unseenDays ?? 0);
    // stores reprice every few days, not daily: the shelf price moves in steps
    const t = 1 - daysAgo / spec.days;
    if (rand() < 0.22) {
      shelf = spec.start + (spec.end - spec.start) * t + (rand() - 0.5) * 2 * spec.noise;
    }
    if (off || unseen) {
      points.push({ at: iso(at), price: null });
      continue;
    }
    let reais = shelf;
    for (const [dipAgo, length, depth] of spec.dips ?? []) {
      if (daysAgo <= dipAgo && daysAgo > dipAgo - length) reais -= depth;
    }
    // the last two days tell a clear story: the latest move goes the way of the trend
    const trend = Math.sign(spec.end - spec.start) || -1;
    if (daysAgo === 1) reais = spec.end - trend * Math.max(spec.noise, 50);
    if (daysAgo === 0) reais = spec.end;
    points.push({ at: iso(at), price: storePrice(reais) });
  }
  return points;
}

function failureFor(health: ItemHealth): CheckOutcome | 'missed' {
  switch (health) {
    case 'blocked':
      return 'blocked';
    case 'price_not_found':
      return 'price_not_found';
    case 'out_of_stock':
      return 'out_of_stock';
    case 'stale':
      return 'network';
    case 'paused':
      return 'missed';
    default:
      return 'read';
  }
}

function buildChecks(spec: Spec, health: ItemHealth, now: number): CheckEntry[] {
  const checks: CheckEntry[] = [];
  const failing = Math.ceil(((spec.unseenDays ?? 0) * DAY) / CHECK_EVERY);
  for (let slot = 29; slot >= 0; slot--) {
    const at = now - slot * CHECK_EVERY - HOUR;
    const daysAgo = Math.floor((slot * CHECK_EVERY) / DAY);
    const off = spec.gaps?.some(([from, to]) => daysAgo <= from && daysAgo >= to) ?? false;
    let outcome: CheckOutcome | 'missed' = off ? 'missed' : 'read';
    if (slot < failing) outcome = failureFor(health);
    checks.push({ at: iso(at), outcome });
  }
  return checks;
}

function rulesFor(spec: Spec, health: ItemHealth): AlertRule[] {
  const rules: AlertRule[] = [];
  if (spec.target !== null) {
    rules.push({
      id: `${spec.id}-target`,
      kind: 'below_target',
      enabled: true,
      target: storePrice(spec.target),
    });
  }
  rules.push({ id: `${spec.id}-low`, kind: 'new_low', enabled: true });
  rules.push({
    id: `${spec.id}-drop`,
    kind: 'drop_percent',
    enabled: false,
    percent: 10,
    windowDays: 30,
  });
  if (health === 'out_of_stock') {
    rules.push({ id: `${spec.id}-stock`, kind: 'back_in_stock', enabled: true });
  }
  return rules;
}

/** Derives the list fields from the full history, the same way the backend's watchlist query will. The shown
 * store is the one with the best price; with more than one store, that offer is marked. */
export function summarise(base: Omit<WatchItemDetail, keyof DerivedFields>): WatchItemDetail {
  const priced = base.offers.filter((o) => o.price !== null);
  const best = priced.reduce<Offer | undefined>(
    (min, o) => (min === undefined || (o.price ?? 0) < (min.price ?? 0) ? o : min),
    undefined,
  );
  const shown = best ?? base.offers[0];
  const many = base.offers.length > 1;
  return {
    ...base,
    ...(shown ? { store: shown.store, host: shown.host, url: shown.url } : {}),
    offers: base.offers.map((o) => ({
      ...o,
      best: many && o.id === best?.id && base.health === 'healthy',
    })),
    ...derive(base.history, base.checks, base.rules),
    offerCount: base.offers.length,
    hasImage: false,
  };
}

/** The best price over time, like the backend: after each read, the lowest last price among the stores. A store
 * with no price at that moment (computer off, blocked) does not count. */
export function bestSeries(offers: Offer[]): PricePoint[] {
  const reads = offers
    .flatMap((o) => o.history.map((p) => ({ ...p, offer: o.id })))
    .toSorted((a, b) => a.at.localeCompare(b.at));
  const last = new Map<string, Money | null>();
  return reads.flatMap((read, i) => {
    last.set(read.offer, read.price);
    // one point per moment: stores read at the same time collapse into one
    if (reads[i + 1]?.at === read.at) return [];
    const prices = [...last.values()].filter((p) => p !== null);
    return [{ at: read.at, price: prices.length ? Math.min(...prices) : null }];
  });
}

type DerivedFields = Pick<
  WatchItemSummary,
  | 'price'
  | 'previousPrice'
  | 'weekAgoPrice'
  | 'lowestPrice'
  | 'target'
  | 'sparkline'
  | 'lastSeenAt'
  | 'lastCheckedAt'
  | 'offerCount'
  | 'hasImage'
>;

function derive(
  history: PricePoint[],
  checks: CheckEntry[],
  rules: AlertRule[],
): Omit<DerivedFields, 'offerCount' | 'hasImage'> {
  const seen = history.filter((p): p is { at: string; price: Money } => p.price !== null);
  const last = seen.at(-1);
  const weekAgoAt = Date.now() - 7 * DAY;
  const weekAgo = seen.filter((p) => new Date(p.at).getTime() <= weekAgoAt).at(-1);
  const target = rules.find((r) => r.kind === 'below_target' && r.enabled);
  return {
    price: last?.price ?? null,
    previousPrice: seen.at(-2)?.price ?? null,
    weekAgoPrice: weekAgo?.price ?? null,
    lowestPrice: seen.length ? Math.min(...seen.map((p) => p.price)) : null,
    target: target?.kind === 'below_target' ? target.target : null,
    sparkline: history.slice(-30).map((p) => p.price),
    lastSeenAt: last?.at ?? null,
    lastCheckedAt: checks.filter((c) => c.outcome !== 'missed').at(-1)?.at ?? null,
  };
}

export function seedItems(now: number): WatchItemDetail[] {
  const rand = random(42);
  return specs.map((spec) => {
    const health = spec.health ?? 'healthy';
    const main = buildHistory(spec, now, rand);
    const checks = buildChecks(spec, health, now);
    const stores: [string, number][] = [[spec.host, 0], ...(spec.others ?? [])];
    const offers: Offer[] = stores.map(([host, delta], i) => {
      const history = main.map((p) => ({
        at: p.at,
        price: p.price === null || delta === 0 ? p.price : storePrice(p.price / 100 + delta),
      }));
      const seen = history.filter((p) => p.price !== null).at(-1);
      return {
        id: `${spec.id}-offer-${i}`,
        store: i === 0 ? spec.store : storeName(host),
        host,
        url: `https://www.${host}/produto/${spec.id}`,
        status: spec.status === 'broken' ? 'broken' : 'active',
        health,
        price: seen?.price ?? null,
        lastSeenAt: seen?.at ?? null,
        best: false,
        manual: false,
        shipping: null,
        history,
      };
    });
    const history = bestSeries(offers);
    return summarise({
      id: spec.id,
      name: spec.name,
      store: spec.store,
      host: spec.host,
      url: `https://www.${spec.host}/produto/${spec.id}`,
      category: spec.category,
      status: spec.status ?? 'active',
      health,
      createdAt: iso(now - spec.days * DAY),
      history,
      checks,
      rules: rulesFor(spec, health),
      offers,
      candidates: spec.id === 'tv' ? tvCandidates(offers[0]?.price ?? 0) : [],
      searchedAt: iso(now - 2 * DAY),
    });
  });
}

/** What a search in other stores found for the TV, one of each verdict, so the review card shows on load. */
function tvCandidates(price: Money): Candidate[] {
  const around = (share: number) => storePrice(((price / 100) * share) | 0);
  return [
    {
      id: 'tv-kabum',
      store: 'Kabum',
      url: 'https://www.kabum.com.br/produto/tv-lg-oled55c4',
      title: 'Smart TV LG OLED evo C4 55" 4K 120Hz webOS OLED55C4PSA',
      price: around(0.96),
      seller: null,
      match: 'same',
      reasons: ['gtin_search'],
      opinion: null,
      hostRecord: { accepted: 0, rejected: 0 },
    },
    {
      id: 'tv-amazon',
      store: 'Amazon',
      url: 'https://www.amazon.com.br/dp/B0TVLGC455',
      title: 'LG Smart TV OLED evo C4 55 polegadas 4K, 144Hz, Alexa',
      price: around(1.02),
      seller: null,
      match: 'probable',
      reasons: ['title_similar'],
      opinion: {
        verdict: 'same',
        reason: 'Mesma TV OLED C4 de 55"; os 144Hz são o modo de jogo que a Amazon cita.',
      },
      // Demo: the person accepted this store's probable results almost every time.
      hostRecord: { accepted: 9, rejected: 1 },
    },
    {
      id: 'tv-65',
      store: 'Amazon',
      url: 'https://www.amazon.com.br/dp/B0TVLGC465',
      title: 'LG Smart TV OLED evo C4 65" 4K 120Hz',
      price: around(1.45),
      seller: null,
      match: 'different',
      reasons: ['inch_conflict'],
      opinion: null,
      hostRecord: { accepted: 0, rejected: 0 },
    },
    {
      id: 'tv-wall',
      store: 'Kabum',
      url: 'https://www.kabum.com.br/produto/suporte-tv-55',
      title: 'Suporte de parede para TV LG OLED 55", articulado',
      price: 18_990,
      seller: 'Loja Parceira',
      match: 'different',
      reasons: ['accessory'],
      opinion: null,
      hostRecord: { accepted: 0, rejected: 0 },
    },
  ];
}

export function seedAlerts(items: WatchItemDetail[], now: number): Alert[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const alert = (
    id: string,
    itemId: string,
    kind: Alert['kind'],
    hoursAgo: number,
    seen: boolean,
  ): Alert[] => {
    const item = byId.get(itemId);
    if (!item) return [];
    return [
      {
        id,
        itemId,
        itemName: item.name,
        store: item.store,
        kind,
        price: kind === 'item_broken' ? null : item.price,
        previousPrice: kind === 'item_broken' ? null : item.weekAgoPrice,
        createdAt: iso(now - hoursAgo * HOUR),
        seen,
        subject: 'item',
      },
    ];
  };
  return [
    ...alert('a1', 'ps5', 'below_target', 3, false),
    ...alert('a2', 'macbook', 'new_low', 20, false),
    // A flight watch's new low (spike S3's GRU→Salvador): same feed, links to the flights screen.
    {
      id: 'a-flight',
      itemId: 'salvador',
      itemName: 'São Paulo (GRU) → Salvador (SSA)',
      store: '',
      kind: 'new_low',
      price: 31_500,
      previousPrice: 34_800,
      createdAt: iso(now - 6 * HOUR),
      seen: false,
      subject: 'flight',
    },
    ...alert('a3', 'galaxy', 'item_broken', 26, false),
    ...alert('a4', 'tv', 'drop_percent', 24 * 3 + 5, true),
    ...alert('a5', 'ps5', 'new_low', 24 * 6, true),
  ];
}
