import {
  guessCategory,
  type Alert,
  type Candidate,
  type DemoScenario,
  type Diagnostics,
  type Gateway,
  type LinkPreview,
  type Settings,
  type StoreHealth,
  type WatchItemDetail,
  type WatchItemSummary,
} from '@/domain';

import { flightDetail, searchFlight, seedFlights } from './flights';
import { demoControls } from './scenario';
import {
  bestSeries,
  HOUR,
  iso,
  random,
  seedAlerts,
  seedItems,
  storePrice,
  summarise,
} from './seed';
import { storeName } from './store-names';

function nameFromUrl(url: URL): string {
  const slug = url.pathname
    .split('/')
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0];
  if (!slug) return 'Produto sem nome';
  const words = decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1, 60);
}

const toSummary = ({
  history: _h,
  checks: _c,
  rules: _r,
  createdAt: _a,
  offers: _o,
  candidates: _cd,
  searchedAt: _s,
  ...summary
}: WatchItemDetail) => summary satisfies WatchItemSummary;

/** Adapter: an in-memory backend with believable data, deterministic (fixed seed), for `pnpm dev:web` and tests. */
export function createFakeGateway(scenario: DemoScenario): Gateway {
  const now = Date.now();
  const rand = random(7);
  let items: WatchItemDetail[] = scenario === 'empty' ? [] : seedItems(now);
  let alerts: Alert[] = scenario === 'empty' ? [] : seedAlerts(items, now);
  let flights = scenario === 'empty' ? [] : seedFlights(rand, now);
  /** What `subscribe` registered: told when something changes on its own (a background search). */
  const listeners = new Set<() => void>();
  if (scenario === 'healthy') {
    items = items.map((i) =>
      i.health === 'healthy' ? i : { ...i, health: 'healthy', status: 'active' },
    );
    alerts = alerts.filter((a) => a.kind !== 'item_broken');
  }
  const pausedStores = new Set<string>();
  let settings: Settings = {
    checkIntervalHours: 6,
    desktopNotifications: true,
    telegram: { bot: null, chat: null },
    judge: { enabled: false, endpoint: null, model: null, hasKey: false },
    startWithSystem: true,
    closeToTray: true,
    quietHours: true,
    productImages: true,
    pelando: true,
  };

  let telegramLooks = 0;

  const latency = scenario === 'slow' ? 2500 : 250;
  const wait = <T>(value: T): Promise<T> =>
    new Promise((resolve, reject) => {
      setTimeout(
        () =>
          scenario === 'error'
            ? reject(new Error('fake.unavailable'))
            : resolve(structuredClone(value)),
        latency + rand() * 200,
      );
    });

  const find = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) throw new Error('item.not_found');
    return item;
  };
  const replace = (next: WatchItemDetail) => {
    items = items.map((i) => (i.id === next.id ? next : i));
    return next;
  };

  /** Candidates the user accepted or rejected: a new search does not bring them back. */
  const gone = new Set<string>();

  /** What a search in other stores finds for an item: one store it is not in yet (same), a look-alike
   * (probable) and an accessory. Applied at once; callers add the waits. */
  function searchOtherStores(id: string): WatchItemDetail {
    const item = find(id);
    const taken = new Set(item.offers.map((o) => o.host));
    const host = ['kabum.com.br', 'amazon.com.br', 'casasbahia.com.br'].find((h) => !taken.has(h));
    const base = item.price ?? 100_000;
    const candidates: Candidate[] = host
      ? [
          {
            id: `${id}-found-${host}`,
            store: storeName(host),
            url: `https://www.${host}/produto/${id}`,
            title: item.name,
            price: storePrice((base / 100) * 0.97),
            seller: null,
            match: 'same',
            reasons: ['mpn_equal'],
            opinion: null,
            hostRecord: { accepted: 0, rejected: 0 },
          },
          {
            id: `${id}-found-similar`,
            store: 'Casas Bahia',
            url: `https://www.casasbahia.com.br/produto/${id}-similar`,
            title: `${item.name} - Vitrine`,
            price: storePrice((base / 100) * 0.81),
            seller: 'Outlet Parceiro',
            match: 'probable',
            reasons: ['title_similar', 'price_outlier'],
            opinion: settings.judge.enabled
              ? { verdict: 'different', reason: 'Vitrine é produto de mostruário, não novo.' }
              : null,
            // Demo: the person usually discards this store's probable results.
            hostRecord: { accepted: 0, rejected: 6 },
          },
          {
            id: `${id}-found-case`,
            store: storeName(host),
            url: `https://www.${host}/produto/capa-${id}`,
            title: `Capa protetora para ${item.name}`,
            price: 8_990,
            seller: null,
            match: 'different',
            reasons: ['accessory'],
            opinion: null,
            hostRecord: { accepted: 0, rejected: 0 },
          },
        ]
      : [];
    const known = new Set(item.candidates.map((c) => c.id));
    return replace({
      ...item,
      candidates: [
        ...item.candidates,
        ...candidates.filter((c) => !known.has(c.id) && !gone.has(c.id)),
      ],
      searchedAt: iso(Date.now()),
    });
  }

  /** Adds a store to the item at `price`, as if its page had just been read. */
  function watchStore(
    item: WatchItemDetail,
    url: URL,
    price: number,
    manual = false,
  ): WatchItemDetail {
    const host = url.hostname.replace(/^www\./, '');
    const at = iso(Date.now());
    const offers = [
      ...item.offers,
      {
        id: `offer-${at}`,
        store: storeName(host),
        host,
        url: url.toString(),
        status: 'active' as const,
        health: 'healthy' as const,
        price,
        lastSeenAt: at,
        best: false,
        manual,
        shipping: null,
        history: [{ at, price }],
      },
    ];
    return summarise({ ...item, offers, history: bestSeries(offers) });
  }

  return {
    listItems: () =>
      wait(items.filter((i) => i.status !== 'archived' && i.status !== 'bought').map(toSummary)),

    getItem: (id) => wait(find(id)),

    previewLink: async (raw) => {
      let url: URL;
      try {
        url = new URL(raw.trim());
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('scheme');
      } catch {
        return wait<LinkPreview>({ ok: false, url: raw, reason: 'invalid_link' });
      }
      const host = url.hostname.replace(/^www\./, '');
      if (host.includes('mercadolivre'))
        return wait<LinkPreview>({ ok: false, url: raw, reason: 'unsupported' });
      if (raw.includes('sem-preco')) {
        return wait<LinkPreview>({ ok: false, url: raw, reason: 'price_not_found' });
      }
      const name = nameFromUrl(url);
      const price = storePrice(199 + rand() * 4800);
      return wait<LinkPreview>({
        ok: true,
        url: url.toString(),
        name,
        store: storeName(host),
        host,
        category: guessCategory(name),
        price,
        suggestedTarget: storePrice((price * 0.9) / 100),
      });
    },

    addItem: async (input) => {
      const url = new URL(input.url);
      const host = url.hostname.replace(/^www\./, '');
      const at = iso(Date.now());
      const price = storePrice(199 + rand() * 4800);
      const item = summarise({
        id: `item-${Date.now()}`,
        name: input.name,
        store: storeName(host),
        host,
        url: input.url,
        category: guessCategory(input.name),
        status: 'active',
        health: 'healthy',
        createdAt: at,
        history: [{ at, price }],
        offers: [
          {
            id: `offer-${at}`,
            store: storeName(host),
            host,
            url: input.url,
            status: 'active',
            health: 'healthy',
            price,
            lastSeenAt: at,
            best: false,
            manual: false,
            shipping: null,
            history: [{ at, price }],
          },
        ],
        checks: [{ at, outcome: 'read' }],
        candidates: [],
        searchedAt: null,
        rules: [
          ...(input.target === null
            ? []
            : [
                {
                  id: `t-${at}`,
                  kind: 'below_target' as const,
                  enabled: true,
                  target: input.target,
                },
              ]),
          { id: `l-${at}`, kind: 'new_low', enabled: true },
        ],
      });
      items = [item, ...items];
      // Like the real one: the other stores are searched in the background, then the screen is told.
      setTimeout(() => {
        searchOtherStores(item.id);
        for (const listener of listeners) listener();
      }, 5000);
      return wait(toSummary(item));
    },

    checkNow: async (id) => {
      const item = find(id);
      const at = iso(Date.now());
      if (item.health !== 'healthy' && item.health !== 'stale') {
        const outcome = item.health === 'paused' ? 'read' : (item.checks.at(-1)?.outcome ?? 'read');
        const checks = [...item.checks.slice(1), { at, outcome }];
        return wait(toSummary(replace({ ...item, checks, lastCheckedAt: at })));
      }
      const offers = item.offers.map((o) => {
        const drift = Math.round((rand() - 0.6) * 0.03 * (o.price ?? 0));
        const price = storePrice(((o.price ?? item.price ?? 0) + drift) / 100);
        return {
          ...o,
          health: 'healthy' as const,
          price,
          lastSeenAt: at,
          history: [...o.history, { at, price }],
        };
      });
      const next = summarise({
        ...item,
        health: 'healthy',
        offers,
        history: bestSeries(offers),
        checks: [...item.checks.slice(1), { at, outcome: 'read' }],
      });
      return wait(toSummary(replace(next)));
    },

    // Like the real backend: Mercado Livre and "sem-preco" links read no price; a link already watched is refused.
    addOffer: async (id, raw, typed) => {
      const item = find(id);
      const url = new URL(raw.trim());
      const host = url.hostname.replace(/^www\./, '');
      await wait(undefined);
      if (item.offers.some((o) => o.url === url.toString())) throw new Error('offer.duplicate');
      if (typed !== undefined) return wait(replace(watchStore(item, url, typed, true)));
      if (host.includes('mercadolivre') || raw.includes('sem-preco')) {
        throw new Error('link.not_readable');
      }
      const price = storePrice(((item.price ?? 100_000) / 100) * (0.92 + rand() * 0.16));
      return wait(replace(watchStore(item, url, price)));
    },

    // A search finds the item at a store it is not in yet (same), a look-alike (probable) and an accessory.
    findOffers: async (id) => {
      find(id);
      await wait(undefined);
      await wait(undefined);
      return wait(searchOtherStores(id));
    },

    acceptCandidate: async (id, candidateId) => {
      const item = find(id);
      const candidate = item.candidates.find((c) => c.id === candidateId);
      if (!candidate) throw new Error('item.not_found');
      await wait(undefined);
      gone.add(candidateId);
      const next = watchStore(item, new URL(candidate.url), candidate.price ?? item.price ?? 0);
      return wait(
        replace({ ...next, candidates: item.candidates.filter((c) => c.id !== candidateId) }),
      );
    },

    rejectCandidate: async (id, candidateId) => {
      const item = find(id);
      gone.add(candidateId);
      return wait(
        replace({ ...item, candidates: item.candidates.filter((c) => c.id !== candidateId) }),
      );
    },

    dropOffer: async (id, offerId) => {
      const item = find(id);
      await wait(undefined);
      if (item.offers.length === 1) throw new Error('offer.last');
      const offers = item.offers.filter((o) => o.id !== offerId);
      return wait(replace(summarise({ ...item, offers, history: bestSeries(offers) })));
    },

    setOfferPrice: async (id, offerId, price) => {
      const item = find(id);
      await wait(undefined);
      const at = iso(Date.now());
      const offers = item.offers.map((o) =>
        o.id === offerId
          ? {
              ...o,
              price,
              lastSeenAt: at,
              status: 'active' as const,
              health: 'healthy' as const,
              history: [...o.history, { at, price }],
            }
          : o,
      );
      return wait(replace(summarise({ ...item, offers, history: bestSeries(offers) })));
    },

    setOfferShipping: async (id, offerId, shipping) => {
      const item = find(id);
      await wait(undefined);
      const offers = item.offers.map((o) => (o.id === offerId ? { ...o, shipping } : o));
      return wait(replace(summarise({ ...item, offers })));
    },

    manualSearches: async (id) => {
      const item = find(id);
      const stores = [
        { host: 'amazon.com.br', store: 'Amazon' },
        { host: 'mercadolivre.com.br', store: 'Mercado Livre' },
        { host: 'magazineluiza.com.br', store: 'Magazine Luiza' },
        { host: 'casasbahia.com.br', store: 'Casas Bahia' },
      ];
      if (settings.pelando) stores.push({ host: 'pelando.com.br', store: 'Pelando' });
      return wait(stores.filter((s) => !item.offers.some((o) => o.host.endsWith(s.host))));
    },

    openManualSearch: async () => wait(undefined),

    setPaused: async (id, paused) => {
      const item = find(id);
      replace({
        ...item,
        status: paused ? 'paused' : 'active',
        health: paused ? 'paused' : item.price === null ? 'stale' : 'healthy',
      });
      return wait(undefined);
    },

    archiveItem: async (id) => {
      replace({ ...find(id), status: 'archived' });
      return wait(undefined);
    },

    markBought: async (id) => {
      replace({ ...find(id), status: 'bought' });
      return wait(undefined);
    },

    updateRules: async (id, rules) => {
      replace(summarise({ ...find(id), rules }));
      return wait(undefined);
    },

    listFlights: () => wait(flights.toSorted((a, b) => a.windowStart.localeCompare(b.windowStart))),

    getFlight: async (id) => {
      const flight = flights.find((f) => f.id === id);
      if (!flight) {
        await wait(undefined);
        throw new Error('item.not_found');
      }
      return wait(flightDetail(flight));
    },

    // Like the real one: saved at once, searched in the background, then the screen is told to refresh.
    addFlight: async (input) => {
      const searched = searchFlight(rand, Date.now(), input);
      const pending = {
        ...searched,
        health: 'stale' as const,
        lastCheckedAt: null,
        verdict: null,
        days: [],
        history: [],
      };
      flights = [...flights, pending];
      setTimeout(() => {
        flights = flights.map((f) => (f.id === searched.id ? searched : f));
        for (const listener of listeners) listener();
      }, 4000);
      return wait(pending);
    },

    archiveFlight: async (id) => {
      flights = flights.filter((f) => f.id !== id);
      return wait(undefined);
    },

    listAlerts: () => wait(alerts.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))),

    markAlertsSeen: async () => {
      alerts = alerts.map((a) => ({ ...a, seen: true }));
      return wait(undefined);
    },

    listStores: async () => {
      const byHost = new Map<string, WatchItemDetail[]>();
      for (const item of items) byHost.set(item.host, [...(byHost.get(item.host) ?? []), item]);
      const result: StoreHealth[] = [...byHost].map(([host, list]) => {
        const checks = list.flatMap((i) => i.checks).filter((c) => c.outcome !== 'missed');
        const good = checks.filter((c) => c.outcome === 'read' || c.outcome === 'out_of_stock');
        const blocked = list.some((i) => i.health === 'blocked');
        return {
          host,
          store: list[0]?.store ?? host,
          items: list.length,
          successRate: checks.length ? good.length / checks.length : 1,
          rung: blocked ? 2 : 1,
          state: pausedStores.has(host) ? 'paused' : blocked ? 'blocked' : 'ok',
        };
      });
      return wait(result.toSorted((a, b) => a.store.localeCompare(b.store)));
    },

    retryStore: async () => wait(undefined),

    pauseStore: async (host) => {
      pausedStores.add(host);
      return wait(undefined);
    },

    getSettings: () => wait(settings),

    updateSettings: async (patch) => {
      settings = { ...settings, ...patch };
      return wait(settings);
    },

    // A token shaped like BotFather's works; the first "Já mandei" finds no message yet, so both setup states show.
    connectTelegram: async (token) => {
      if (!/^\d+:[\w-]{20,}$/.test(token.trim())) {
        await wait(undefined);
        throw new Error('notify.telegram_unauthorized');
      }
      settings = { ...settings, telegram: { bot: 'baixou_demo_bot', chat: null } };
      telegramLooks = 0;
      return wait(settings.telegram);
    },
    findTelegramChat: async () => {
      telegramLooks += 1;
      if (telegramLooks === 1) {
        await wait(undefined);
        throw new Error('notify.telegram_no_message');
      }
      settings = { ...settings, telegram: { ...settings.telegram, chat: 'Lucas' } };
      return wait(settings.telegram);
    },
    disconnectTelegram: async () => {
      settings = { ...settings, telegram: { bot: null, chat: null } };
      return wait(settings.telegram);
    },

    // The local Ollama address answers with two models; any other needs a key; a non-http one is not an endpoint.
    listJudgeModels: async (endpoint, key) => {
      await wait(undefined);
      if (!/^https?:\/\//.test(endpoint.trim())) throw new Error('judge.not_found');
      if (endpoint.includes(':11434')) return ['gemma3:4b', 'qwen2.5:3b'];
      if (!key.trim()) throw new Error('judge.unauthorized');
      return ['gpt-4.1-nano'];
    },
    enableJudge: async (endpoint, model, key) => {
      settings = {
        ...settings,
        judge: { enabled: true, endpoint: endpoint.trim(), model, hasKey: key.trim() !== '' },
      };
      return wait(settings.judge);
    },
    disableJudge: async () => {
      settings = { ...settings, judge: { ...settings.judge, enabled: false, hasKey: false } };
      return wait(settings.judge);
    },

    sendTestNotification: () => wait(undefined),

    // The fake backend writes no files.
    exportBackup: () => wait('/home/voce/Downloads/baixou-backup-20261128-120000.sqlite'),
    exportHistoryCsv: () => wait('/home/voce/Downloads/baixou-precos-20261128-120000.csv'),
    pickBackupFile: () => wait('/home/voce/Downloads/baixou-backup-20261128-120000.sqlite'),
    // The fake backend keeps nothing between loads: "restarting" is reloading the page.
    resetApp: () => wait(undefined),
    restartApp: () => {
      window.location.reload();
      return new Promise<void>(() => undefined);
    },
    importBackup: (path) =>
      path.trim() ? wait(undefined) : Promise.reject(new Error('input.invalid')),

    // The fake backend has no pictures: the category icons stay.
    clearImageCache: () => wait(undefined),
    loadImage: () => wait(null),

    getDiagnostics: () =>
      wait<Diagnostics>({
        online: scenario !== 'offline',
        lastRunAt: iso(now - 2 * HOUR),
        nextRunAt: iso(now + 4 * HOUR),
        pendingAlerts: 0,
        databaseBytes: 1_830_000 + items.length * 48_000,
        imageCount: 0,
        imageBytes: 0,
      }),

    // The demo scenario shows the notice so it can be designed and checked; the others are "up to date".
    checkUpdate: () =>
      wait(scenario === 'demo' ? { current: '0.1.0', latest: '0.2.0', installable: true } : null),

    openUpdatePage: () => {
      window.open(
        'https://github.com/Lusk1nha/baixou/releases/latest',
        '_blank',
        'noopener,noreferrer',
      );
      return Promise.resolve();
    },

    // The fake backend cannot restart: it shows the progress, then fails like a missing signed release would.
    installUpdate: async (onProgress) => {
      for (const percent of [0, 20, 55, 90, 100]) {
        onProgress(percent);
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
      throw new Error('update.failed');
    },

    openAuthorPage: () => {
      window.open('https://lucaspedro.dev', '_blank', 'noopener,noreferrer');
      return Promise.resolve();
    },

    openPage: (url) => {
      window.open(url, '_blank', 'noopener,noreferrer');
      return Promise.resolve();
    },

    // The fake backend never changes on its own.
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => void listeners.delete(onChange);
    },

    // No notifications to click in the fake backend.
    onNavigate: () => () => undefined,

    demo: demoControls(scenario),
  };
}
